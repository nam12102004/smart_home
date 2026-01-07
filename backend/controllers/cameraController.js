import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Camera from "../models/Camera.js";
import Video from "../models/Video.js";
import { randomConnectCode } from "../utils/random.js";

// Live MJPEG relay: viewers subscribe via GET /api/cameras/:connectCode/live
// While a camera is POSTing a clip, we broadcast the raw multipart body bytes to all viewers.
const liveByConnectCode = new Map();

// Frame index cache for MJPEG multipart files so we can provide seekable playback.
// Key: videoId -> { filePath, size, mtimeMs, boundary, frames: [{ offset, length }] }
const frameIndexCache = new Map();

function parseBoundaryFromMimeType(mimeType) {
  const s = String(mimeType || "");
  const m = s.match(/boundary=([^;\s]+)/i);
  return m?.[1] ? String(m[1]).trim() : "projectIIIcam";
}

async function scanMjpegFrames(filePath, boundary) {
  const boundaryBytes = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from("\r\n\r\n");
  const crlf = Buffer.from("\r\n");

  const frames = [];
  let buf = Buffer.alloc(0);
  let bufFileOffset = 0; // absolute file offset of buf[0]

  const stream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
  for await (const chunk of stream) {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;

    // Keep parsing while we can find complete parts.
    while (true) {
      const bPos = buf.indexOf(boundaryBytes);
      if (bPos === -1) {
        // Keep a small tail to avoid missing boundary split across chunks.
        if (buf.length > boundaryBytes.length * 2) {
          const keep = boundaryBytes.length * 2;
          const drop = buf.length - keep;
          buf = buf.slice(drop);
          bufFileOffset += drop;
        }
        break;
      }

      // We found a boundary marker somewhere in buffer; discard anything before it.
      if (bPos > 0) {
        buf = buf.slice(bPos);
        bufFileOffset += bPos;
      }

      const headerEnd = buf.indexOf(headerSep);
      if (headerEnd === -1) break;

      const headersText = buf.slice(0, headerEnd).toString("ascii");
      const mLen = headersText.match(/Content-Length:\s*(\d+)/i);
      const contentLength = mLen ? Number(mLen[1]) : NaN;

      const dataStart = headerEnd + headerSep.length;
      if (!Number.isFinite(contentLength) || contentLength <= 0) {
        // Skip this part if it doesn't have a valid content length.
        const skip = dataStart;
        buf = buf.slice(skip);
        bufFileOffset += skip;
        continue;
      }

      if (buf.length < dataStart + contentLength) break;

      const frameOffset = bufFileOffset + dataStart;
      frames.push({ offset: frameOffset, length: contentLength });

      let consume = dataStart + contentLength;
      if (buf.length >= consume + crlf.length && buf.slice(consume, consume + crlf.length).equals(crlf)) {
        consume += crlf.length;
      }

      buf = buf.slice(consume);
      bufFileOffset += consume;
    }
  }

  return frames;
}

async function getOrBuildFrameIndex(video) {
  if (!video?.filePath) throw new Error("Missing filePath");
  const videoId = String(video._id);

  const stat = await fs.promises.stat(video.filePath);
  const cached = frameIndexCache.get(videoId);
  if (cached && cached.filePath === video.filePath && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
    return cached;
  }

  const boundary = parseBoundaryFromMimeType(video.mimeType);
  const frames = await scanMjpegFrames(video.filePath, boundary);
  const next = { filePath: video.filePath, size: stat.size, mtimeMs: stat.mtimeMs, boundary, frames };
  frameIndexCache.set(videoId, next);
  return next;
}

function getOrCreateLive(connectCode) {
  const key = String(connectCode || "");
  let entry = liveByConnectCode.get(key);
  if (!entry) {
    entry = { viewers: new Set(), contentType: null, updatedAt: Date.now() };
    liveByConnectCode.set(key, entry);
  }
  return entry;
}

