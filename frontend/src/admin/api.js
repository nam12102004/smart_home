const DEFAULT_BASE_URL = "http://localhost:80";

export function getApiBaseUrl() {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  const url = typeof envUrl === "string" && envUrl.trim() ? envUrl.trim() : DEFAULT_BASE_URL;
  return url.replace(/\/$/, "");
}

async function readJsonSafe(resp) {
  const text = await resp.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function loginAdmin({ email, password }) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const json = await readJsonSafe(resp);
  if (!resp.ok || !json?.ok) {
    return { ok: false, error: json?.error || "LOGIN_FAILED" };
  }

  const user = json.user;
  if (!user || user.role !== "admin") {
    return { ok: false, error: "FORBIDDEN" };
  }

  return { ok: true, user };
}

export async function adminGet(path, { userId }) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers: {
      "x-user-id": userId,
    },
  });

  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok && json?.ok === true, json };
}

export async function adminGetRaw(path, { userId }) {
  return adminGet(path, { userId });
}

export async function adminPost(path, { userId, body }) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": userId,
    },
    body: JSON.stringify(body ?? {}),
  });

  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok && json?.ok === true, json };
}

export async function adminDelete(path, { userId }) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}${path}`, {
    method: "DELETE",
    headers: {
      "x-user-id": userId,
    },
  });

  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok && json?.ok === true, json };
}

export async function getAdminUsers({ userId }) {
  return adminGetRaw("/api/admin/users", { userId });
}

export async function getAdminUserDetail({ userId, targetUserId }) {
  return adminGetRaw(`/api/admin/users/${targetUserId}`, { userId });
}

export async function deleteAdminUser({ userId, targetUserId }) {
  return adminDelete(`/api/admin/users/${targetUserId}`, { userId });
}

export async function unlinkAdminUserDevice({ userId, targetUserId, deviceId }) {
  return adminDelete(`/api/admin/users/${targetUserId}/devices/${deviceId}`, { userId });
}

export async function listAdminUserAutomations({ userId, targetUserId }) {
  return adminGetRaw(`/api/admin/users/${targetUserId}/automations`, { userId });
}

export async function deleteAdminUserAutomation({ userId, targetUserId, automationId }) {
  return adminDelete(`/api/admin/users/${targetUserId}/automations/${automationId}`, { userId });
}

export async function listAdminUserSchedules({ userId, targetUserId }) {
  return adminGetRaw(`/api/admin/users/${targetUserId}/schedules`, { userId });
}

export async function deleteAdminUserSchedule({ userId, targetUserId, scheduleId }) {
  return adminDelete(`/api/admin/users/${targetUserId}/schedules/${scheduleId}`, { userId });
}

export async function getAdminDevices({ userId }) {
  return adminGetRaw("/api/admin/devices", { userId });
}

export async function getAdminDeviceDetail({ userId, deviceId }) {
  return adminGetRaw(`/api/admin/devices/${deviceId}`, { userId });
}

export async function getAdminDeviceSensors({ userId, deviceId, minutes = 10, intervalSec = 1 }) {
  return adminGetRaw(`/api/admin/devices/${deviceId}/sensors?minutes=${minutes}&intervalSec=${intervalSec}`, { userId });
}

export async function setAdminDeviceBanned({ userId, deviceId, banned }) {
  return adminPost(`/api/admin/devices/${deviceId}/ban`, { userId, body: { banned } });
}

export async function getCameraVideos({ connectCode, limit = 20 }) {
  const baseUrl = getApiBaseUrl();
  const code = String(connectCode || "").trim();
  const resp = await fetch(`${baseUrl}/api/cameras/${encodeURIComponent(code)}/videos?limit=${limit}`, {
    method: "GET",
  });
  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok, json };
}

export async function getCameraByConnectCode({ connectCode }) {
  const baseUrl = getApiBaseUrl();
  const code = String(connectCode || "").trim();
  const resp = await fetch(`${baseUrl}/api/cameras/${encodeURIComponent(code)}`, {
    method: "GET",
  });
  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok, json };
}

export async function registerCamera({ connectCode, name }) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}/api/cameras/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ connectCode, name }),
  });
  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok, json };
}

export async function getCameras({ onlineOnly = true } = {}) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}/api/cameras?onlineOnly=${onlineOnly ? 1 : 0}`, {
    method: "GET",
  });
  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok, json };
}

export async function getCameraVideoFrames({ videoId }) {
  const baseUrl = getApiBaseUrl();
  const resp = await fetch(`${baseUrl}/api/cameras/videos/${encodeURIComponent(String(videoId))}/frames`, {
    method: "GET",
  });
  const json = await readJsonSafe(resp);
  return { status: resp.status, ok: resp.ok, json };
}

export function getCameraLiveUrl(connectCode) {
  const baseUrl = getApiBaseUrl();
  const code = String(connectCode || "").trim();
  return `${baseUrl}/api/cameras/${encodeURIComponent(code)}/live`;
}

export function getCameraVideoFileUrl(videoId) {
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}/api/cameras/videos/${encodeURIComponent(String(videoId))}/file`;
}

export function getCameraVideoDownloadUrl(videoId) {
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}/api/cameras/videos/${encodeURIComponent(String(videoId))}/download`;
}

export function getCameraVideoFrameUrl(videoId, i) {
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}/api/cameras/videos/${encodeURIComponent(String(videoId))}/frame?i=${encodeURIComponent(String(i))}`;
}
