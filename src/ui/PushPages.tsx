import React, { useMemo } from 'react';
import type { GanzhiModel } from '../model';
import { gzGan, gzHanzi, gzZhi, type BaZiChart } from '../core/types';
import { luckPhase, trendMonths, trendYears, type LuckPhase } from '../core/score';
import { CycleTrendChart } from './Charts';
import { TopBar, el } from './common';

function toneOfScore(score: number, thresholds: { great: number; smooth: number; steady: number; tense: number }): string {
  if (score >= thresholds.great) return '大顺';
  if (score >= thresholds.smooth) return '顺势';
  if (score >= thresholds.steady) return '平稳';
  if (score >= thresholds.tense) return '起伏';
  return '收敛';
}

export function LuckPhasePage({ model, pillarIndex, chart, onBack, onOpenMonth }: {
  model: GanzhiModel; pillarIndex: number; chart: BaZiChart; onBack: () => void; onOpenMonth: (year: number) => void;
}) {
  const pillar = model.luck?.pillars.find((p) => p.index === pillarIndex);
  const phase = useMemo<LuckPhase | null>(() => (pillar ? luckPhase(pillar, chart) : null), [pillar, chart]);
  if (!phase || !pillar) return null;
  const gw = gzGan(pillar.gz), zw = gzZhi(pillar.gz);
  const g1 = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][gw];
  const g2 = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'][zw];
  const points = trendYears(phase, model.now, model.thresholds('twelve'));
  const scores = phase.years.map((y) => y.score);
  const maxScore = Math.max(...scores), minScore = Math.min(...scores);
  const note = phase.note;
  const dominant = note ? note.replace('补', '').replace('过旺', '').split('·')[0] : '';
  const explain = note ? (note.startsWith('补') ? '正好补上你原局缺的那一行，十年里的着力点在这里。' : note.includes('过旺') ? '而这一行原局已经偏多，再叠十年容易滞住，宜泄不宜再添。' : '') : '';

  return (
    <div className="page">
      <TopBar title={`第 ${pillar.index} 运 ${gzHanzi(pillar.gz)}`} left={<button className="icon-btn accent" onClick={onBack}>‹</button>} />
      <div className="stack">
        <div className="card">
          <div className="row top" style={{ gap: 12 }}>
            <span className="serif" style={{ fontSize: 44, fontWeight: 500, lineHeight: 1 }}>
              <span className={el(g1 as never)}>{'甲乙丙丁戊己庚辛壬癸'[gw]}</span>
              <span className={el(g2 as never)}>{'子丑寅卯辰巳午未申酉戌亥'[zw]}</span>
            </span>
            <div>
              <div className="muted">{pillar.startAge}–{pillar.startAge + 9} 岁</div>
              <div className="caption muted">{pillar.startYear}–{pillar.startYear + 9}</div>
            </div>
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
            <span className="tag">天干 {'甲乙丙丁戊己庚辛壬癸'[gw]} · {pillar.stemTenGod}</span>
            <span className="tag gray">地支 {'子丑寅卯辰巳午未申酉戌亥'[zw]} · {pillar.branchTenGod}</span>
          </div>
          {note && <p style={{ margin: '10px 0 0', lineHeight: 1.7 }}>这步运以{dominant}为主，{explain}</p>}
        </div>

        <div className="card">
          <div className="section-title" style={{ marginBottom: 6 }}>十年走势 <span className="micro faint">每格一年</span></div>
          <CycleTrendChart points={points} highlightTop={3} />
        </div>

        <div className="card">
          <div className="section-title" style={{ marginBottom: 8 }}>逐年走势 <span className="micro faint">相对高低</span></div>
          {phase.years.map((y) => {
            const ratio = maxScore > minScore ? (y.score - minScore) / (maxScore - minScore) : 0.5;
            const tone = toneOfScore(y.score, model.thresholds('twelve'));
            return (
              <button className="luck-row" key={y.year} onClick={() => onOpenMonth(y.year)}>
                <span className="mono caption muted" style={{ width: 42 }}>{y.year}</span>
                <span className="serif" style={{ width: 40 }}>{gzHanzi(y.gz)}</span>
                <span className="caption muted" style={{ width: 40 }}>{y.stemTenGod}</span>
                <span className="bar-mini" style={{ flex: 1, width: 'auto' }}><i style={{ width: `${Math.max(4, ratio * 100)}%`, background: `var(--tone-${{ 大顺: 'great', 顺势: 'smooth', 平稳: 'steady', 起伏: 'tense', 收敛: 'clash' }[tone]})`, opacity: 0.75 }} /></span>
                <span className="mono micro muted" style={{ width: 36, textAlign: 'right' }}>{y.score.toFixed(1)}</span>
              </button>
            );
          })}
        </div>

        {phase.best && phase.worst && phase.best.year !== phase.worst.year && (
          <div className="card">
            <div className="card-header"><span className="card-title">这十年里</span></div>
            {[
              { title: '相对顺', y: phase.best, color: 'var(--tone-smooth)' },
              { title: '相对紧', y: phase.worst, color: 'var(--tone-clash)' },
            ].map(({ title, y, color }, i) => (
              <React.Fragment key={title}>
                {i === 1 && <hr className="divider" />}
                <div className="row" style={{ gap: 10 }}>
                  <span className="caption" style={{ color, width: 46 }}>{title}</span>
                  <span className="mono" style={{ fontWeight: 500 }}>{y.year}</span>
                  <span className="serif">{gzHanzi(y.gz)}</span>
                  <span className="muted caption">{y.stemTenGod}·{y.branchTenGod}</span>
                  <span className="grow" />
                  <span className="caption muted">{y.age} 岁</span>
                </div>
              </React.Fragment>
            ))}
          </div>
        )}
        <div className="footnote">逐年按十二字合参算：原局 8 + 大运 2 + 流年 2，判合化。具体某个月、某一天的好坏，要看流月流日，请去择日页。</div>
      </div>
    </div>
  );
}

