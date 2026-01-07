import { useEffect, useMemo, useState } from "react";
import Modal from "./Modal.jsx";
import LineChart from "./LineChart.jsx";
import { getAdminDeviceDetail, getAdminDeviceSensors, unlinkAdminUserDevice } from "./api.js";

function formatDate(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString();
}

function kvPairs(obj) {
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj);
}

export default function DeviceModal({ auth, deviceId, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const [device, setDevice] = useState(null);
  const [mqttLog, setMqttLog] = useState([]);

  const [series, setSeries] = useState({ ts: [], series: {} });

  async function loadDetail() {
    const res = await getAdminDeviceDetail({ userId: auth.userId, deviceId });
    if (!res.ok) {
      setError(res.json?.error || "LOAD_FAILED");
      return;
    }
    setDevice(res.json?.device || null);
    setMqttLog(Array.isArray(res.json?.mqttLog) ? res.json.mqttLog : []);
  }

  async function loadSeries() {
    const res = await getAdminDeviceSensors({ userId: auth.userId, deviceId, minutes: 10, intervalSec: 2 });
    if (!res.ok) {
      // sensor history may be empty / not found; keep previous
      return;
    }
    setSeries({ ts: res.json?.ts || [], series: res.json?.series || {} });
  }

  useEffect(() => {
    setError(null);
    loadDetail();
    loadSeries();

    const t = setInterval(() => {
      loadDetail();
      loadSeries();
    }, 2000);

    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.userId, deviceId]);

  const sensorCharts = useMemo(() => {
    const keys = Object.keys(series.series || {});
    keys.sort();
    return keys.map((k) => ({ key: k, values: series.series[k] }));
  }, [series.series]);

  async function unlinkOwner() {
    const ownerId = device?.ownerId;
    if (!ownerId) return;
    const ok = window.confirm("Gỡ liên kết thiết bị khỏi user hiện tại?");
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const res = await unlinkAdminUserDevice({ userId: auth.userId, targetUserId: ownerId, deviceId });
      if (!res.ok) {
        setError(res.json?.error || "UNLINK_FAILED");
        return;
      }
      await loadDetail();
    } finally {
      setBusy(false);
    }
  }

  const currentStatus = device?.currentStatus && typeof device.currentStatus === "object" ? device.currentStatus : {};

  return (
    <Modal
      title={device ? `Device: ${device.name}` : "Device"}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600">{deviceId}</div>
          <div className="flex items-center gap-2">
            <button disabled={busy} className="rounded border px-3 py-2 text-sm disabled:opacity-60" onClick={unlinkOwner}>
              Unlink owner
            </button>
          </div>
        </div>
      }
    >
      {error ? <div className="mb-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded border bg-white p-3">
          <div className="text-sm font-medium">Trạng thái</div>
          <div className="mt-2 space-y-1 text-sm">
            <div>
              <span className="text-slate-600">Owner:</span> <span className="font-mono text-xs">{device?.ownerId || "-"}</span>
            </div>
            <div>
              <span className="text-slate-600">Online:</span> {device?.isOnline ? "true" : "false"}
            </div>
            <div>
              <span className="text-slate-600">Last seen:</span> {formatDate(device?.lastSeenAt)}
            </div>
            <div>
              <span className="text-slate-600">MQTT clientId:</span> <span className="font-mono text-xs">{device?.mqtt?.clientId || "-"}</span>
            </div>
          </div>
        </div>

        <div className="rounded border bg-white p-3">
          <div className="text-sm font-medium">Thông số hiện tại</div>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs text-slate-600">
                <tr>
                  <th className="py-2">Key</th>
                  <th className="py-2">Value</th>
                </tr>
              </thead>
              <tbody>
                {kvPairs(currentStatus).map(([k, v]) => (
                  <tr key={k} className="border-t">
                    <td className="py-2 font-medium">{k}</td>
                    <td className="py-2">{String(v)}</td>
                  </tr>
                ))}
                {kvPairs(currentStatus).length === 0 ? (
                  <tr>
                    <td className="py-3 text-sm text-slate-500" colSpan={2}>
                      No status
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded border bg-white p-3">
        <div className="text-sm font-medium">Chức năng (Controls)</div>
        <div className="mt-2 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs text-slate-600">
              <tr>
                <th className="py-2">Key</th>
                <th className="py-2">Label</th>
                <th className="py-2">Enabled</th>
                <th className="py-2">Current</th>
              </tr>
            </thead>
            <tbody>
              {(device?.controls || []).map((c) => (
                <tr key={c.key} className="border-t">
                  <td className="py-2 font-medium">{c.key}</td>
                  <td className="py-2">{c.label || ""}</td>
                  <td className="py-2">{c.isEnabled ? "true" : "false"}</td>
                  <td className="py-2">{String(currentStatus?.[c.key] ?? "")}</td>
                </tr>
              ))}
              {(device?.controls || []).length === 0 ? (
                <tr>
                  <td className="py-3 text-sm text-slate-500" colSpan={4}>
                    No controls
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4 rounded border bg-white p-3">
        <div className="text-sm font-medium">MQTT log (selected device)</div>
        <div className="mt-2 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs text-slate-600">
              <tr>
                <th className="py-2">Time</th>
                <th className="py-2">Dir</th>
                <th className="py-2">Topic</th>
                <th className="py-2">Payload</th>
              </tr>
            </thead>
            <tbody>
              {mqttLog
                .slice()
                .reverse()
                .map((m, idx) => (
                  <tr key={idx} className="border-t">
                    <td className="py-2 whitespace-nowrap">{formatDate(m.ts)}</td>
                    <td className="py-2">{m.dir}</td>
                    <td className="py-2 font-mono text-xs">{m.topic}</td>
                    <td className="py-2 font-mono text-xs">{String(m.payload).slice(0, 200)}</td>
                  </tr>
                ))}
              {mqttLog.length === 0 ? (
                <tr>
                  <td className="py-3 text-sm text-slate-500" colSpan={4}>
                    No mqtt log
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-2 text-sm font-medium">Lịch sử thông số (10 phút, cập nhật liên tục)</div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {sensorCharts.map((c) => (
            <LineChart key={c.key} title={c.key} ts={series.ts} values={c.values} />
          ))}
          {sensorCharts.length === 0 ? <div className="text-sm text-slate-500">No sensor history</div> : null}
        </div>
      </div>
    </Modal>
  );
}
