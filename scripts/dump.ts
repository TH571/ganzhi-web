// 与 /tmp/gzdump/main.swift 对应的 TS 对拍输出
import { buildChart, luckCycleFor, fleetingYearFor, tenGodOf } from '../src/core/chart';
import { analyzePattern, shenShaItems } from '../src/core/analysis';
import { buildDayReport, calibrateAll, analyzeYearActivation, computeTone, TONE_CURRENT, luckPhases } from '../src/core/score';
import { dateBJ, ganzhiDay } from '../src/core/calendar';
import { gzHanzi } from '../src/core/types';
import type { BirthInput, WuXing } from '../src/core/types';

const f = (v: number, n = 4): string => v.toFixed(n);
const day = (y: number, m: number, d: number, h = 12): number => dateBJ(y, m, d, h);

const births: [string, BirthInput][] = [
  ['A', { year: 1977, month: 5, day: 22, hour: 8, minute: 5, gender: '男', longitude: 120.16, usesTrueSolarTime: true, adjustsForDaylightSaving: true, ziHourStartsNewDay: true }],
  ['B', { year: 1952, month: 9, day: 3, hour: 14, minute: 20, gender: '女', longitude: 120.16, usesTrueSolarTime: true, adjustsForDaylightSaving: true, ziHourStartsNewDay: true }],
  ['C', { year: 1990, month: 6, day: 15, hour: 14, minute: 30, gender: '男', longitude: 116.41, usesTrueSolarTime: true, adjustsForDaylightSaving: true, ziHourStartsNewDay: true }],
  ['D', { year: 1988, month: 4, day: 17, hour: 0, minute: 30, gender: '女', longitude: null, usesTrueSolarTime: false, adjustsForDaylightSaving: false, ziHourStartsNewDay: false }],
  ['E', { year: 1977, month: 5, day: 22, hour: 8, minute: 5, gender: '男', longitude: null, usesTrueSolarTime: false, adjustsForDaylightSaving: true, ziHourStartsNewDay: true }],
];
const WX: WuXing[] = ['木', '火', '土', '金', '水'];

for (const [tag, input] of births) {
  const chart = buildChart(input);
  if (!chart) { console.log(`${tag} NIL`); continue; }
  console.log(`${tag} eff=${Math.round(chart.effectiveDate)} off=${f(chart.trueSolarOffsetMinutes, 2)} lunar=${chart.lunar.year}-${chart.lunar.month}-${chart.lunar.day}-${chart.lunar.isLeapMonth} dm=${chart.dayMaster}`);
  console.log(`${tag} pillars=${chart.pillars.map((p) => p.gz).join(',')}`);
  console.log(`${tag} escores=${chart.elementScores.map(([e, s]) => `${e}${f(s, 3)}`).join(' ')}`);
  const luck = luckCycleFor(chart);
  if (luck) {
    console.log(`${tag} luck start=${f(luck.startAgeExact, 3)} fwd=${luck.isForward} ${luck.pillars.map((p) => `${p.startAge}/${p.startYear}/${p.gz}`).join(' ')}`);
    const phases = luckPhases(luck, chart);
    for (const p of phases) {
      console.log(`${tag} phase${p.pillar.index} score=${f(p.score, 3)} avg=${f(p.averageScore, 3)} note=${p.note ?? '-'} best=${p.best?.year ?? -1} worst=${p.worst?.year ?? -1}`);
      console.log(`${tag} phase${p.pillar.index} years=${p.years.map((y) => `${y.year}:${f(y.score, 3)}`).join(',')}`);
    }
    const sets = calibrateAll(chart, luck, 2026, Date.UTC(2026, 11, 26));
    if (sets) {
      const t = (x: { great: number; smooth: number; steady: number; tense: number }) => `${f(x.great, 3)}/${f(x.smooth, 3)}/${f(x.steady, 3)}/${f(x.tense, 3)}`;
      console.log(`${tag} cal ten=${t(sets.ten)} twelve=${t(sets.twelve)} fourteen=${t(sets.fourteen)} sixteen=${t(sets.sixteen)}`);
    } else console.log(`${tag} cal nil`);
    const act = analyzeYearActivation(2027, chart, luck);
    if (act) console.log(`${tag} act2027 tier=${act.tier} total=${act.hits.reduce((s, h) => s + h.weight, 0)} primary=${act.primaryPalace ?? '-'} reason=${act.primaryReason ?? '-'} triggers=${act.stemTriggers.length}`);
  } else console.log(`${tag} luck nil`);
  const pat = analyzePattern(chart);
  if (pat) console.log(`${tag} pattern=${pat.name}/${pat.status}/${pat.god ?? '-'}/${pat.basis}`);
  const ss = shenShaItems(chart);
  console.log(`${tag} shensha=${ss.map((s) => `${s.name}@${s.position[0]}`).join(',')}`);

  for (const d of [day(2026, 12, 26), day(2026, 11, 25), day(2025, 2, 3), day(2027, 6, 1), day(2030, 1, 15)]) {
    const rep = buildDayReport(d, chart, luck, { isToday: false, thresholds: TONE_CURRENT });
    if (!rep) { console.log(`${tag} rep nil`); continue; }
    const g = rep.ganzhi;
    console.log(`${tag} rep[${d / 1000}] day=${g.day} year=${g.year} month=${g.month} tone=${rep.tone} score=${f(rep.rankScore, 3)} jc=${rep.jianChu} note=${rep.balance?.note ?? '-'} bal=${f(rep.balance?.score ?? 0, 3)}`);
    console.log(`${tag}   headline=${rep.headline}`);
    if (rep.scoreBreakdown) {
      const b = rep.scoreBreakdown;
      console.log(`${tag}   breakdown=${f(b.balanceComponent, 3)},${f(b.relationComponent, 3)},${f(b.jianChuComponent, 3)},${f(b.hiddenComponent, 3)}`);
      console.log(`${tag}   top=${b.topRelations.map((x) => `${x.summary}|${f(x.contribution, 2)}`).join(' ; ')}`);
    }
    console.log(`${tag}   hits=${rep.branchHits.map((h) => `${h.displayText}(${h.weight})`).join(' ; ')}`);
    console.log(`${tag}   shits=${rep.stemHits.map((h) => h.displayText).join(' ; ')}`);
    console.log(`${tag}   hhits=${rep.hiddenHits.length}`);
    if (rep.balance) {
      const bal = rep.balance;
      console.log(`${tag}   gaps=${WX.map((e) => `${e}${f(bal.gaps.get(e) ?? 0, 3)}`).join(' ')}`);
      console.log(`${tag}   natal=${WX.map((e) => `${e}${f(bal.natal.get(e) ?? 0, 3)}`).join(' ')} added=${WX.map((e) => `${e}${f(bal.added.get(e) ?? 0, 3)}`).join(' ')}`);
    }
    console.log(`${tag}   layers=${rep.layers.map((l) => `${l.layer}:${gzHanzi(l.gz)}（${l.stemTenGod}·${l.stemSupply.label}）/${f(l.stemSupply.gap, 3)}`).join(' | ')}`);
  }
}
void computeTone; void fleetingYearFor; void tenGodOf; void ganzhiDay;
