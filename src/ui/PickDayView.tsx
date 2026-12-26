import React, { useMemo, useState } from 'react';
import type { GanzhiModel } from '../model';
import { gzHanzi } from '../core/types';
import { balanceSummary, type ScoredDay } from '../core/dayScore';
import { startOfDay } from '../core/calendar';
import { monthDay, weekday } from '../format';
import { PickTrendChart } from './Charts';
import { TopBar } from './common';
import { toneVar } from './colors';

const HORIZON = 30, PAST = 5, TOP = 10, BOTTOM = 10;

export function PickDayView({ model, onOpenDay, onOpenSetup, onToggleTheme }: {
  model: GanzhiModel; onOpenDay: (noon: number) => void; onOpenSetup: () => void; onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<'best' | 'worst'>('best');
  const [showList, setShowList] = useState(false);
  const [copied, setCopied] = useState(false);
  const todayStart = startOfDay(model.now);

  const all = useMemo(() => model.scoredDays(HORIZON, 0), [model]);
  const ranked = useMemo(() => (mode === 'best' ? all.slice(0, TOP) : [...all.slice(-BOTTOM)].reverse()), [all, mode]);
  const rankOf = useMemo(() => new Map(ranked.map((it, i) => [it.date, i + 1])), [ranked]);
  const listItems = useMemo(() => [...ranked].sort((a, b) => a.date - b.date), [ranked]);

  const trendItems = useMemo(() => model.scoredDays(HORIZON, PAST).sort((a, b) => a.date - b.date), [model]);
  const trend = useMemo(() => {
    const topDates = new Set(
      trendItems.filter((it) => it.date >= todayStart).sort((a, b) => b.report.rankScore - a.report.rankScore).slice(0, TOP).map((it) => it.date),
    );
    const topIdx = new Set(trendItems.map((it, i) => (topDates.has(it.date) ? i : -1)).filter((i) => i >= 0));
    const todayIdx = trendItems.findIndex((it) => it.date === todayStart);
    return { topIdx, todayIdx };
  }, [trendItems, todayStart]);

  const copyShare = async () => {
    const who = model.activeProfile?.name ?? '我';
    const title = mode === 'best' ? '宜' : '忌';
    const lines = [`${who} · 未来 ${HORIZON} 天${title}日（${mode === 'best' ? '前' : '后'} ${ranked.length} 天）`, ''];
    for (const item of ranked) lines.push(`${monthDay(item.date)}  ${gzHanzi(item.report.ganzhi.day)}日  ${item.report.tone}`);
    lines.push('', '按个人八字排出，仅供安排日程参考。');
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* ignore */ }
  };

  if (!model.birth) {
    return (
      <div className="page">
        <TopBar title="择日" left={<button className="icon-btn accent" onClick={onToggleTheme}>◐</button>} />
        <div className="card">
          <div className="empty">
            <div className="big">📅</div>
            <h3>先录入生辰，才能择日</h3>
            <p>择日需要知道你的日主，才能判断流日与你原局是合还是冲。</p>
            <button className="btn primary" onClick={onOpenSetup}>录入生辰</button>
          </div>
        </div>
      </div>
    );
  }

  const range = listItems.length > 0 ? `${monthDay(listItems[0].date)} – ${monthDay(listItems[listItems.length - 1].date)}` : '';
  const scores = listItems.map((x) => x.score.score);
  const maxScore = Math.max(...scores), minScore = Math.min(...scores);
  const fDates = trendItems[0], lDates = trendItems[trendItems.length - 1];

  return (
    <div className="page">
      <TopBar
        title="择日"
        left={<button className="icon-btn accent" onClick={onToggleTheme}>◐</button>}
        right={<button className="icon-btn accent" onClick={copyShare} aria-label="复制榜单">{copied ? '✓' : '⤴'}</button>}
      />
      <div className="stack">
        <div className="card">
          <div className="row between caption muted"><span>未来 {HORIZON} 天</span><span>按综合分排序</span></div>
          <div className="serif" style={{ fontSize: 22, fontWeight: 600, margin: '4px 0 8px' }}>
            {mode === 'best' ? `相对顺的 ${TOP} 天` : `相对差的 ${BOTTOM} 天`}
          </div>
          <div className="segmented" style={{ marginBottom: 10 }}>
            <button className={mode === 'best' ? 'on' : ''} onClick={() => setMode('best')}>相对顺</button>
            <button className={mode === 'worst' ? 'on' : ''} onClick={() => setMode('worst')}>相对差</button>
          </div>
          {model.chart && <div className="caption" style={{ fontWeight: 500, lineHeight: 1.6, marginBottom: 8 }}>{balanceSummary(model.chart)}</div>}
          <div className="footnote">评分看「这一天十六个字合起来，比只有原局时更贴近理想配比，还是更远」。合化、冲刑害破都在里面，不是参考项。</div>
          <div className="footnote" style={{ marginTop: 6 }}>标签「补水」指流日干支本身带来的五行；「·化木」指合化另外生出的五行，两者可能不同。</div>
        </div>

        <div className="card">
          <div className="row between top">
            <div>
              <div className="caption muted">近 {PAST + HORIZON} 天走势</div>
              <div className="micro muted">{fDates && lDates ? `${monthDay(fDates.date)} – ${monthDay(lDates.date)}` : ''}</div>
            </div>
            <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-end' }}>
              {(['大顺', '顺势', '平稳', '起伏', '收敛'] as const).map((t) => (
                <span key={t} className="micro muted"><span className="legend-dot" style={{ background: toneVar(t) }} />{t}</span>
              ))}
            </div>
          </div>
          <PickTrendChart
            items={trendItems.map((it) => ({ date: it.date, score: it.report.rankScore, tone: it.report.tone }))}
            topIdx={trend.topIdx} todayIdx={trend.todayIdx}
          />
          <div className="footnote" style={{ marginTop: 8 }}>红竖线是今天。左边 5 天是已过去的参照，右边才能选。点在零线以上表示比本命更平衡，以下更失衡。</div>
        </div>

        <div className="card">
          <button className="collapse-head" onClick={() => setShowList((v) => !v)}>
            <span>
              <div style={{ fontWeight: 500 }}>{mode === 'best' ? `相对顺的 ${TOP} 天` : `相对差的 ${BOTTOM} 天`}</div>
              <div className="caption muted">{range} · 按日期先后</div>
            </span>
            <span className="chev">{showList ? '▴' : '▾'}</span>
          </button>
          {showList && (
            <div style={{ marginTop: 8 }}>
              <hr className="divider" style={{ marginTop: 0 }} />
              {listItems.map((item) => (
                <PickRow key={item.date} item={item} rank={rankOf.get(item.date) ?? 0} maxScore={maxScore} minScore={minScore}
                  mode={mode} isToday={item.date === todayStart} onOpen={() => onOpenDay(item.noon)} />
              ))}
            </div>
          )}
        </div>

        <div className="disclaimer">点开任一天可看完整依据。评分只做相对比较，请结合实际情况判断。</div>
      </div>
    </div>
  );
}

