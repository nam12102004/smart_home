import { useEffect, useMemo, useState } from "react";
import {
  getApiBaseUrl,
  getAdminDevices,
  getAdminUsers,
  getCameras,
  getCameraLiveUrl,
  getCameraVideoFrameUrl,
  getCameraVideoDownloadUrl,
  getCameraVideoFileUrl,
  getCameraVideoFrames,
  getCameraVideos,
  loginAdmin,
} from "./api";
import { clearAdminAuth, loadAdminAuth, saveAdminAuth } from "./authStorage";
import UserModal from "./UserModal.jsx";
import DeviceModal from "./DeviceModal.jsx";

function formatDate(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString();
}

function Badge({ children, tone }) {
  const cls =
    tone === "green"
      ? "bg-green-100 text-green-800"
      : tone === "red"
        ? "bg-red-100 text-red-800"
        : tone === "yellow"
          ? "bg-yellow-100 text-yellow-800"
          : "bg-gray-100 text-gray-800";

  return <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

function clampInt(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  const i = Math.trunc(n);
  return Math.max(min, Math.min(max, i));
}

function asBool(v) {
  if (v === true) return true;
  if (v === false) return false;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "true") return true;
    if (s === "false") return false;
  }
  if (typeof v === "number") return v !== 0;
  return false;
}

