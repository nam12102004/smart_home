import { useEffect, useState } from "react";
import Modal from "./Modal.jsx";
import {
  deleteAdminUser,
  deleteAdminUserAutomation,
  deleteAdminUserSchedule,
  getAdminUserDetail,
  listAdminUserAutomations,
  listAdminUserSchedules,
  unlinkAdminUserDevice,
} from "./api.js";

function formatDate(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString();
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

export default function UserModal({ auth, userId, onClose, onDeleted, onOpenDevice }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const [detail, setDetail] = useState(null);
  const [devices, setDevices] = useState([]);
  const [autos, setAutos] = useState([]);
  const [schedules, setSchedules] = useState([]);

  async function loadAll() {
    setError(null);
    const res = await getAdminUserDetail({ userId: auth.userId, targetUserId: userId });
    if (!res.ok) {
      setError(res.json?.error || "LOAD_FAILED");
      return;
    }
    setDetail(res.json?.user || null);
    setDevices(Array.isArray(res.json?.devices) ? res.json.devices : []);

    const a = await listAdminUserAutomations({ userId: auth.userId, targetUserId: userId });
    if (a.ok) setAutos(Array.isArray(a.json?.items) ? a.json.items : []);

    const s = await listAdminUserSchedules({ userId: auth.userId, targetUserId: userId });
    if (s.ok) setSchedules(Array.isArray(s.json?.items) ? s.json.items : []);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.userId, userId]);

  async function handleDeleteUser() {
    const ok = window.confirm("Xóa người dùng? Thiết bị sẽ bị gỡ liên kết, auto/schedule sẽ bị xóa.");
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const res = await deleteAdminUser({ userId: auth.userId, targetUserId: userId });
      if (!res.ok) {
        setError(res.json?.error || "DELETE_FAILED");
        return;
      }
      onDeleted?.();
      onClose?.();
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlinkDevice(deviceId) {
    const ok = window.confirm("Gỡ liên kết thiết bị khỏi user này?");
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const res = await unlinkAdminUserDevice({ userId: auth.userId, targetUserId: userId, deviceId });
      if (!res.ok) {
        setError(res.json?.error || "UNLINK_FAILED");
        return;
      }
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAutomation(automationId) {
    const ok = window.confirm("Xóa automation này?");
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const res = await deleteAdminUserAutomation({ userId: auth.userId, targetUserId: userId, automationId });
      if (!res.ok) {
        setError(res.json?.error || "DELETE_FAILED");
        return;
      }
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSchedule(scheduleId) {
    const ok = window.confirm("Xóa schedule này?");
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const res = await deleteAdminUserSchedule({ userId: auth.userId, targetUserId: userId, scheduleId });
      if (!res.ok) {
        setError(res.json?.error || "DELETE_FAILED");
        return;
      }
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={detail ? `User: ${detail.email}` : "User"}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-600">{detail?.id || userId}</div>
          <button
            disabled={busy}
            className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 disabled:opacity-60"
            onClick={handleDeleteUser}
          >
            Delete user
          </button>
        </div>
      }
    >
      {error ? <div className="mb-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded border bg-white p-3">
          <div className="text-sm font-medium">Hồ sơ</div>
          <div className="mt-2 space-y-1 text-sm">
            <div>
              <span className="text-slate-600">Email:</span> {detail?.email || ""}
            </div>
            <div>
              <span className="text-slate-600">Name:</span> {detail?.displayName || ""}
            </div>
            <div>
              <span className="text-slate-600">Active:</span> {detail?.isActive ? "true" : "false"}
            </div>
            <div>
              <span className="text-slate-600">Created:</span> {formatDate(detail?.createdAt)}
            </div>
            <div>
              <span className="text-slate-600">Last login:</span> {formatDate(detail?.lastLoginAt)}
            </div>
          </div>
        </div>

        <div className="rounded border bg-white p-3">
          <div className="text-sm font-medium">Thiết bị kết nối</div>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs text-slate-600">
                <tr>
                  <th className="py-2">Name</th>
                  <th className="py-2">Online</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {devices.map((d) => (
                  <tr key={d.id} className="border-t">
                    <td className="py-2">
                      <button className="text-left font-medium text-slate-900 hover:underline" onClick={() => onOpenDevice?.(d.id)}>
                        {d.name}
                      </button>
                      <div className="text-xs text-slate-500">mqtt: {d.deviceMqttId || "-"}</div>
                    </td>
                    <td className="py-2">{asBool(d.isOnline) ? "ONLINE" : "OFFLINE"}</td>
                    <td className="py-2 text-right">
                      <button
                        disabled={busy}
                        className="rounded border px-2 py-1 text-xs disabled:opacity-60"
                        onClick={() => handleUnlinkDevice(d.id)}
                      >
                        Unlink
                      </button>
                    </td>
                  </tr>
                ))}
                {devices.length === 0 ? (
                  <tr>
                    <td className="py-3 text-sm text-slate-500" colSpan={3}>
                      No devices
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded border bg-white p-3">
          <div className="text-sm font-medium">Auto</div>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs text-slate-600">
                <tr>
                  <th className="py-2">Name</th>
                  <th className="py-2">Enabled</th>
                  <th className="py-2">Priority</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {autos.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="py-2 font-medium">{a.name}</td>
                    <td className="py-2">{a.enabled ? "true" : "false"}</td>
                    <td className="py-2">{a.priority ?? 0}</td>
                    <td className="py-2 text-right">
                      <button
                        disabled={busy}
                        className="rounded border px-2 py-1 text-xs disabled:opacity-60"
                        onClick={() => handleDeleteAutomation(a.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {autos.length === 0 ? (
                  <tr>
                    <td className="py-3 text-sm text-slate-500" colSpan={4}>
                      No automations
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded border bg-white p-3">
          <div className="text-sm font-medium">Schedule</div>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs text-slate-600">
                <tr>
                  <th className="py-2">Name</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Enabled</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="py-2 font-medium">{s.name}</td>
                    <td className="py-2">{s.type}</td>
                    <td className="py-2">{s.enabled ? "true" : "false"}</td>
                    <td className="py-2 text-right">
                      <button
                        disabled={busy}
                        className="rounded border px-2 py-1 text-xs disabled:opacity-60"
                        onClick={() => handleDeleteSchedule(s.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {schedules.length === 0 ? (
                  <tr>
                    <td className="py-3 text-sm text-slate-500" colSpan={4}>
                      No schedules
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
