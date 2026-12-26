import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GanzhiModel } from '../model';
import { WUXING, gzGan, gzHanzi, gzZhi, zhiHidden, type BaZiChart, type Pillar } from '../core/types';
import {
  analyzePattern, balanceStrength, computeElementFlow, elementTrend, shenShaItems, tiaoHou,
  type ElementFlowLayer, type ShenShaItem,
} from '../core/analysis';
import {
  analyzeYearActivation, luckPhases, trendDecades, computeTone, jianChuName,
  type ActivationTier, type YearActivation, type LuckPhase,
} from '../core/score';
import { balanceSummary } from '../core/dayScore';
import { buildChart, natalConversions } from '../core/chart';
import { hourBoundaryAlert, hourAlertText, representativeHourDate, bjParts, dateBJ, termDateInYear } from '../core/calendar';
import { dateTime, fullDay, monthDay } from '../format';
import { CardHeader, TopBar, el } from './common';
import { BalanceChart, CycleTrendChart, MiniSparkline } from './Charts';
import { toneVar } from './colors';
import { lunarDisplayName, lunarMonthName } from '../core/calendar';

export function ChartView({ model, onOpenLuck, onOpenMonth, onEdit, onToggleTheme }: {
  model: GanzhiModel; onOpenLuck: (pillarIndex: number) => void; onOpenMonth: (year: number) => void; onEdit: () => void;
  onToggleTheme: () => void;
}) {
  const chart = model.chart;
  return (
    <div className="page">
      <TopBar
        title="四柱"
        left={<button className="icon-btn accent" onClick={onToggleTheme} aria-label="切换深浅色">◐</button>}
        right={<button className="btn ghost" style={{ border: 'none', color: 'var(--cinnabar)', padding: '6px 4px' }} onClick={onEdit}>编辑</button>}
      />
      {!chart ? (
        <div className="card"><div className="empty"><h3>还没有生辰</h3><button className="btn primary" onClick={onEdit}>录入生辰</button></div></div>
      ) : (
        <div className="stack">
          <HourBoundaryNote chart={chart} />
          <ChartCard chart={chart} />
          <ElementCard chart={chart} model={model} />
          <ElementFlowCard chart={chart} model={model} />
          <ElementTrendCard chart={chart} model={model} />
          {model.luck && <YearTimeline chart={chart} model={model} />}
          {model.luck && <LuckCard chart={chart} model={model} onOpenLuck={onOpenLuck} />}
          <SolarTimeNote chart={chart} />
          <ShenShaCard chart={chart} />
        </div>
      )}
    </div>
  );
}

// ───────────── 柱盘 ─────────────

function ChartCard({ chart }: { chart: BaZiChart }) {
  const pattern = useMemo(() => analyzePattern(chart), [chart]);
  const conv = useMemo(() => natalConversions(chart), [chart]);
  return (
    <div className="card" style={{ padding: 0 }}>
      {pattern && (
        <>
          <div className="pattern-row" style={{ padding: '10px 12px 8px' }}>
            <span className="row" style={{ gap: 6 }}>
              <span className="pattern-name">{pattern.name}</span>
              <span className="micro faint">{pattern.status}</span>
            </span>
            <span className="micro faint" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pattern.basis}</span>
          </div>
          <hr className="divider" style={{ margin: '0 12px' }} />
        </>
      )}
      <div className="pillar-grid">
        {chart.pillars.map((p, idx) => (
          <PillarCol key={p.position} p={p} target={conv.branchTargets.get(p.position)} last={idx === 3} />
        ))}
      </div>
    </div>
  );
}

