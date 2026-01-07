function toNumber(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

export default function LineChart({ title, ts, values, height = 140 }) {
  const w = 900;
  const h = height;
  const pad = 24;

  const data = Array.isArray(values) ? values.map(toNumber) : [];
  const n = data.length;

  const min = n ? Math.min(...data) : 0;
  const max = n ? Math.max(...data) : 0;
  const span = max - min || 1;

  const points = data
    .map((v, i) => {
      const x = pad + (i * (w - pad * 2)) / Math.max(1, n - 1);
      const y = pad + ((max - v) * (h - pad * 2)) / span;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  const latest = n ? data[n - 1] : 0;

  return (
    <div className="rounded border bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-slate-600">latest: {latest}</div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }}>
        <rect x="0" y="0" width={w} height={h} fill="white" />

        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#e2e8f0" strokeWidth="2" />
        <line x1={pad} y1={pad} x2={pad} y2={h - pad} stroke="#e2e8f0" strokeWidth="2" />

        <polyline fill="none" stroke="#0f172a" strokeWidth="2.5" points={points} />
      </svg>

      <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
        <div>min: {min}</div>
        <div>max: {max}</div>
        <div>{Array.isArray(ts) && ts.length ? new Date(ts[ts.length - 1]).toLocaleTimeString() : ""}</div>
      </div>
    </div>
  );
}
