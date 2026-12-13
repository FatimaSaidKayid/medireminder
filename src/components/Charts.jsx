// الرسوم البيانية مرسومة بعنصر SVG بدون مكتبات خارجية

// حلقة دائرية تعرض نسبة مئوية
export function Ring({ value, size = 160, stroke = 18, color = '#2cc5a8', children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#dce8fb" strokeWidth={stroke} />
        {/* القوس الملون بطول يساوي النسبة */}
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${(c * (value || 0)) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

// رسم خطي مع تظليل يوضح تطور الالتزام
export function LineChart({ points, labels }) {
  const W = 620, H = 270, L = 55, R = 25, T = 20, B = 60;
  // تحويل رقم النقطة وقيمتها إلى إحداثيات داخل الرسم
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, points.length - 1);
  const y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const valid = points.map((v, i) => [i, v]).filter(([, v]) => v !== null);
  const line = valid.map(([i, v]) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg className="line-chart" viewBox={`0 0 ${W} ${H}`} role="img" direction="ltr">
      <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1677f2" stopOpacity=".28" /><stop offset="1" stopColor="#1677f2" stopOpacity=".03" /></linearGradient></defs>
      {/* خطوط الشبكة الأفقية ونسبها */}
      {[100, 75, 50, 25, 0].map((v) => (<g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#dbe6f8" /><text x={L - 10} y={y(v) + 4} textAnchor="end">{v}%</text></g>))}
      {/* خطوط الأيام وأسماؤها */}
      {labels.map((l, i) => (<g key={i}><line x1={x(i)} x2={x(i)} y1={T} y2={y(0)} stroke="#e8f0fc" />{l.map((s, j) => <text key={j} x={x(i)} y={H - B + 24 + j * 18} textAnchor="middle">{s}</text>)}</g>))}
      {valid.length > 0 && <polygon points={`${x(valid[0][0])},${y(0)} ${line} ${x(valid.at(-1)[0])},${y(0)}`} fill="url(#fill)" />}
      <polyline points={line} fill="none" stroke="#1677f2" strokeWidth="3" />
      {valid.map(([i, v]) => <circle key={i} cx={x(i)} cy={y(v)} r="6" fill="#1677f2" stroke="#fff" strokeWidth="2"><title>{v}%</title></circle>)}
    </svg>
  );
}

// مخطط دائري يوضح توزيع الجرعات
export function Donut({ parts, size = 210, children }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  let acc = 0;
  // نبني تدرجاً مخروطياً: لكل جزء بداية ونهاية
  const stops = parts.map((p) => { const a = acc; acc += total ? (p.value / total) * 100 : 0; return `${p.color} ${a}% ${acc}%`; });
  return (
    <div className="donut" style={{ width: size, height: size, background: total ? `conic-gradient(${stops})` : 'var(--line)' }}>
      <div>{children}</div>
    </div>
  );
}