export function MonthTrendPage({ model, year, chart, onBack }: {
  model: GanzhiModel; year: number; chart: BaZiChart; onBack: () => void;
}) {
  const points = useMemo(() => (model.luck ? trendMonths(year, model.luck, chart, model.now, model.thresholds('fourteen')) : []), [year, model.luck, chart, model]);
  return (
    <div className="page">
      <TopBar title={`${year} 年流月`} left={<button className="icon-btn accent" onClick={onBack}>‹</button>} />
      <div className="stack">
        {points.length === 0 ? (
          <div className="card"><div className="muted">暂无数据</div></div>
        ) : (
          <>
            <div className="card">
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="caption muted">{year} 年逐月走势</span>
                <span className="micro muted">十四字合参 · 每格一月</span>
              </div>
              <CycleTrendChart points={points} highlightTop={3} includeZero />
            </div>
            <div className="card" style={{ paddingTop: 8, paddingBottom: 8 }}>
              {points.map((p, i) => {
                const g1 = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][gzGan(p.gz)];
                return (
                  <React.Fragment key={p.label}>
                    {i > 0 && <hr className="divider" style={{ margin: '0' }} />}
                    <div className="row" style={{ gap: 12, padding: '9px 0' }}>
                      <span className="mono" style={{ width: 38, fontWeight: 500 }}>{p.label}</span>
                      <span className={`serif ${el(g1 as never)}`} style={{ width: 40, fontWeight: 600 }}>{gzHanzi(p.gz)}</span>
                      <span className={`tone-${p.tone}`} style={{ fontSize: 13, width: 34 }}>●</span>
                      <span className={`tone-${p.tone} caption`} style={{ width: 32 }}>{p.tone}</span>
                      <span className="grow" />
                      <span className="mono caption muted">{p.score.toFixed(1)}</span>
                      {p.isCurrent && <span className="tag" style={{ fontSize: 10, padding: '0 5px' }}>本月</span>}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
            <div className="footnote">流月按节气划分，不是公历整月。这里用十四字（原局 + 大运 + 流年 + 流月），不含流日——月的尺度上不宜被某一天左右。分数只在本页内比较。</div>
          </>
        )}
      </div>
    </div>
  );
}