function removeViewer(connectCode, res) {
  const entry = liveByConnectCode.get(String(connectCode || ""));
  if (!entry) return;
  entry.viewers.delete(res);
  if (entry.viewers.size === 0 && !entry.contentType) {
    liveByConnectCode.delete(String(connectCode || ""));
  }
}

function endAllViewers(connectCode) {
  const entry = liveByConnectCode.get(String(connectCode || ""));
  if (!entry) return;
  for (const viewer of entry.viewers) {
    try {
      viewer.end();
    } catch {}
  }
  entry.viewers.clear();
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getUploadsRoot() {
  // backend/uploads
  return path.join(__dirname, "..", "uploads");
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function safeFileSegment(s) {
  return String(s || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(0, 64);
}

export async function createCamera(req, res) {
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: "name is required" });
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const connectCode = randomConnectCode(8);
    try {
      const camera = await Camera.create({ name: String(name).trim(), connectCode });
      return res.status(201).json({
        _id: camera._id,
        name: camera.name,
        connectCode: camera.connectCode,
        createdAt: camera.createdAt,
      });
    } catch (e) {
      if (e?.code === 11000) continue;
      throw e;
    }
  }

  return res.status(500).json({ message: "Failed to allocate connectCode" });
}

export async function registerCamera(req, res) {
  const { connectCode, name } = req.body || {};
  const code = String(connectCode || "").trim();
  if (!code) return res.status(400).json({ message: "connectCode is required" });

  // Keep connect codes reasonably constrained to avoid path/persistence issues.
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(code)) {
    return res.status(400).json({ message: "Invalid connectCode format" });
  }

  const trimmedName = String(name || "").trim();
  const cameraName = trimmedName || `Camera ${code}`;

  const existing = await Camera.findOne({ connectCode: code });
  if (existing) {
    if (trimmedName && existing.name !== trimmedName) {
      existing.name = trimmedName;
      await existing.save();
    }
    return res.status(200).json({
      ok: true,
      camera: {
        _id: existing._id,
        name: existing.name,
        connectCode: existing.connectCode,
        lastSeenAt: existing.lastSeenAt,
        createdAt: existing.createdAt,
        updatedAt: existing.updatedAt,
      },
    });
  }

  try {
    const camera = await Camera.create({ name: cameraName, connectCode: code });
    return res.status(201).json({
      ok: true,
      camera: {
        _id: camera._id,
        name: camera.name,
        connectCode: camera.connectCode,
        lastSeenAt: camera.lastSeenAt,
        createdAt: camera.createdAt,
        updatedAt: camera.updatedAt,
      },
    });
  } catch (e) {
    if (e?.code === 11000) {
      const camera = await Camera.findOne({ connectCode: code }).lean();
      return res.status(200).json({ ok: true, camera });
    }
    return res.status(500).json({ message: "Failed to register camera" });
  }
}

export async function listCameras(req, res) {
  const offlineAfterMs = Math.min(
    Math.max(Number(process.env.CAMERA_OFFLINE_AFTER_MS) || 15000, 1000),
    10 * 60 * 1000
  );
  const now = Date.now();
  const onlineOnly = req.query.onlineOnly === undefined ? true : String(req.query.onlineOnly) !== "0";

  const query = onlineOnly
    ? { lastSeenAt: { $gte: new Date(now - offlineAfterMs) } }
    : {};

  const cameras = await Camera.find(query)
    .sort({ lastSeenAt: -1, createdAt: -1 })
    .limit(200)
    .lean();

  const items = cameras.map((c) => {
    const lastSeenMs = c.lastSeenAt ? new Date(c.lastSeenAt).getTime() : 0;
    const isOnline = lastSeenMs > 0 && now - lastSeenMs <= offlineAfterMs;
    return { ...c, isOnline };
  });

  return res.json({ cameras: items, offlineAfterMs });
}

export async function getCameraByConnectCode(req, res) {
  const { connectCode } = req.params;
  const camera = await Camera.findOne({ connectCode }).lean();
  if (!camera) return res.status(404).json({ message: "Camera not found" });
  return res.json(camera);
}

