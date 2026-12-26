// 核心算法自检：数值取自 iOS 版 GanzhiCore 的输出（对拍基线）
import { buildChart, luckCycleFor } from '../src/core/chart';
import { buildDayReport, luckPhases, TONE_CURRENT } from '../src/core/score';
import { dateBJ, lunarDateOf } from '../src/core/calendar';
import { gzHanzi, type BirthInput } from '../src/core/types';

let failed = 0;
function near(name: string, got: number, want: number, eps = 0.01) {
  if (Math.abs(got - want) > eps) { console.error(`✗ ${name}: got ${got}, want ${want}`); failed++; }
  else console.log(`✓ ${name} = ${got}`);
}
function eq<T>(name: string, got: T, want: T) {
  if (got !== want) { console.error(`✗ ${name}: got ${got}, want ${want}`); failed++; }
  else console.log(`✓ ${name} = ${got}`);
}

const A: BirthInput = {
  year: 1977, month: 5, day: 22, hour: 8, minute: 5, gender: '男',
  longitude: 120.16, usesTrueSolarTime: true, adjustsForDaylightSaving: true, ziHourStartsNewDay: true,
};
const chart = buildChart(A)!;
eq('四柱', chart.pillars.map((p) => gzHanzi(p.gz)).join(' '), '丁巳 乙巳 己卯 戊辰');
near('原局 土', chart.elementScores.find(([e]) => e === '土')![1], 3.548, 0.002);
near('原局 火', chart.elementScores.find(([e]) => e === '火')![1], 3.250, 0.002);
eq('农历', `${chart.lunar.year}-${chart.lunar.month}-${chart.lunar.day}`, '1977-4-5');

const luck = luckCycleFor(chart)!;
eq('顺逆', luck.isForward, false);
near('起运岁', luck.startAgeExact, 5.457, 0.002);
const phases = luckPhases(luck, chart);
near('第1运分', phases[0].score, -5.971, 0.01);
near('第5运分', phases[4].score, 28.016, 0.01);
eq('第5运注', phases[4].note, '补水');

const d1 = dateBJ(2026, 12, 26, 12);
const r1 = buildDayReport(d1, chart, luck, { isToday: true, thresholds: TONE_CURRENT })!;
eq('2026-12-26 日柱', gzHanzi(r1.ganzhi.day), '甲戌');
eq('2026-12-26 月柱', gzHanzi(r1.ganzhi.month), '庚子');
eq('2026-12-26 年柱', gzHanzi(r1.ganzhi.year), '丙午');
eq('基调', r1.tone, '平稳');
near('综合分', r1.rankScore, 15.316, 0.01);
eq('建除', r1.jianChu, 10);

const d2 = dateBJ(2025, 2, 3, 12);
const r2 = buildDayReport(d2, chart, luck, { isToday: false, thresholds: TONE_CURRENT })!;
eq('2025-02-03 基调', r2.tone, '起伏');
near('2025-02-03 分', r2.rankScore, 11.204, 0.01);

const lunar = lunarDateOf(dateBJ(2026, 12, 26, 12))!;
eq('农历 2026-12-26', `${lunar.year}-${lunar.month}-${lunar.day}`, '2026-11-18');

if (failed > 0) { console.error(`\n${failed} 项未通过`); process.exit(1); }
console.log('\n全部通过');