function PillarCol({ p, target, last }: { p: Pillar; target?: string; last: boolean }) {
  const gz = p.gz;
  const gan = gzGan(gz), zhi = gzZhi(gz);
  const ganEl = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][gan];
  const zhiEl = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'][zhi];
  const naYinTable = ['海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
    '泉中水', '屋上土', '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木', '壁上土', '金箔金',
    '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'];
  return (
    <div className="pillar-col" style={last ? undefined : { borderRight: '1px solid var(--line)' }}>
      <div className="pillar-pos">{p.position[0]}</div>
      <div className={`pillar-god ${p.position === '日柱' ? 'day' : ''}`}>{p.stemTenGod ?? '日主'}</div>
      <div className={`pillar-gan ${el(ganEl as never)}`}>{'甲乙丙丁戊己庚辛壬癸'[gan]}</div>
      <div className="pillar-zhi-row">
        <span className={`pillar-zhi ${el(zhiEl as never)}`}>{'子丑寅卯辰巳午未申酉戌亥'[zhi]}</span>
        {target && <span className="pillar-zhi-note">·{target}</span>}
      </div>
      <div className="pillar-hidden">
        {p.hidden.map((h, i) => (
          <div key={i}>{'甲乙丙丁戊己庚辛壬癸'[h.gan]} {h.tenGod}</div>
        ))}
      </div>
      <div className="pillar-nayin">{naYinTable[Math.floor(gz / 2)]}</div>
    </div>
  );
}

// ───────────── 时辰交界 ─────────────