export default function AdminApp() {
  const baseUrl = useMemo(() => getApiBaseUrl(), []);

  const [auth, setAuth] = useState(() => loadAdminAuth());
  const [tab, setTab] = useState("cameras");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [users, setUsers] = useState([]);
  const [devices, setDevices] = useState([]);
  const [dataError, setDataError] = useState(null);

  const [cameras, setCameras] = useState([]);
  const [selectedCamera, setSelectedCamera] = useState(null);
  const [cameraVideos, setCameraVideosState] = useState([]);
  const [cameraError, setCameraError] = useState(null);
  const [liveKey, setLiveKey] = useState(0);

  const [showAllCameras, setShowAllCameras] = useState(false);

  const [selectedVideoId, setSelectedVideoId] = useState(null);
  const [selectedVideoMeta, setSelectedVideoMeta] = useState(null);
  const [frameCount, setFrameCount] = useState(0);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError(null);
    setBusy(true);
    try {
      const res = await loginAdmin({ email, password });
      if (!res.ok) {
        setLoginError(res.error || "LOGIN_FAILED");
        return;
      }
      const saved = saveAdminAuth(res.user);
      setAuth(saved);
      setTab("cameras");
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    clearAdminAuth();
    setAuth(null);
    setUsers([]);
    setDevices([]);
    setEmail("");
    setPassword("");
    setLoginError(null);
    setDataError(null);
    setCameras([]);
    setSelectedCamera(null);
    setCameraVideosState([]);
    setCameraError(null);
    setSelectedVideoId(null);
    setSelectedVideoMeta(null);
    setFrameCount(0);
    setFrameIndex(0);
    setIsPlaying(false);
  }

  async function loadCameras() {
    setCameraError(null);
    setBusy(true);
    try {
      const res = await getCameras({ onlineOnly: !showAllCameras });
      if (!res.ok) {
        setCameras([]);
        setSelectedCamera(null);
        setCameraVideosState([]);
        setCameraError(res.json?.message || "LOAD_FAILED");
        return;
      }

      const list = Array.isArray(res.json?.cameras) ? res.json.cameras : [];
      setCameras(list);

      // Keep selection if still online.
      if (selectedCamera?.connectCode) {
        const still = list.find((c) => c.connectCode === selectedCamera.connectCode);
        if (still) setSelectedCamera(still);
        if (!still) {
          setSelectedCamera(null);
          setCameraVideosState([]);
          setSelectedVideoId(null);
          setSelectedVideoMeta(null);
          setFrameCount(0);
          setFrameIndex(0);
          setIsPlaying(false);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function loadSelectedCameraVideos(connectCode) {
    const code = String(connectCode || "").trim();
    if (!code) return;

    setCameraError(null);
    setBusy(true);
    try {
      const res = await getCameraVideos({ connectCode: code, limit: 50 });
      if (!res.ok) {
        setCameraVideosState([]);
        setCameraError(res.json?.message || "LOAD_FAILED");
        return;
      }

      const vids = Array.isArray(res.json?.videos) ? res.json.videos : [];
      setCameraVideosState(vids);
      setLiveKey((x) => x + 1);

      // If nothing selected yet, auto-select the newest video (including current recording).
      if (!selectedVideoId && vids.length > 0) {
        setSelectedVideoId(String(vids[0]._id));
      }
    } finally {
      setBusy(false);
    }
  }

  async function selectCamera(cam) {
    setSelectedCamera(cam);
    setCameraVideosState([]);
    setCameraError(null);
    setSelectedVideoId(null);
    setSelectedVideoMeta(null);
    setFrameCount(0);
    setFrameIndex(0);
    setIsPlaying(false);
    await loadSelectedCameraVideos(cam?.connectCode);
  }

  async function selectVideo(videoId) {
    const id = String(videoId || "");
    if (!id) return;

    setSelectedVideoId(id);
    setSelectedVideoMeta(null);
    setFrameCount(0);
    setFrameIndex(0);
    setIsPlaying(false);

    setBusy(true);
    try {
      const res = await getCameraVideoFrames({ videoId: id });
      if (!res.ok) {
        setCameraError(res.json?.message || "LOAD_FAILED");
        return;
      }

      const fc = Number(res.json?.frameCount) || 0;
      setSelectedVideoMeta(res.json || null);
      setFrameCount(fc);

      // If this is current recording, default to the latest frame so you can seek backward.
      const isRecording = !!res.json?.isRecording;
      setFrameIndex(isRecording ? Math.max(0, fc - 1) : 0);
    } finally {
      setBusy(false);
    }
  }

  async function loadUsers() {
    if (!auth?.userId) return;
    setDataError(null);
    const res = await getAdminUsers({ userId: auth.userId });
    if (res.status === 401 || res.status === 403) {
      logout();
      return;
    }
    if (!res.ok) {
      setDataError(res.json?.error || "LOAD_FAILED");
      return;
    }
    setUsers(Array.isArray(res.json?.users) ? res.json.users : []);
  }

  async function loadDevices() {
    if (!auth?.userId) return;
    setDataError(null);
    const res = await getAdminDevices({ userId: auth.userId });
    if (res.status === 401 || res.status === 403) {
      logout();
      return;
    }
    if (!res.ok) {
      setDataError(res.json?.error || "LOAD_FAILED");
      return;
    }
    setDevices(Array.isArray(res.json?.devices) ? res.json.devices : []);
  }

  useEffect(() => {
    if (!auth?.userId) return;
    if (tab === "users") loadUsers();
    if (tab === "devices") loadDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.userId, tab]);

  useEffect(() => {
    if (!auth?.userId) return;
    if (tab !== "cameras") return;
    loadCameras();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.userId, tab, showAllCameras]);

  useEffect(() => {
    if (!isPlaying) return;
    if (!selectedVideoId) return;
    if (frameCount <= 0) return;

    const fps = 6;
    const intervalMs = Math.max(50, Math.round(1000 / fps));

    const t = setInterval(async () => {
      setFrameIndex((cur) => {
        const next = cur + 1;
        if (next < frameCount) return next;
        return cur;
      });

      // If we hit the end and it's recording, refresh frameCount periodically.
      if (selectedVideoMeta?.isRecording && frameIndex >= frameCount - 1) {
        try {
          const res = await getCameraVideoFrames({ videoId: selectedVideoId });
          if (res.ok) {
            const fc = Number(res.json?.frameCount) || 0;
            setSelectedVideoMeta(res.json || null);
            setFrameCount(fc);
          }
        } catch {
          // ignore
        }
      }
    }, intervalMs);

    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, selectedVideoId, frameCount, selectedVideoMeta?.isRecording]);

  if (!auth?.userId) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-lg border bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Admin Login</h1>

          <form className="mt-6 space-y-4" onSubmit={handleLogin}>
            <div>
              <label className="block text-sm font-medium text-slate-700">Email</label>
              <input
                className="mt-1 w-full rounded border px-3 py-2 text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                autoComplete="username"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Password</label>
              <input
                className="mt-1 w-full rounded border px-3 py-2 text-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                required
                autoComplete="current-password"
              />
            </div>

            {loginError ? (
              <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loginError}</div>
            ) : null}

            <button
              disabled={busy}
              className="w-full rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              type="submit"
            >
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="flex min-h-screen">
        <aside className="w-64 border-r bg-white">
          <div className="border-b px-4 py-4">
            <div className="text-lg font-semibold">Admin</div>
            <div className="text-sm text-slate-600">{auth.email}</div>
          </div>

          <nav className="p-2">
            <button
              className={`mb-1 w-full rounded px-3 py-2 text-left text-sm ${tab === "cameras" ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
              onClick={() => setTab("cameras")}
            >
              Camera
            </button>
            <button
              className={`mb-1 w-full rounded px-3 py-2 text-left text-sm ${tab === "users" ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
              onClick={() => setTab("users")}
            >
              Quản lí người dùng
            </button>
            <button
              className={`mb-1 w-full rounded px-3 py-2 text-left text-sm ${tab === "devices" ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
              onClick={() => setTab("devices")}
            >
              Thiết bị IoT
            </button>

            <div className="mt-4 flex items-center gap-2 px-2">
              <button
                className="flex-1 rounded border px-3 py-2 text-sm"
                disabled={busy}
                onClick={() => {
                  if (tab === "users") return loadUsers();
                  if (tab === "devices") return loadDevices();
                  if (tab === "cameras") {
                    loadCameras();
                    if (selectedCamera?.connectCode) loadSelectedCameraVideos(selectedCamera.connectCode);
                    return;
                  }
                }}
              >
                Refresh
              </button>
              <button className="rounded border px-3 py-2 text-sm" onClick={logout}>
                Logout
              </button>
            </div>
          </nav>
        </aside>

        <main className="flex-1 p-6">
          {dataError ? (
            <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{dataError}</div>
          ) : null}

          {tab === "cameras" ? (
            <div className="space-y-4">
              <div className="rounded border bg-white p-4">
                <div className="text-sm font-medium">Camera đang kết nối</div>

                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="rounded border bg-slate-50 p-3">
                    <div className="text-xs font-medium text-slate-700">Hiển thị</div>
                    <div className="mt-2 flex items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={showAllCameras}
                          onChange={(e) => setShowAllCameras(e.target.checked)}
                        />
                        Hiển thị tất cả (online + offline)
                      </label>
                      <button className="rounded border px-3 py-2 text-sm" disabled={busy} onClick={loadCameras}>
                        Reload list
                      </button>
                    </div>
                  </div>
                </div>

                {cameraError ? (
                  <div className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{cameraError}</div>
                ) : null}

                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-left text-slate-700">
                      <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Connect code</th>
                        <th className="px-4 py-3">Last seen</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cameras.map((c) => (
                        <tr
                          key={c._id}
                          className={`border-t ${selectedCamera?.connectCode === c.connectCode ? "bg-slate-50" : ""}`}
                        >
                          <td className="px-4 py-3">
                            <button className="font-medium hover:underline" onClick={() => selectCamera(c)}>
                              {c.name}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700">{c.connectCode}</td>
                          <td className="px-4 py-3">{formatDate(c.lastSeenAt)}</td>
                          <td className="px-4 py-3">
                            {asBool(c.isOnline) ? <Badge tone="green">ONLINE</Badge> : <Badge>OFFLINE</Badge>}
                          </td>
                        </tr>
                      ))}
                      {cameras.length === 0 ? (
                        <tr>
                          <td className="px-4 py-6 text-slate-500" colSpan={4}>
                            Không có camera nào đang kết nối.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedCamera ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded border bg-white">
                    <div className="border-b px-4 py-3 text-sm font-medium">Video trực tiếp</div>
                    <div className="p-4">
                      <div className="mb-2 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{selectedCamera.name}</span> • {selectedCamera.connectCode}
                      </div>
                      <div className="overflow-hidden rounded border bg-black">
                        <img
                          key={`${selectedCamera.connectCode}-${liveKey}`}
                          src={`${getCameraLiveUrl(selectedCamera.connectCode)}?t=${liveKey}`}
                          alt="Live"
                          className="block w-full"
                        />
                      </div>
                      <div className="mt-2 text-xs text-slate-500">Live chỉ hoạt động khi ESP32 đang upload clip.</div>
                      <div className="mt-3 flex gap-2">
                        <button
                          className="rounded border px-3 py-2 text-sm"
                          disabled={busy}
                          onClick={() => loadSelectedCameraVideos(selectedCamera.connectCode)}
                        >
                          Load videos
                        </button>
                        <button className="rounded border px-3 py-2 text-sm" onClick={() => setLiveKey((x) => x + 1)}>
                          Reload live
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="rounded border bg-white">
                    <div className="border-b px-4 py-3 text-sm font-medium">Danh sách video</div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-50 text-left text-slate-700">
                          <tr>
                            <th className="px-4 py-3">Start</th>
                            <th className="px-4 py-3">End</th>
                            <th className="px-4 py-3">Size</th>
                            <th className="px-4 py-3">Type</th>
                            <th className="px-4 py-3">Open</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cameraVideos.map((v) => (
                            <tr key={v._id} className={`border-t ${selectedVideoId === String(v._id) ? "bg-slate-50" : ""}`}>
                              <td className="px-4 py-3">
                                <button className="font-medium hover:underline" onClick={() => selectVideo(v._id)}>
                                  {formatDate(v.clipStartedAt || v.createdAt)}
                                </button>
                              </td>
                              <td className="px-4 py-3">{v.clipEndedAt ? formatDate(v.clipEndedAt) : <Badge tone="yellow">RECORDING</Badge>}</td>
                              <td className="px-4 py-3">
                                {typeof v.sizeBytes === "number" ? `${Math.round(v.sizeBytes / 1024)} KB` : "-"}
                              </td>
                              <td className="px-4 py-3">{v.clipEndedAt ? "Saved" : "Current"}</td>
                              <td className="px-4 py-3">
                                <a
                                  className="font-medium text-slate-900 hover:underline"
                                  href={getCameraVideoFileUrl(v._id)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Raw
                                </a>
                                {v.clipEndedAt ? (
                                  <span className="ml-3">
                                    <a
                                      className="font-medium text-slate-900 hover:underline"
                                      href={getCameraVideoDownloadUrl(v._id)}
                                      download
                                    >
                                      Download
                                    </a>
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                          {cameraVideos.length === 0 ? (
                            <tr>
                              <td className="px-4 py-6 text-slate-500" colSpan={5}>
                                Chưa có video. Nếu camera chưa chạy đủ 20 phút, video hiện tại sẽ xuất hiện khi bắt đầu upload.
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : null}

              {selectedVideoId ? (
                <div className="rounded border bg-white">
                  <div className="border-b px-4 py-3 text-sm font-medium">Xem lại (có thể tua)</div>
                  <div className="p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <button
                        className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                        disabled={frameCount <= 0}
                        onClick={() => setIsPlaying((v) => !v)}
                      >
                        {isPlaying ? "Pause" : "Play"}
                      </button>
                      <button
                        className="rounded border px-3 py-2 text-sm disabled:opacity-60"
                        disabled={frameCount <= 0}
                        onClick={() => setFrameIndex((x) => clampInt(x - 10, 0, Math.max(0, frameCount - 1)))}
                      >
                        -10
                      </button>
                      <button
                        className="rounded border px-3 py-2 text-sm disabled:opacity-60"
                        disabled={frameCount <= 0}
                        onClick={() => setFrameIndex((x) => clampInt(x + 10, 0, Math.max(0, frameCount - 1)))}
                      >
                        +10
                      </button>
                      <button
                        className="rounded border px-3 py-2 text-sm"
                        onClick={() => selectedVideoId && selectVideo(selectedVideoId)}
                      >
                        Refresh index
                      </button>
                      <div className="text-xs text-slate-600">
                        Frames: {frameCount} • At: {frameCount > 0 ? frameIndex : 0} • {selectedVideoMeta?.isRecording ? "Current recording" : "Saved"}
                      </div>
                    </div>

                    <div className="mb-3">
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, frameCount - 1)}
                        value={clampInt(frameIndex, 0, Math.max(0, frameCount - 1))}
                        disabled={frameCount <= 0}
                        onChange={(e) => {
                          setIsPlaying(false);
                          setFrameIndex(clampInt(e.target.value, 0, Math.max(0, frameCount - 1)));
                        }}
                        className="w-full"
                      />
                      <div className="mt-1 text-xs text-slate-500">Kéo thanh để tua ngược / tua tới.</div>
                    </div>

                    {frameCount > 0 ? (
                      <div className="overflow-hidden rounded border bg-black">
                        <img
                          key={`${selectedVideoId}-${frameIndex}`}
                          src={getCameraVideoFrameUrl(selectedVideoId, clampInt(frameIndex, 0, Math.max(0, frameCount - 1)))}
                          alt="Playback"
                          className="block w-full"
                        />
                      </div>
                    ) : (
                      <div className="text-sm text-slate-500">Video chưa có frame nào để xem.</div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "users" ? (
            <div className="rounded border bg-white">
              <div className="border-b px-4 py-3 text-sm font-medium">Danh sách người dùng</div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-700">
                    <tr>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Devices</th>
                      <th className="px-4 py-3">Created</th>
                      <th className="px-4 py-3">Last login</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-t">
                        <td className="px-4 py-3">
                          <button className="font-medium hover:underline" onClick={() => setSelectedUserId(u.id)}>
                            {u.email}
                          </button>
                        </td>
                        <td className="px-4 py-3">{u.displayName || ""}</td>
                        <td className="px-4 py-3">{u.deviceCount ?? 0}</td>
                        <td className="px-4 py-3">{formatDate(u.createdAt)}</td>
                        <td className="px-4 py-3">{formatDate(u.lastLoginAt)}</td>
                      </tr>
                    ))}
                    {users.length === 0 ? (
                      <tr>
                        <td className="px-4 py-6 text-slate-500" colSpan={5}>
                          No users
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "devices" ? (
            <div className="rounded border bg-white">
              <div className="border-b px-4 py-3 text-sm font-medium">Danh sách thiết bị</div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-700">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Online</th>
                      <th className="px-4 py-3">Last seen</th>
                      <th className="px-4 py-3">MQTT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {devices.map((d) => (
                      <tr key={d.id} className="border-t">
                        <td className="px-4 py-3">
                          <button className="font-medium hover:underline" onClick={() => setSelectedDeviceId(d.id)}>
                            {d.name}
                          </button>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{d.ownerId || "-"}</td>
                        <td className="px-4 py-3">{asBool(d.isOnline) ? <Badge tone="green">ONLINE</Badge> : <Badge>OFFLINE</Badge>}</td>
                        <td className="px-4 py-3">{formatDate(d.lastSeenAt)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{d.deviceMqttId || "-"}</td>
                      </tr>
                    ))}
                    {devices.length === 0 ? (
                      <tr>
                        <td className="px-4 py-6 text-slate-500" colSpan={5}>
                          No devices
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </main>
      </div>

      {selectedUserId ? (
        <UserModal
          auth={auth}
          userId={selectedUserId}
          onClose={() => setSelectedUserId(null)}
          onDeleted={() => loadUsers()}
          onOpenDevice={(id) => {
            setSelectedUserId(null);
            setSelectedDeviceId(id);
          }}
        />
      ) : null}

      {selectedDeviceId ? <DeviceModal auth={auth} deviceId={selectedDeviceId} onClose={() => setSelectedDeviceId(null)} /> : null}
    </div>
  );
}