export async function listCameraVideos(req, res) {
  const { connectCode } = req.params;
  const camera = await Camera.findOne({ connectCode }).lean();
  if (!camera) return res.status(404).json({ message: "Camera not found" });

  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const videos = await Video.find({ cameraId: camera._id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const outVideos = videos.map((v) => ({
    ...v,
    isRecording: !v.clipEndedAt,
  }));

  return res.json({ camera, videos: outVideos });
}

export async function uploadCameraClip(req, res) {
  const { connectCode } = req.params;

  const nameFromHeader = req.header("x-camera-name");
  const clipStartedAt = new Date();

  let camera = await Camera.findOne({ connectCode });
  if (!camera) {
    const fallbackName = safeFileSegment(nameFromHeader) || `Camera ${connectCode}`;
    camera = await Camera.create({ name: fallbackName, connectCode });
  } else if (nameFromHeader && String(nameFromHeader).trim() && camera.name !== String(nameFromHeader).trim()) {
    camera.name = String(nameFromHeader).trim();
  }

  camera.lastSeenAt = new Date();
  await camera.save();

  const uploadsRoot = getUploadsRoot();
  const cameraDir = path.join(uploadsRoot, "cameras", String(camera._id));
  ensureDir(cameraDir);

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `${ts}_${safeFileSegment(connectCode)}.mjpeg`;
  const filePath = path.join(cameraDir, fileName);

  const video = await Video.create({
    cameraId: camera._id,
    clipStartedAt,
    filePath,
    mimeType: req.header("content-type") || "multipart/x-mixed-replace",
  });

  const liveEntry = getOrCreateLive(connectCode);
  liveEntry.contentType = req.header("content-type") || "multipart/x-mixed-replace";
  liveEntry.updatedAt = Date.now();

  // Keep the camera marked online while it is actively uploading.
  // lastSeenAt is used by GET /api/cameras?onlineOnly=1.
  const lastSeenUpdateIntervalMs = Math.min(
    Math.max(Number(process.env.CAMERA_LAST_SEEN_UPDATE_MS) || 5000, 1000),
    60 * 1000
  );
  let lastSeenUpdatedAtMs = Date.now();

  let sizeBytes = 0;
  const out = fs.createWriteStream(filePath, { flags: "wx" });

  const onAbortOrError = async (err) => {
    try {
      out.destroy();
    } catch {}

    try {
      endAllViewers(connectCode);
    } catch {}

    try {
      await Video.findByIdAndUpdate(video._id, {
        clipEndedAt: new Date(),
        sizeBytes,
      });
    } catch {}

    if (!res.headersSent) {
      res.status(499).json({ message: "Upload aborted", error: err?.message });
    }
  };

  req.on("aborted", () => onAbortOrError(new Error("aborted")));
  req.on("error", onAbortOrError);
  out.on("error", onAbortOrError);

  req.on("data", (chunk) => {
    sizeBytes += chunk.length;

    const nowMs = Date.now();
    liveEntry.updatedAt = nowMs;

    if (nowMs - lastSeenUpdatedAtMs >= lastSeenUpdateIntervalMs) {
      lastSeenUpdatedAtMs = nowMs;
      Camera.updateOne({ _id: camera._id }, { $set: { lastSeenAt: new Date(nowMs) } })
        .then(() => {})
        .catch(() => {});
    }

    const entry = liveByConnectCode.get(String(connectCode || ""));
    if (entry && entry.viewers.size > 0) {
      for (const viewer of entry.viewers) {
        try {
          const ok = viewer.write(chunk);
          if (ok === false) {
            viewer.end();
            entry.viewers.delete(viewer);
          }
        } catch {
          try {
            viewer.end();
          } catch {}
          entry.viewers.delete(viewer);
        }
      }
    }
  });

  req.pipe(out);

  out.on("finish", async () => {
    try {
      const endedAt = new Date();
      await Video.findByIdAndUpdate(video._id, {
        clipEndedAt: endedAt,
        sizeBytes,
      });

      // Clip ended; close any live viewers.
      endAllViewers(connectCode);

      return res.status(201).json({
        ok: true,
        videoId: video._id,
        cameraId: camera._id,
        sizeBytes,
      });
    } catch (e) {
      return res.status(500).json({ message: "Saved file but failed to update DB" });
    }
  });
}

export async function liveCameraStream(req, res) {
  const { connectCode } = req.params;
  const camera = await Camera.findOne({ connectCode }).lean();
  if (!camera) return res.status(404).json({ message: "Camera not found" });

  const entry = getOrCreateLive(connectCode);
  entry.updatedAt = Date.now();

  res.status(200);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Connection", "keep-alive");
  res.setHeader(
    "Content-Type",
    entry.contentType || "multipart/x-mixed-replace; boundary=projectIIIcam"
  );

  entry.viewers.add(res);
  req.on("close", () => removeViewer(connectCode, res));
}

export async function getVideo(req, res) {
  const { videoId } = req.params;
  const video = await Video.findById(videoId).lean();
  if (!video) return res.status(404).json({ message: "Video not found" });
  return res.json(video);
}

export async function streamVideoFile(req, res) {
  const { videoId } = req.params;
  const video = await Video.findById(videoId).lean();
  if (!video) return res.status(404).json({ message: "Video not found" });

  if (!fs.existsSync(video.filePath)) {
    return res.status(404).json({ message: "File not found" });
  }

  res.setHeader("Content-Type", video.mimeType || "application/octet-stream");
  const stream = fs.createReadStream(video.filePath);
  stream.on("error", () => {
    if (!res.headersSent) res.status(500);
    res.end();
  });
  stream.pipe(res);
}

export async function downloadVideoFile(req, res) {
  const { videoId } = req.params;
  const video = await Video.findById(videoId).lean();
  if (!video) return res.status(404).json({ message: "Video not found" });

  if (!fs.existsSync(video.filePath)) {
    return res.status(404).json({ message: "File not found" });
  }

  const fileName = path.basename(video.filePath) || `video_${videoId}.mjpeg`;
  res.setHeader("Content-Type", video.mimeType || "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

  const stream = fs.createReadStream(video.filePath);
  stream.on("error", () => {
    if (!res.headersSent) res.status(500);
    res.end();
  });
  stream.pipe(res);
}

export async function getVideoFrames(req, res) {
  const { videoId } = req.params;
  const video = await Video.findById(videoId).lean();
  if (!video) return res.status(404).json({ message: "Video not found" });

  if (!fs.existsSync(video.filePath)) {
    return res.status(404).json({ message: "File not found" });
  }

  try {
    const idx = await getOrBuildFrameIndex(video);
    return res.json({
      videoId: String(video._id),
      boundary: idx.boundary,
      frameCount: idx.frames.length,
      clipStartedAt: video.clipStartedAt,
      clipEndedAt: video.clipEndedAt,
      isRecording: !video.clipEndedAt,
    });
  } catch (e) {
    return res.status(500).json({ message: "Failed to index frames" });
  }
}

export async function streamVideoFrame(req, res) {
  const { videoId } = req.params;
  const i = Number(req.query.i);
  if (!Number.isInteger(i) || i < 0) {
    return res.status(400).json({ message: "Invalid frame index" });
  }

  const video = await Video.findById(videoId).lean();
  if (!video) return res.status(404).json({ message: "Video not found" });
  if (!fs.existsSync(video.filePath)) return res.status(404).json({ message: "File not found" });

  try {
    const idx = await getOrBuildFrameIndex(video);
    if (i >= idx.frames.length) {
      return res.status(416).json({ message: "Frame out of range" });
    }

    const { offset, length } = idx.frames[i];
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", video.clipEndedAt ? "public, max-age=31536000, immutable" : "no-store");

    const stream = fs.createReadStream(video.filePath, { start: offset, end: offset + length - 1 });
    stream.on("error", () => {
      if (!res.headersSent) res.status(500);
      res.end();
    });
    stream.pipe(res);
  } catch {
    return res.status(500).json({ message: "Failed to stream frame" });
  }
}