function HourBoundaryNote({ chart }: { chart: BaZiChart }) {
  const input = chart.input;
  const raw = dateBJ(input.year, input.month, input.day, input.hour, input.minute);
  const alert = hourBoundaryAlert(raw);
  const other = useMemo(() => {
    if (!alert) return null;
    const near = representativeHourDate(raw);
    const c = bjParts(near);
    return buildChart({ ...input, year: c.year, month: c.month, day: c.day, hour: c.hour, minute: c.minute });
  }, [alert, chart]);
  if (!alert) return null;
  return (
    <div className="card">
      <div className="row between">
        <span style={{ fontWeight: 500 }}>时辰可能在交界上</span>
        <span className="micro faint">{hourAlertText(alert)}</span>
      </div>
      <p className="micro muted" style={{ margin: '6px 0 10px', lineHeight: 1.6 }}>
        这一刻距{'子丑寅卯辰巳午未申酉戌亥'[alert.neighbour]}时只差几分钟，时柱会随之改变。若出生时间本身记得不精确，下面是另一种可能：
      </p>
      {other && (
        <div className="row" style={{ gap: 10 }}>
          <div className="grow">
            <div className="micro faint">按你填的</div>
            <div className="serif" style={{ fontSize: 20, fontWeight: 500, color: 'var(--cinnabar)' }}>{gzHanzi(chart.hourGZ)}</div>
          </div>
          <span className="micro faint">→</span>
          <div className="grow">
            <div className="micro faint">若晚/早半小时（{'子丑寅卯辰巳午未申酉戌亥'[alert.neighbour]}时）</div>
            <div className="serif" style={{ fontSize: 20, fontWeight: 500, color: 'var(--cinnabar)' }}>{gzHanzi(other.hourGZ)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ───────────── 五行 ─────────────

function currentLayers(model: GanzhiModel): ElementFlowLayer[] {
  const layers: ElementFlowLayer[] = [];
  if (model.luck) {
    const lp = model.luck.pillars.filter((p) => p.startDate <= model.now).pop() ?? model.luck.pillars[0];
    if (lp) layers.push({ name: '大运', gz: lp.gz, weight: 0.8 });
  }
  if (model.todayReport) {
    const g = model.todayReport.ganzhi;
    layers.push({ name: '流年', gz: g.year, weight: 0.5 });
    layers.push({ name: '流月', gz: g.month, weight: 0.3 });
    layers.push({ name: '流日', gz: g.day, weight: 0.15 });
  }
  return layers;
}

function useSharedScale(model: GanzhiModel, chart: BaZiChart): number {
  return useMemo(() => {
    const natalMax = Math.max(...chart.elementScores.map(([, s]) => s), 1);
    let currentMax = 1;
    if (model.todayReport?.balance) {
      const flow = computeElementFlow(chart, currentLayers(model), model.todayReport.balance);
      const natalTotal = Math.max(0.001, flow.items.reduce((s, i) => s + i.natal, 0));
      const currentTotal = Math.max(0.001, flow.items.reduce((s, i) => s + i.current, 0));
      const scale = natalTotal / currentTotal;
      currentMax = Math.max(...flow.items.map((i) => Math.max(i.natal, i.current * scale)), 1);
    }
    return Math.max(natalMax, currentMax, 1);
  }, [chart, model]);
}

function ElementCard({ chart, model }: { chart: BaZiChart; model: GanzhiModel }) {
  const maxScore = useSharedScale(model, chart);
  const scores = WUXING.map((e) => [e, chart.elementScores.find(([x]) => x === e)?.[1] ?? 0] as [typeof e, number]);
  const conv = useMemo(() => natalConversions(chart), [chart]);
  const convNote = useMemo(() => {
    if (conv.transformed.size === 0) return '';
    const parts: string[] = [];
    const byTarget = new Map<string, string[]>();
    for (const [pos, elv] of conv.branchTargets) {
      const arr = byTarget.get(elv) ?? [];
      const pillar = chart.pillars.find((p) => p.position === pos);
      if (pillar) arr.push('子丑寅卯辰巳午未申酉戌亥'[gzZhi(pillar.gz)]);
      byTarget.set(elv, arr);
    }
    for (const [elv, names] of [...byTarget.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) parts.push(`${names.join('')} 化${elv}`);
    if (conv.stemTargets.size > 0) {
      const names = [...conv.stemTargets.keys()].map((pos) => chart.pillars.find((p) => p.position === pos)).filter(Boolean).map((p) => '甲乙丙丁戊己庚辛壬癸'[gzGan(p!.gz)]).join('');
      parts.push(`${names} 合化`);
    }
    return `原局已合化：${parts.join('，')}。此处五行按八字本身计，合化的影响体现在当日与走势里。`;
  }, [chart, conv]);
  return (
    <div className="card">
      <CardHeader title="原局五行" trailing={`日主 ${'甲乙丙丁戊己庚辛壬癸'[chart.dayMaster]}${(['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][chart.dayMaster])} · ${chart.yearPolarity}`} />
      {scores.map(([e, v]) => (
        <div className="bar-row" key={e}>
          <span className={`bar-name ${el(e)}`}>{e}</span>
          <div className="bar-track"><div className={`bar-fill bg-el-${e}`} style={{ width: `${Math.max(4, (v / maxScore) * 100)}%` }} /></div>
          <span className="bar-val">{v.toFixed(1)}</span>
        </div>
      ))}
      {convNote && <div className="micro faint" style={{ marginTop: 8, lineHeight: 1.55 }}>{convNote}</div>}
    </div>
  );
}

function ElementFlowCard({ chart, model }: { chart: BaZiChart; model: GanzhiModel }) {
  const maxScore = useSharedScale(model, chart);
  const layers = useMemo(() => currentLayers(model), [model]);
  const flow = useMemo(() => computeElementFlow(chart, layers, model.todayReport?.balance ?? null), [chart, layers, model.todayReport]);
  const natalTotal = Math.max(0.001, flow.items.reduce((s, i) => s + i.natal, 0));
  const currentTotal = Math.max(0.001, flow.items.reduce((s, i) => s + i.current, 0));
  const scale = natalTotal / currentTotal;
  return (
    <div className="card">
      <CardHeader title="当下五行" trailing="十六字合参" />
      {flow.items.map((it) => {
        const scaled = it.current * scale;
        const delta = scaled - it.natal;
        return (
          <div className="bar-row" key={it.element}>
            <span className={`bar-name ${el(it.element)}`}>{it.element}</span>
            <div className="bar-track">
              <div className={`bar-fill bg-el-${it.element}`} style={{ width: `${Math.max(3, (scaled / maxScore) * 100)}%` }} />
              <div className="bar-mark" style={{ left: `calc(${Math.min(100, (it.natal / maxScore) * 100)}% - 1px)` }} />
            </div>
            <span className="bar-val">{scaled.toFixed(1)}<span className="delta">({Math.abs(delta) < 0.05 ? '持平' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`})</span></span>
          </div>
        );
      })}
      <div className="caption muted" style={{ marginTop: 8 }}>{flow.layers.map((l) => `${l.name} ${gzHanzi(l.gz)}`).join(' · ')}</div>
      <div className="caption faint" style={{ marginTop: 4, lineHeight: 1.55 }}>数值已折算到与原局同一总量；细线为原局位置，括号为相对原局的变化</div>
    </div>
  );
}

function ElementTrendCard({ chart, model }: { chart: BaZiChart; model: GanzhiModel }) {
  const points = useMemo(() => elementTrend(chart, model.luck, model.now, 30, 30), [chart, model.luck, model.now]);
  if (points.length === 0) return null;
  const todayIdx = points.findIndex((p) => p.dayOffset === 0);
  let best = points[0], worst = points[0];
  for (const p of points) { if (p.deviation < best.deviation) best = p; if (p.deviation > worst.deviation) worst = p; }
  return (
    <div className="card">
      <CardHeader title="五行与平衡走势" trailing="前后各 30 天" />
      {WUXING.map((e) => {
        const values = points.map((p) => p.scores.get(e) ?? 0);
        const latest = todayIdx >= 0 ? values[todayIdx] : values[values.length - 1];
        const peak = Math.max(...values);
        return (
          <div className="mini-chart-row" key={e}>
            <div className="mini-label">
              <div className={`name ${el(e)}`}>{e}</div>
              <div className="val">{latest.toFixed(1)}</div>
              <div className="peak">峰 {peak.toFixed(1)}</div>
            </div>
            <MiniSparkline values={values} color={`var(--el-${{ 木: 'mu', 火: 'huo', 土: 'tu', 金: 'jin', 水: 'shui' }[e]})`} todayIndex={todayIdx} />
          </div>
        );
      })}
      <hr className="divider" />
      <div className="caption muted" style={{ marginBottom: 4 }}>五行平衡度 · 越高越贴近你的理想配比</div>
      <BalanceChart points={points.map((p) => ({ date: p.date, deviation: p.deviation }))} todayIndex={todayIdx} />
      <div className="legend-row" style={{ marginTop: 4 }}>
        <span><span className="legend-dot" style={{ background: 'var(--tone-smooth)' }} />最匀 {monthDay(best.date)}</span>
        <span><span className="legend-dot" style={{ background: 'var(--tone-clash)' }} />最偏 {monthDay(worst.date)}</span>
      </div>
      <div className="footnote" style={{ marginTop: 8 }}>曲线为每日的平衡度：越高越接近你的理想配比，峰在上是好日子，谷在下是偏枯日。数值由「当下五行」同一口径折算。虚线为今天。</div>
    </div>
  );
}

// ───────────── 年运时间线 ─────────────

const TIER_FILL: Record<ActivationTier, string> = {
  主年: 'var(--cinnabar)',
  次线: 'color-mix(in srgb, var(--cinnabar) 62%, transparent)',
  引动年: 'color-mix(in srgb, var(--cinnabar) 30%, transparent)',
  平年: 'color-mix(in srgb, var(--faint) 22%, transparent)',
};

function YearTimeline({ chart, model }: { chart: BaZiChart; model: GanzhiModel }) {
  const [selected, setSelected] = useState<number | null>(null);
  const currentYear = bjParts(model.now).year;
  const activations = useMemo(() => {
    const birthYear = bjParts(chart.effectiveDate).year;
    const start = Math.max(1900, birthYear);
    const end = Math.min(2100, Math.max(currentYear + 30, birthYear + 1));
    const out: YearActivation[] = [];
    for (let y = start; y <= end; y++) {
      const a = analyzeYearActivation(y, chart, model.luck);
      if (a) out.push(a);
    }
    return out;
  }, [chart, model.luck, currentYear]);
  const sel = selected !== null ? activations.find((a) => a.year === selected) : null;
  return (
    <div className="card">
      <CardHeader title="年运" trailing={`${activations.length} 年 · 点击查看`} />
      <div className="year-cells">
        {activations.map((item) => {
          const isCurrent = item.year === currentYear;
          const picked = selected === item.year;
          return (
            <button key={item.year} className={`year-cell ${picked ? 'picked' : ''} ${isCurrent ? 'current' : ''}`}
              onClick={() => setSelected(picked ? null : item.year)}>
              <span className="cell" style={{ background: TIER_FILL[item.tier] }} />
              <span className="lbl">{item.age % 5 === 0 ? item.age : isCurrent ? '今' : ' '}</span>
            </button>
          );
        })}
      </div>
      {sel ? <YearDetail item={sel} /> : <div className="micro faint">深浅表示该年被引动的程度。点任意一年看具体引动了哪些宫位。</div>}
    </div>
  );
}

function YearDetail({ item }: { item: YearActivation }) {
  return (
    <div className="year-detail">
      <hr className="divider" />
      <div className="row between">
        <span className="row" style={{ gap: 6 }}>
          <span style={{ fontWeight: 500 }}>{item.year} {gzHanzi(item.gz)}年</span>
          <span className="micro faint">{item.age} 岁</span>
        </span>
        <span className="micro" style={{ color: item.tier === '平年' ? 'var(--faint)' : 'var(--cinnabar)', fontWeight: 500 }}>{item.tier}</span>
      </div>
      {item.primaryPalace ? (
        <div className="row" style={{ gap: 4 }}>
          <span className="micro faint">主宫</span>
          <span className="micro" style={{ color: 'var(--cinnabar)', fontWeight: 500 }}>{palaceOf(item.primaryPalace)}</span>
          {item.secondaryPalace && <span className="micro faint">· 次 {palaceOf(item.secondaryPalace)}</span>}
        </div>
      ) : item.primaryReason ? <div className="micro faint">{item.primaryReason}</div> : null}
      {item.hits.length === 0 && item.stemTriggers.length === 0 && <div className="micro muted">这一年原局未见明显引动。</div>}
      {item.stemTriggers.map((t, i) => (
        <div className="hit-line" key={i}>
          <span className="trigger-pill">天干</span>
          <span style={{ fontWeight: 500 }}>{t.label}</span>
        </div>
      ))}
      {item.hits.slice(0, 6).map((h, i) => (
        <div className="hit-line" key={i}>
          <span style={{ color: h.relation === '六冲' || h.relation === '相刑' || h.relation === '六害' || h.relation === '相破' || h.relation === '自刑' ? 'var(--tone-clash)' : 'var(--tone-great)' }}>{h.fromSlot}{h.relation}</span>
          <span className="muted">{h.palace}</span>
          <span className="w">{h.weight}</span>
        </div>
      ))}
      {item.hits.length > 6 && <div className="micro faint">另有 {item.hits.length - 6} 处较弱引动</div>}
      <div className="micro faint" style={{ marginTop: 4 }}>引动是可能，不是必然。原局有象，岁运引动才可能应。</div>
    </div>
  );
}
function palaceOf(p: string): string {
  switch (p) {
    case '年柱': return '祖辈 · 童年';
    case '月柱': return '父母 · 事业';
    case '日柱': return '自身 · 配偶';
    default: return '子女 · 晚年';
  }
}

// ───────────── 大运 ─────────────

function LuckCard({ chart, model, onOpenLuck }: { chart: BaZiChart; model: GanzhiModel; onOpenLuck: (i: number) => void }) {
  const [showDetail, setShowDetail] = useState(false);
  const luck = model.luck!;
  const phases = useMemo(() => luckPhases(luck, chart), [luck, chart]);
  const currentIndex = useMemo(() => {
    let found = luck.pillars[0];
    for (const p of luck.pillars) if (p.startDate <= model.now) found = p;
    return found?.index ?? 1;
  }, [luck, model.now]);
  const scores = phases.map((p) => p.score);
  const maxScore = Math.max(...scores), minScore = Math.min(...scores);
  const stripRef = useRef<HTMLDivElement>(null);
  const curRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (curRef.current) {
      curRef.current.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }, [currentIndex]);
  const tenPoints = useMemo(
    () => trendDecades(luck, chart, model.now, model.thresholds('ten')), [luck, chart, model.now, model]);

  return (
    <div className="card">
      <CardHeader title="大运" trailing={`${luck.isForward ? '顺排' : '逆排'} · ${luck.startAgeExact.toFixed(1)} 岁起运`} />
      <div className="caption" style={{ fontWeight: 500, lineHeight: 1.6, marginBottom: 4 }}>{balanceSummary(chart)}</div>
      <div className="luck-strip" ref={stripRef}>
        {phases.map((phase) => {
          const isCur = phase.pillar.index === currentIndex;
          return (
            <button key={phase.pillar.index} ref={isCur ? curRef : undefined} className={`luck-chip ${isCur ? 'current' : ''}`} onClick={() => onOpenLuck(phase.pillar.index)}>
              <div className="age">{phase.pillar.startAge}</div>
              <span className={`gz1 ${el(['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][gzGan(phase.pillar.gz)] as never)}`}>{'甲乙丙丁戊己庚辛壬癸'[gzGan(phase.pillar.gz)]}</span>
              <span className={`gz2 ${el(['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'][gzZhi(phase.pillar.gz)] as never)}`}>{'子丑寅卯辰巳午未申酉戌亥'[gzZhi(phase.pillar.gz)]}</span>
              <div className="god">{phase.pillar.stemTenGod}</div>
            </button>
          );
        })}
      </div>
      <hr className="divider" />
      <div className="section-title" style={{ marginBottom: 4 }}>十步走势 <span className="micro faint">每格十年</span></div>
      <CycleTrendChart points={tenPoints} highlightTop={3} />
      <hr className="divider" />
      <button className="collapse-head" onClick={() => setShowDetail((v) => !v)}>
        <span className="row" style={{ gap: 6 }}>
          <span className="caption muted">十步明细</span>
          <span className="micro faint">{phases.length} 步</span>
        </span>
        <span className="chev">{showDetail ? '▴' : '▾'}</span>
      </button>
      {showDetail && (
        <>
          <div style={{ marginTop: 6 }}>
            {phases.map((phase) => (
              <LuckRow key={phase.pillar.index} phase={phase} maxScore={maxScore} minScore={minScore} isCurrent={phase.pillar.index === currentIndex} onClick={() => onOpenLuck(phase.pillar.index)} />
            ))}
          </div>
          <div className="footnote" style={{ marginTop: 8 }}>按十二字合参算：原局 8 字 + 大运 2 字 + 流年 2 字。原局也参与合化 —— 被运限合住的字会改变性质，不是把原局当常量。分数只在本页内比较，不与择日页对照。</div>
        </>
      )}
    </div>
  );
}

function LuckRow({ phase, maxScore, minScore, isCurrent, onClick }: { phase: LuckPhase; maxScore: number; minScore: number; isCurrent: boolean; onClick: () => void }) {
  const ratio = maxScore > minScore ? (phase.score - minScore) / (maxScore - minScore) : 0.5;
  const gz = phase.pillar.gz;
  const g1 = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][gzGan(gz)];
  const g2 = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'][gzZhi(gz)];
  return (
    <button className="luck-row" onClick={onClick}>
      <span className="gzcol">
        <span className={`${el(g1 as never)}`}>{'甲乙丙丁戊己庚辛壬癸'[gzGan(gz)]}</span><br />
        <span className={`${el(g2 as never)}`}>{'子丑寅卯辰巳午未申酉戌亥'[gzZhi(gz)]}</span>
      </span>
      <span className="grow">
        <span className="row" style={{ gap: 6 }}>
          <span style={{ fontWeight: 500 }}>第 {phase.pillar.index} 运</span>
          {isCurrent && <span className="tag" style={{ fontSize: 10, padding: '0 5px' }}>当前</span>}
        </span>
        <div className="caption muted">{phase.pillar.startAge}–{phase.pillar.startAge + 9} 岁 · {phase.pillar.startYear} 起</div>
      </span>
      <span style={{ textAlign: 'right' }}>
        <div className="caption muted">{phase.pillar.stemTenGod}·{phase.pillar.branchTenGod}</div>
        {phase.note && <div className="micro" style={{ color: phase.note.startsWith('补') ? 'var(--tone-smooth)' : 'var(--tone-clash)' }}>{phase.note}</div>}
      </span>
      <span className="bar-mini"><i style={{ width: `${Math.max(12, ratio * 100)}%` }} /></span>
    </button>
  );
}

// ───────────── 排盘依据 ─────────────

function SolarTimeNote({ chart }: { chart: BaZiChart }) {
  const input = chart.input;
  const clock = dateBJ(input.year, input.month, input.day, input.hour, input.minute);
  return (
    <div className="card">
      <div className="caption muted" style={{ marginBottom: 6 }}>排盘依据</div>
      <div>钟表时间　{dateTime(clock)}</div>
      {input.usesTrueSolarTime && input.longitude != null && (
        <div>真太阳时　{dateTime(chart.effectiveDate)}（{chart.trueSolarOffsetMinutes >= 0 ? '+' : ''}{Math.round(chart.trueSolarOffsetMinutes)} 分钟）</div>
      )}
      <div className="caption muted" style={{ marginTop: 4 }}>农历　{chart.lunar.year} 年 {lunarMonthName(chart.lunar)}{lunarDisplayName(chart.lunar).slice(lunarMonthName(chart.lunar).length)}</div>
      <div className="caption muted">换日　{input.ziHourStartsNewDay ? '23:00 子初' : '00:00'}　· 月柱以节气为界</div>
    </div>
  );
}

// ───────────── 神煞 ─────────────

const TENDENCY_COLOR: Record<string, string> = {
  吉: 'var(--tone-great)', 偏吉: 'var(--tone-smooth)', 中性: 'var(--sub)', 双面: 'var(--tone-steady)', 偏忌: 'var(--tone-clash)',
};

function ShenShaCard({ chart }: { chart: BaZiChart }) {
  const items = useMemo(() => shenShaItems(chart), [chart]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (items.length === 0) return null;
  return (
    <div className="card">
      <CardHeader title="神煞" trailing={`${items.length} 项`} />
      <div className="micro faint" style={{ marginBottom: 8 }}>神煞为传统参考项，本应用不以神煞断吉凶，仅作性格与倾向的补充说明。</div>
      <hr className="divider" />
      {items.map((it: ShenShaItem) => {
        const isOpen = open.has(it.id);
        return (
          <div key={it.id}>
            <button className="shensha-row" style={{ display: 'block' }} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(it.id)) n.delete(it.id); else n.add(it.id); return n; })}>
              <span className="row between">
                <span className="row" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 500 }}>{it.name}</span>
                  <span className="tag" style={{ fontSize: 10, padding: '0 5px', color: TENDENCY_COLOR[it.tendency], background: `color-mix(in srgb, ${TENDENCY_COLOR[it.tendency]} 12%, transparent)` }}>{it.tendency}</span>
                  <span className="micro faint">{it.position[0]}柱</span>
                </span>
                <span className="chev" style={{ fontSize: 10 }}>{isOpen ? '▴' : '▾'}</span>
              </span>
            </button>
            {isOpen && <div className="shensha-note">{it.note}</div>}
          </div>
        );
      })}
    </div>
  );
}

void tiaoHou; void computeTone; void jianChuName; void fullDay; void toneVar; void zhiHidden; void termDateInYear;