function PickRow({ item, rank, maxScore, minScore, mode, isToday, onOpen }: {
  item: ScoredDay; rank: number; maxScore: number; minScore: number; mode: 'best' | 'worst'; isToday: boolean; onOpen: () => void;
}) {
  const range = mode === 'best' ? [3, 5] : [1, 3];
  const ratio = maxScore > minScore ? (item.score.score - minScore) / (maxScore - minScore) : 0.5;
  const filled = Math.round(range[0] + ratio * (range[1] - range[0]));
  const starCls = filled >= 4 ? 'pos' : filled === 3 ? 'mid' : 'neg';
  const polColor = item.score.polarity > 0 ? 'var(--tone-smooth)' : item.score.polarity < 0 ? 'var(--tone-clash)' : 'var(--sub)';
  return (
    <button className="pick-row" onClick={onOpen}>
      <span className="pick-rank">#{rank}</span>
      <span>
        <div className="row" style={{ gap: 6 }}>
          <span className="pick-date mono">{monthDay(item.date)}</span>
          <span className="caption muted">{weekday(item.date)}</span>
          {isToday && <span className="tag" style={{ fontSize: 10, padding: '0 5px' }}>今天</span>}
        </div>
        <div className="pick-sub">
          {item.score.balanceNote && <span className="pick-note">{item.score.balanceNote}</span>}
          <span style={{ color: polColor, fontSize: 12 }}>{item.score.highlight}</span>
        </div>
        {item.score.flags.length > 0 && <div className="micro" style={{ color: 'var(--tone-tense)' }}>※ {item.score.flags.join(' · ')}</div>}
      </span>
      <span className="pick-right">
        <div className="pick-gz">{gzHanzi(item.report.ganzhi.day)}</div>
        <div className="stars">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i < filled ? `on ${starCls}` : ''} />)}</div>
      </span>
      <span className="chev">›</span>
    </button>
  );
}
