import React from 'react';
import type { CycleTrendPoint, DayTone } from '../core/score';
import { toneHex } from './colors';

function path(points: [number, number][]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}
function smooth(points: [number, number][]): string {
  if (points.length < 3) return path(points);
  // Catmull-Rom → 三次贝塞尔，和 Swift Charts 的 catmullRom 观感接近
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function CycleTrendChart({ points, highlightTop = 3, includeZero = true, showAverage = true }: {
  points: CycleTrendPoint[]; highlightTop?: number; includeZero?: boolean; showAverage?: boolean;
}) {
  if (points.length === 0) return null;
  const W = 340, H = 160;
  const L = 34, R = 10, T = 10, B = 38;
  const pw = W - L - R, ph = H - T - B;
  const hasAverage = showAverage && points.some((p) => p.averageScore !== null);
  const all: number[] = points.map((p) => p.score);
  if (hasAverage) for (const p of points) if (p.averageScore !== null) all.push(p.averageScore);
  const lo = Math.min(...all), hi = Math.max(...all);
  const pad = Math.max((hi - lo) * 0.18, 1.5);
  const yMin = (includeZero ? Math.min(lo, 0) : lo) - pad;
  const yMax = hi + pad;
  const x = (i: number) => L + (pw * i) / Math.max(1, points.length - 1);
  const y = (v: number) => T + ph * (1 - (v - yMin) / (yMax - yMin));
  const topIdx = new Set(points.map((p, i) => [i, p.score] as [number, number]).sort((a, b) => b[1] - a[1]).slice(0, highlightTop).map(([i]) => i));
  const curIdx = points.findIndex((p) => p.isCurrent);
  const pts = points.map((p, i) => [x(i), y(p.score)] as [number, number]);
  const zeroY = y(0);
  const ticks = [yMin, (yMin + yMax) / 2, yMax];
  const line = smooth(pts);
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${(T + ph).toFixed(1)} L${pts[0][0].toFixed(1)},${(T + ph).toFixed(1)} Z`;

  return (
    <div>
      {hasAverage && (
        <div className="legend-row" style={{ marginBottom: 4 }}>
          <span><i style={{ display: 'inline-block', width: 14, height: 2, background: 'color-mix(in srgb, var(--sub) 62%, transparent)', borderRadius: 1, verticalAlign: 'middle' }} /> 运本身</span>
          <span><i style={{ display: 'inline-block', width: 14, borderTop: '2px dashed color-mix(in srgb, var(--cinnabar) 60%, transparent)', verticalAlign: 'middle' }} /> 实际年景</span>
        </div>
      )}
      <svg className="svg-chart" viewBox={`0 0 ${W} ${H}`} role="img">
        {ticks.map((tv, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(tv)} y2={y(tv)} stroke="var(--line)" strokeWidth={1} />
            <text x={L - 5} y={y(tv) + 3} textAnchor="end" fontSize={9} fill="var(--faint)">{Math.round(tv)}</text>
          </g>
        ))}
        {zeroY >= T && zeroY <= T + ph && (
          <line x1={L} x2={W - R} y1={zeroY} y2={zeroY} stroke="var(--faint)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
        )}
        <path d={area} fill="url(#ctArea)" />
        {hasAverage && (() => {
          const avgPts: [number, number][] = [];
          points.forEach((p, i) => { if (p.averageScore !== null) avgPts.push([x(i), y(p.averageScore)]); });
          return <path d={smooth(avgPts)} fill="none" stroke="var(--cinnabar)" strokeOpacity={0.55} strokeWidth={1.4} strokeDasharray="4 3" />;
        })()}
        <path d={line} fill="none" stroke="color-mix(in srgb, var(--sub) 62%, transparent)" strokeWidth={1.8} />
        {points.map((p, i) => (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={y(p.score)} y2={T + ph} stroke="var(--line)" strokeWidth={1} strokeDasharray="2 2" />
            {hasAverage && p.averageScore !== null && (
              <circle cx={x(i)} cy={y(p.averageScore)} r={2} fill="var(--cinnabar)" opacity={0.45} />
            )}
            <circle cx={x(i)} cy={y(p.score)} r={topIdx.has(i) ? 5 : 3} fill={toneHex(p.tone)} />
            <text x={x(i)} y={T + ph + 13} textAnchor="middle" fontSize={10} fill={p.isCurrent ? 'var(--cinnabar)' : 'var(--sub)'} fontWeight={p.isCurrent ? 600 : 400}>{p.label}</text>
            <text x={x(i)} y={T + ph + 26} textAnchor="middle" fontSize={10} fill="var(--sub)" style={{ fontFamily: 'var(--serif)' }}>{gzLabel(p.gz)}</text>
          </g>
        ))}
        {curIdx >= 0 && (
          <line x1={x(curIdx)} x2={x(curIdx)} y1={T} y2={T + ph} stroke="var(--cinnabar)" strokeOpacity={0.4} strokeWidth={1} strokeDasharray="2 2" />
        )}
        <defs>
          <linearGradient id="ctArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sub)" stopOpacity={0.16} />
            <stop offset="100%" stopColor="var(--sub)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
function gzLabel(gz: number): string { return GAN[gz % 10] + ZHI[gz % 12]; }

export function MiniSparkline({ values, color, todayIndex }: { values: number[]; color: string; todayIndex: number }) {
  const W = 240, H = 44, pad = 4;
  const lo = Math.min(...values) - 0.15, hi = Math.max(...values) + 0.15;
  const x = (i: number) => pad + ((W - pad * 2) * i) / Math.max(1, values.length - 1);
  const y = (v: number) => pad + (H - pad * 2) * (1 - (v - lo) / (hi - lo));
  const pts = values.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smooth(pts);
  const area = `${line} L${x(values.length - 1).toFixed(1)},${H - pad} L${x(0).toFixed(1)},${H - pad} Z`;
  const mid = y((lo + hi) / 2);
  const gid = `sp-${color.replace(/[^a-z0-9]/gi, '')}-${values.length}`;
  return (
    <svg className="svg-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: 44 }}>
      <line x1={pad} x2={W - pad} y1={mid} y2={mid} stroke="var(--line)" strokeWidth={1} />
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.3} strokeLinejoin="round" />
      {todayIndex >= 0 && todayIndex < values.length && (
        <>
          <line x1={x(todayIndex)} x2={x(todayIndex)} y1={pad} y2={H - pad} stroke="var(--cinnabar)" strokeOpacity={0.3} strokeWidth={1} strokeDasharray="2 2" />
          <circle cx={x(todayIndex)} cy={y(values[todayIndex])} r={2.4} fill={color} />
        </>
      )}
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0.02} />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function BalanceChart({ points, todayIndex }: { points: { date: number; deviation: number }[]; todayIndex: number }) {
  if (points.length === 0) return null;
  const W = 340, H = 132, L = 28, R = 8, T = 8, B = 28;
  const pw = W - L - R, ph = H - T - B;
  const devs = points.map((p) => p.deviation);
  const bLow = Math.max(0, Math.min(...devs) - 0.04);
  const bHigh = Math.max(...devs) + 0.04;
  const bal = (d: number) => bHigh - d;
  const x = (i: number) => L + (pw * i) / Math.max(1, points.length - 1);
  const y = (v: number) => T + ph * (1 - (v - 0) / (bHigh - bLow));
  const pts = points.map((p, i) => [x(i), y(bal(p.deviation))] as [number, number]);
  const line = smooth(pts);
  const area = `${line} L${x(points.length - 1).toFixed(1)},${T + ph} L${x(0).toFixed(1)},${T + ph} Z`;
  let bestI = 0, worstI = 0;
  points.forEach((p, i) => { if (p.deviation < points[bestI].deviation) bestI = i; if (p.deviation > points[worstI].deviation) worstI = i; });
  const labelIdx = points.map((_, i) => i).filter((i) => i % 4 === 0);
  return (
    <svg className="svg-chart" viewBox={`0 0 ${W} ${H}`}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={T + ph * (1 - f)} y2={T + ph * (1 - f)} stroke="var(--line)" strokeWidth={1} />
          <text x={L - 4} y={T + ph * (1 - f) + 3} textAnchor="end" fontSize={9} fill="var(--faint)">{(bLow + (bHigh - bLow) * f).toFixed(1)}</text>
        </g>
      ))}
      <path d={area} fill="url(#bcArea)" />
      <path d={line} fill="none" stroke="var(--balance)" strokeWidth={1.6} />
      {todayIndex >= 0 && todayIndex < points.length && (
        <line x1={x(todayIndex)} x2={x(todayIndex)} y1={T} y2={T + ph} stroke="var(--faint)" strokeOpacity={0.6} strokeWidth={1} strokeDasharray="3 3" />
      )}
      <circle cx={x(bestI)} cy={y(bal(points[bestI].deviation))} r={3.6} fill="var(--tone-smooth)" />
      <circle cx={x(worstI)} cy={y(bal(points[worstI].deviation))} r={3.6} fill="var(--tone-clash)" />
      {labelIdx.map((i) => (
        <g key={i}>
          <line x1={x(i)} x2={x(i)} y1={y(bal(points[i].deviation))} y2={T + ph} stroke="var(--faint)" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="3 3" />
          <text x={Math.min(Math.max(x(i), L + 6), W - R - 6)} y={T + ph + 12} textAnchor="middle" fontSize={9} fill="var(--sub)">{dayNum(points[i].date)}</text>
          <text x={Math.min(Math.max(x(i), L + 6), W - R - 6)} y={T + ph + 22} textAnchor="middle" fontSize={8} fill="var(--faint)">{monthLabel(points, i, labelIdx)}</text>
        </g>
      ))}
      <defs>
        <linearGradient id="bcArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--balance)" stopOpacity={0.28} />
          <stop offset="100%" stopColor="var(--balance)" stopOpacity={0.02} />
        </linearGradient>
      </defs>
    </svg>
  );
}
function dayNum(ms: number): number { const d = new Date(ms + 8 * 3600 * 1000); return d.getUTCDate(); }
function monthLabel(points: { date: number }[], i: number, labels: number[]): string {
  const m = new Date(points[i].date + 8 * 3600 * 1000).getUTCMonth() + 1;
  const isFirst = !labels.some((j) => j < i && new Date(points[j].date + 8 * 3600 * 1000).getUTCMonth() + 1 === m);
  return isFirst ? `(${m})` : '';
}

export function PickTrendChart({ items, topIdx, todayIdx }: {
  items: { date: number; score: number; tone: DayTone }[]; topIdx: Set<number>; todayIdx: number;
}) {
  if (items.length === 0) return null;
  const W = 340, H = 158, L = 28, R = 8, T = 10, B = 30;
  const pw = W - L - R, ph = H - T - B;
  const vals = items.map((i) => i.score);
  const lo = Math.min(Math.min(...vals), 0) - 2;
  const hi = Math.max(Math.max(...vals), 1) + 2;
  const x = (i: number) => L + (pw * i) / Math.max(1, items.length - 1);
  const y = (v: number) => T + ph * (1 - (v - lo) / (hi - lo));
  const pts = items.map((it, i) => [x(i), y(it.score)] as [number, number]);
  const line = smooth(pts);
  const area = `${line} L${x(items.length - 1).toFixed(1)},${T + ph} L${x(0).toFixed(1)},${T + ph} Z`;
  const zeroY = y(0);
  const ticks = [lo + 1, (lo + hi) / 2, hi - 1];
  const labelIdx = items.map((_, i) => i).filter((i) => i % 2 === 0);
  return (
    <svg className="svg-chart" viewBox={`0 0 ${W} ${H}`}>
      {ticks.map((tv, i) => (
        <g key={i}>
          <line x1={L} x2={W - R} y1={y(tv)} y2={y(tv)} stroke="var(--line)" strokeWidth={1} />
          <text x={L - 4} y={y(tv) + 3} textAnchor="end" fontSize={9} fill="var(--faint)">{Math.round(tv)}</text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={zeroY} y2={zeroY} stroke="var(--faint)" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
      <path d={area} fill="url(#pkArea)" />
      <path d={line} fill="none" stroke="color-mix(in srgb, var(--sub) 55%, transparent)" strokeWidth={1.4} />
      {todayIdx >= 0 && todayIdx < items.length && (
        <line x1={x(todayIdx)} x2={x(todayIdx)} y1={T} y2={T + ph} stroke="var(--cinnabar)" strokeOpacity={0.4} strokeWidth={1} />
      )}
      {items.map((it, i) => (
        <circle key={i} cx={x(i)} cy={y(it.score)} r={topIdx.has(i) ? 4.5 : 2.6} fill={toneHex(it.tone)} />
      ))}
      {labelIdx.map((i) => (
        <g key={i}>
          <line x1={x(i)} x2={x(i)} y1={y(items[i].score)} y2={T + ph} stroke="var(--faint)" strokeOpacity={0.4} strokeWidth={1} strokeDasharray="3 3" />
          <text x={x(i)} y={T + ph + 13} textAnchor="middle" fontSize={10} fill="var(--sub)">{dayNum(items[i].date)}</text>
        </g>
      ))}
      <defs>
        <linearGradient id="pkArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--sub)" stopOpacity={0.16} />
          <stop offset="100%" stopColor="var(--sub)" stopOpacity={0.02} />
        </linearGradient>
      </defs>
    </svg>
  );
}
