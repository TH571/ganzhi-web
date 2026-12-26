// 合参面板、五行平衡、格局、神煞、五行流与走势。对应 PanelAnalyzer / BalanceAnalyzer / PatternAnalyzer / ShenSha / ElementFlow / ElementTrend
import {
  CONTROLLED_BY, CONTROLS, GENERATED_BY, GENERATES, WUXING, ZHI_HANZI,
  ganElement, ganYinYang, gzGan, gzZhi, zhiHidden, zhiPrimaryStem,
  pillarPalace, pillarShort, slotFromPosition,
  type BaZiChart, type GanzhiDay, type PillarPosition, type TenGod, type WuXing,
} from './types';
import type { BranchRelation, RelationHit, SlottedGanZhi, StemHit } from './relations';
import {
  analyzeCombined, branchHits, relationIsHarmonious, stemHits as computeStemHits,
} from './relations';
import { stemBranchRelation, stemFactorOf, branchFactorOf } from './chart';
import {
  natalConversions, natalHarmoniousHits, natalPenalties, tenGodOf,
} from './chart';
import {
  addDays, bjParts, civilFromOrdinal, dateBJ, dayOrdinal, ganzhiDay, startOfDay, termName, weekdayIndex,
} from './calendar';
import { buildChart, luckPillarAt, type LuckCycle } from './chart';

void gzGan; void tenGodOf; void civilFromOrdinal; void dateBJ; void weekdayIndex;

const HIDDEN_WEIGHTS = [1.0, 0.5, 0.25];

// ───────────── PanelAnalyzer ─────────────

export interface MassBreakdown { natalStem: number; natalBranch: number; cycleStem: number; cycleBranch: number }
export interface PanelResult {
  convertedBranches: number[];
  convertedStems: number[];
  transformed: Map<WuXing, number>;
  natalPart: Map<WuXing, number>;
  cyclePart: Map<WuXing, number>;
  total: Map<WuXing, number>;
  breakdown: MassBreakdown;
}

interface Contribution {
  element: WuXing; mass: number; isNatal: boolean; slot: string; isStem: boolean; char: string; branch: number | null;
}

const CYCLE_BASE: Record<string, number> = { 大运: 1.0, 流年: 0.75, 流月: 0.5, 流日: 0.25 };

function isCycleSlotName(s: string): boolean { return s === '大运' || s === '流年' || s === '流月' || s === '流日'; }

export function evaluatePanel(
  chart: BaZiChart, slots: SlottedGanZhi[],
  bHits: RelationHit[], sHits: StemHit[],
  transformationOK: (element: WuXing, relation: BranchRelation) => boolean,
  stemTransformationOK: (element: WuXing) => boolean,
): PanelResult {
  const penalty = natalPenalties(chart);
  const contributions: Contribution[] = [];

  for (const pillar of chart.pillars) {
    const judge = stemBranchRelation(pillar.gz);
    const gan = gzGan(pillar.gz);
    const zhi = gzZhi(pillar.gz);
    const natalSlot = slotFromPosition(pillar.position);
    contributions.push({
      element: ganElement(gan), mass: stemFactorOf(judge), isNatal: true, slot: natalSlot,
      isStem: true, char: ZHI_HANZI[0].length ? '甲乙丙丁戊己庚辛壬癸'[gan] : '', branch: null,
    });
    const bf = (penalty.get(zhi) ?? 1.0) * branchFactorOf(judge);
    for (const h of pillar.hidden) {
      contributions.push({
        element: ganElement(h.gan), mass: h.weight * bf, isNatal: true, slot: natalSlot,
        isStem: false, char: '甲乙丙丁戊己庚辛壬癸'[h.gan], branch: zhi,
      });
    }
  }

  let natalMassRaw = 0;
  for (const c of contributions) if (c.isNatal) natalMassRaw += c.mass;

  let cycleMassRaw = 0;
  for (const item of slots) {
    const base = CYCLE_BASE[item.slot];
    if (base === undefined) continue;
    const judge = stemBranchRelation(item.gz);
    cycleMassRaw += base * stemFactorOf(judge);
    const bf = (penalty.get(gzZhi(item.gz)) ?? 1.0) * branchFactorOf(judge);
    zhiHidden(gzZhi(item.gz)).forEach((_h, idx) => {
      cycleMassRaw += HIDDEN_WEIGHTS[Math.min(idx, 2)] * base * bf;
    });
  }
  const CYCLE_SHARE = 0.385;
  const targetCycleMass = natalMassRaw * (CYCLE_SHARE / (1 - CYCLE_SHARE));
  const cycleScale = cycleMassRaw > 0 ? targetCycleMass / cycleMassRaw : 1.0;

  for (const item of slots) {
    const base = CYCLE_BASE[item.slot];
    if (base === undefined) continue;
    const w = base * cycleScale;
    const judge = stemBranchRelation(item.gz);
    const gan = gzGan(item.gz);
    contributions.push({
      element: ganElement(gan), mass: w * stemFactorOf(judge), isNatal: false, slot: item.slot,
      isStem: true, char: '甲乙丙丁戊己庚辛壬癸'[gan], branch: null,
    });
    const bf = (penalty.get(gzZhi(item.gz)) ?? 1.0) * branchFactorOf(judge);
    zhiHidden(gzZhi(item.gz)).forEach((h, i) => {
      contributions.push({
        element: ganElement(h), mass: HIDDEN_WEIGHTS[Math.min(i, 2)] * w * bf, isNatal: false, slot: item.slot,
        isStem: false, char: '甲乙丙丁戊己庚辛壬癸'[h], branch: gzZhi(item.gz),
      });
    });
  }

  const convertedBranches = new Set<number>();
  const convertedStems = new Set<number>();
  const transformed = new Map<WuXing, number>();
  const reassigned = new Map<number, WuXing>();
  const consumed = new Set<string>();

  const sortedHits = [...bHits].sort((a, b) => b.weight - a.weight);
  for (const hit of sortedHits) {
    if (!relationIsHarmonious(hit.relation)) continue;
    if (!hit.slots.some(isCycleSlotName)) continue;
    const target = hit.resultElement;
    if (!target || !transformationOK(target, hit.relation)) continue;
    const hitSlots = new Set<string>(hit.slots);
    const involved: [number, Contribution][] = [];
    contributions.forEach((c, idx) => {
      if (!c.isStem && c.branch !== null && hit.branches.includes(c.branch) && hitSlots.has(c.slot)) involved.push([idx, c]);
    });
    if (involved.length === 0) continue;
    if (involved.some(([, c]) => consumed.has(c.slot))) continue;
    for (const b of hit.branches) convertedBranches.add(b);
    transformed.set(target, 1.0);
    for (const [idx, c] of involved) { reassigned.set(idx, target); consumed.add(c.slot); }
  }

  for (const hit of sHits) {
    if (hit.relation !== '天干五合') continue;
    if (!hit.slots.some(isCycleSlotName)) continue;
    const target = hit.resultElement;
    if (!target || !stemTransformationOK(target)) continue;
    for (const s of hit.stems) convertedStems.add(s);
    transformed.set(target, Math.max(transformed.get(target) ?? 0, 0.6));
    const hitSlots = new Set<string>(hit.slots);
    const hitStems = hit.stems.map((s) => '甲乙丙丁戊己庚辛壬癸'[s]);
    contributions.forEach((c, idx) => {
      if (!c.isStem) return;
      if (!hitStems.includes(c.char) || !hitSlots.has(c.slot)) return;
      reassigned.set(idx, target);
    });
  }

  const natalPart = new Map<WuXing, number>();
  const cyclePart = new Map<WuXing, number>();
  let ns = 0, nb = 0, cs = 0, cb = 0;
  contributions.forEach((c, idx) => {
    const element = reassigned.get(idx) ?? c.element;
    if (c.isNatal) natalPart.set(element, (natalPart.get(element) ?? 0) + c.mass);
    else cyclePart.set(element, (cyclePart.get(element) ?? 0) + c.mass);
    if (c.isNatal) { if (c.isStem) ns += c.mass; else nb += c.mass; }
    else { if (c.isStem) cs += c.mass; else cb += c.mass; }
  });
  const total = new Map<WuXing, number>(natalPart);
  for (const [e, v] of cyclePart) total.set(e, (total.get(e) ?? 0) + v);

  return {
    convertedBranches: [...convertedBranches].sort((a, b) => a - b),
    convertedStems: [...convertedStems].sort((a, b) => a - b),
    transformed, natalPart, cyclePart, total,
    breakdown: { natalStem: ns, natalBranch: nb, cycleStem: cs, cycleBranch: cb },
  };
}

// ───────────── BalanceAnalyzer ─────────────

export interface BalanceAnalysis {
  gaps: Map<WuXing, number>;
  natal: Map<WuXing, number>;
  added: Map<WuXing, number>;
  score: number;
  convertedBranches: number[];
  convertedStems: number[];
  transformed: Map<WuXing, number>;
  note: string | null;
  breakdown: MassBreakdown;
  shares: Map<WuXing, number>;
  tiaoHouBonus: Map<WuXing, number>;
}

export type StrengthLevel = 'weak' | 'balanced' | 'strong';
export function strengthLevel(supportRatio: number): StrengthLevel {
  if (supportRatio < 0.45) return 'weak';
  if (supportRatio > 0.55) return 'strong';
  return 'balanced';
}
export function strengthLabel(level: StrengthLevel): string {
  return level === 'weak' ? '偏弱' : level === 'strong' ? '偏强' : '中和';
}

function natalMap(chart: BaZiChart): Map<WuXing, number> {
  return new Map(chart.elementScores);
}
function sumValues(m: Map<WuXing, number>): number {
  let s = 0; for (const v of m.values()) s += v; return s;
}

function isElementAlreadyAmple(element: WuXing, chart: BaZiChart): boolean {
  const natal = natalMap(chart);
  const total = sumValues(natal);
  if (total > 0 && (natal.get(element) ?? 0) / total >= 0.20) return true;
  if (natalConversions(chart).transformed.has(element)) return true;
  return false;
}

export function tiaoHou(chart: BaZiChart): { element: WuXing; weight: number } | null {
  const z = gzZhi(chart.monthGZ);
  let candidate: { element: WuXing; weight: number } | null = null;
  if (z === 11 || z === 0 || z === 1) candidate = { element: '火', weight: 1.0 };
  else if (z === 5 || z === 6 || z === 7) candidate = { element: '水', weight: 1.0 };
  else if (z === 2) candidate = { element: '火', weight: 0.5 };
  else if (z === 10) candidate = { element: '水', weight: 0.5 };
  if (!candidate) return null;
  if (isElementAlreadyAmple(candidate.element, chart)) return null;
  return candidate;
}

function idealWeightTable(me: WuXing, level: StrengthLevel): Map<WuXing, number> {
  const w = new Map<WuXing, number>();
  for (const e of WUXING) w.set(e, 1.0);
  if (level === 'weak') {
    w.set(me, 1.50);
    w.set(GENERATED_BY[me], 1.40);
  } else if (level === 'strong') {
    w.set(me, 0.70);
    w.set(GENERATED_BY[me], 0.75);
    w.set(GENERATES[me], 1.35);
    w.set(CONTROLS[me], 1.30);
    w.set(CONTROLLED_BY[me], 1.25);
  }
  return w;
}

export function supplementable(level: StrengthLevel, me: WuXing): Set<WuXing> {
  if (level === 'weak') return new Set([me, GENERATED_BY[me]]);
  if (level === 'strong') return new Set([GENERATES[me], CONTROLS[me], CONTROLLED_BY[me]]);
  return new Set(WUXING);
}

export function supportRatioOf(chart: BaZiChart): number {
  const natal = natalMap(chart);
  const total = sumValues(natal);
  if (total <= 0) return 0.5;
  const me = ganElement(chart.dayMaster);
  return ((natal.get(me) ?? 0) + (natal.get(GENERATED_BY[me]) ?? 0)) / total;
}

export function elementGaps(chart: BaZiChart): Map<WuXing, number> {
  const natal = natalMap(chart);
  const total = sumValues(natal);
  const gaps = new Map<WuXing, number>();
  if (total <= 0) return gaps;
  const me = ganElement(chart.dayMaster);
  const weights = idealWeightTable(me, strengthLevel(supportRatioOf(chart)));
  let weightSum = 0; for (const v of weights.values()) weightSum += v;
  for (const e of WUXING) gaps.set(e, (weights.get(e) ?? 1.0) / weightSum * total - (natal.get(e) ?? 0));
  const th = tiaoHou(chart);
  if (th) gaps.set(th.element, (gaps.get(th.element) ?? 0) + total * 0.18 * th.weight);
  return gaps;
}

export function panelSlots16(chart: BaZiChart, luck: number | null, day: GanzhiDay): SlottedGanZhi[] {
  const slots: SlottedGanZhi[] = chart.pillars.map((p) => ({ gz: p.gz, slot: slotFromPosition(p.position) }));
  if (luck !== null) slots.push({ gz: luck, slot: '大运' });
  slots.push({ gz: day.year, slot: '流年' });
  slots.push({ gz: day.month, slot: '流月' });
  slots.push({ gz: day.day, slot: '流日' });
  return slots;
}
export function panelSlots10(chart: BaZiChart, luck: number): SlottedGanZhi[] {
  const slots: SlottedGanZhi[] = chart.pillars.map((p) => ({ gz: p.gz, slot: slotFromPosition(p.position) }));
  slots.push({ gz: luck, slot: '大运' });
  return slots;
}
export function panelSlots12(chart: BaZiChart, luck: number, year: number): SlottedGanZhi[] {
  const slots = panelSlots10(chart, luck);
  slots.push({ gz: year, slot: '流年' });
  return slots;
}
export function panelSlots14(chart: BaZiChart, luck: number, year: number, month: number): SlottedGanZhi[] {
  const slots = panelSlots12(chart, luck, year);
  slots.push({ gz: month, slot: '流月' });
  return slots;
}

export function panelRoot(element: WuXing, chart: BaZiChart, slots: SlottedGanZhi[]): number {
  let total = 0;
  for (const pillar of chart.pillars) {
    if (ganElement(gzGan(pillar.gz)) === element) total += 0.8;
    const isMonth = pillar.position === '月柱';
    zhiHidden(gzZhi(pillar.gz)).forEach((gan, index) => {
      if (ganElement(gan) === element) {
        let w = HIDDEN_WEIGHTS[Math.min(index, 2)];
        if (isMonth) w *= 1.5;
        total += w;
      }
    });
  }
  for (const item of slots) {
    if (!isCycleSlotName(item.slot)) continue;
    if (ganElement(gzGan(item.gz)) === element) total += 0.8;
    zhiHidden(gzZhi(item.gz)).forEach((gan, index) => {
      if (ganElement(gan) === element) total += HIDDEN_WEIGHTS[Math.min(index, 2)];
    });
  }
  return total;
}

export function panelIsRevealed(element: WuXing, chart: BaZiChart, slots: SlottedGanZhi[]): boolean {
  const stems = chart.pillars.map((p) => gzGan(p.gz));
  const branches = chart.pillars.map((p) => gzZhi(p.gz));
  for (const item of slots) {
    if (!isCycleSlotName(item.slot)) continue;
    stems.push(gzGan(item.gz));
    branches.push(gzZhi(item.gz));
  }
  if (stems.some((s) => ganElement(s) === element)) return true;
  if (branches.some((z) => ganElement(zhiPrimaryStem(z)) === element)) return true;
  return ganElement(zhiPrimaryStem(gzZhi(chart.monthGZ))) === element;
}

function deviation(actual: Map<WuXing, number>, ideal: Map<WuXing, number>): number {
  const mass = sumValues(actual);
  if (mass <= 0) return 2.0;
  let sum = 0;
  for (const e of WUXING) sum += Math.abs((ideal.get(e) ?? 0) - (actual.get(e) ?? 0) / mass);
  return sum;
}

export function targetShares(chart: BaZiChart): Map<WuXing, number> {
  const natal = natalMap(chart);
  const total = sumValues(natal);
  const out = new Map<WuXing, number>();
  if (total <= 0) return out;
  const me = ganElement(chart.dayMaster);
  const weights = idealWeightTable(me, strengthLevel(supportRatioOf(chart)));
  let weightSum = 0; for (const v of weights.values()) weightSum += v;
  for (const e of WUXING) out.set(e, (weights.get(e) ?? 1.0) / weightSum);
  return out;
}

export function idealShares(chart: BaZiChart): Map<WuXing, number> {
  const weights = targetShares(chart);
  const th = tiaoHou(chart);
  if (th) weights.set(th.element, (weights.get(th.element) ?? 0) + 0.18 * th.weight);
  let sum = 0; for (const v of weights.values()) sum += v;
  if (sum <= 0) return weights;
  for (const k of weights.keys()) weights.set(k, (weights.get(k) ?? 0) / sum);
  return weights;
}

export function balanceStrength(chart: BaZiChart): { label: string; ratio: number } {
  const ratio = supportRatioOf(chart);
  return { label: strengthLabel(strengthLevel(ratio)), ratio };
}

function makeNote(
  dayGZ: number, gaps: Map<WuXing, number>, convertedBranches: number[], convertedStems: number[],
  transformed: Map<WuXing, number>, score: number,
): string | null {
  if (gaps.size === 0) return null;
  const own = new Map<WuXing, number>();
  if (!convertedStems.includes(gzGan(dayGZ))) {
    own.set(ganElement(gzGan(dayGZ)), (own.get(ganElement(gzGan(dayGZ))) ?? 0) + 1.0);
  }
  if (!convertedBranches.includes(gzZhi(dayGZ))) {
    zhiHidden(gzZhi(dayGZ)).forEach((gan, index) => {
      own.set(ganElement(gan), (own.get(ganElement(gan)) ?? 0) + HIDDEN_WEIGHTS[Math.min(index, 2)]);
    });
  }
  const combined = new Map(own);
  for (const [el, w] of transformed) combined.set(el, (combined.get(el) ?? 0) + w);
  if (combined.size === 0) return null;
  const contributions: [WuXing, number][] = [];
  for (const e of WUXING) {
    const v = (combined.get(e) ?? 0) * (gaps.get(e) ?? 0);
    if (Math.abs(v) > 0.01) contributions.push([e, v]);
  }
  if (contributions.length === 0) return null;
  let dominant = contributions[0];
  for (const c of contributions) if (Math.abs(c[1]) > Math.abs(dominant[1])) dominant = c;
  let chosen = dominant;
  if (score >= 0) {
    let best: [WuXing, number] | null = null;
    for (const c of contributions) if (c[1] > 0 && (!best || c[1] > best[1])) best = c;
    if (best) chosen = best;
  } else {
    let worst: [WuXing, number] | null = null;
    for (const c of contributions) if (c[1] < 0 && (!worst || c[1] < worst[1])) worst = c;
    if (worst) chosen = worst;
  }
  let label: string;
  let primary: WuXing;
  if (chosen[1] > 0) {
    const fromTransformation = (own.get(chosen[0]) ?? 0) < 0.05 && transformed.has(chosen[0]);
    label = (fromTransformation ? '化' : '补') + chosen[0];
    primary = chosen[0];
  } else {
    label = chosen[0] + '过旺';
    primary = chosen[0];
  }
  const extra = [...transformed.entries()]
    .filter(([k, v]) => k !== primary && v >= 0.6)
    .sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
  if (extra.length > 0) label += '·化' + extra.join('、');
  return label;
}

function analyzePanel(
  chart: BaZiChart, slots: SlottedGanZhi[], bHits: RelationHit[], sHits: StemHit[], year: number,
): BalanceAnalysis {
  const ideal = idealShares(chart);
  const shares = targetShares(chart);
  const panel = evaluatePanel(chart, slots, bHits, sHits,
    (element, relation) => {
      const root = panelRoot(element, chart, slots);
      const threeWay = relation === '三会' || relation === '三合';
      if (!(root >= (threeWay ? 0.6 : 1.2))) return false;
      return panelIsRevealed(element, chart, slots);
    },
    (element) => panelRoot(element, chart, slots) >= 1.2,
  );
  const total = panel.total;
  const baseline = natalMap(chart);
  const devBase = deviation(baseline, ideal);
  const devNow = deviation(total, ideal);
  const balanceScore = (devBase - devNow) * 60.0;
  const gaps = new Map<WuXing, number>();
  const totalMass = sumValues(total);
  if (totalMass > 0) for (const e of WUXING) gaps.set(e, (ideal.get(e) ?? 0) * totalMass - (total.get(e) ?? 0));
  const note = makeNote(year, gaps, panel.convertedBranches, panel.convertedStems, panel.transformed, balanceScore);
  return {
    gaps, natal: panel.natalPart, added: panel.cyclePart, score: balanceScore,
    convertedBranches: panel.convertedBranches, convertedStems: panel.convertedStems,
    transformed: panel.transformed, note, breakdown: panel.breakdown, shares,
    tiaoHouBonus: new Map(),
  };
}

export function analyzeTen(chart: BaZiChart, luck: number, bHits: RelationHit[], sHits: StemHit[]): BalanceAnalysis {
  return analyzePanel(chart, panelSlots10(chart, luck), bHits, sHits, luck);
}
export function analyzeTwelve(chart: BaZiChart, luck: number, year: number, bHits: RelationHit[], sHits: StemHit[]): BalanceAnalysis {
  return analyzePanel(chart, panelSlots12(chart, luck, year), bHits, sHits, year);
}
export function analyzeFourteen(chart: BaZiChart, luck: number, year: number, month: number, bHits: RelationHit[], sHits: StemHit[]): BalanceAnalysis {
  return analyzePanel(chart, panelSlots14(chart, luck, year, month), bHits, sHits, year);
}
export function analyzeBalance(chart: BaZiChart, luck: number | null, day: GanzhiDay, bHits: RelationHit[], sHits: StemHit[]): BalanceAnalysis {
  return analyzePanel(chart, panelSlots16(chart, luck, day), bHits, sHits, day.year);
}

// ─── ElementSupply ───

export interface ElementSupply {
  element: WuXing; gap: number; natal: number; today: number; total: number;
  label: string; isExcess: boolean;
}
function supplyStrength(label: string): 'excess' | 'balanced' | 'deficient' {
  if (label === '过旺' || label === '偏多') return 'excess';
  if (label === '极缺' || label === '偏少') return 'deficient';
  return 'balanced';
}
function supplyImplication(label: string): string {
  if (label === '过旺' || label === '偏多') return '该行本来就不缺，添上来是加重而非补益。';
  if (label === '极缺') return '该行正是所缺，虽力弱，却是当下最需要的那口气。';
  if (label === '偏少') return '该行偏少，来得正是时候，有力可用。';
  return '该行不偏不缺，力量平和，不显轻重。';
}
export function supplyOf(balance: BalanceAnalysis, element: WuXing): ElementSupply | null {
  const natalValue = balance.natal.get(element) ?? 0;
  const todayValue = balance.added.get(element) ?? 0;
  const natalTotal = sumValues(balance.natal);
  const addedTotal = sumValues(balance.added);
  const total16 = natalTotal + addedTotal;
  const share = balance.shares.get(element);
  if (total16 <= 0 || share === undefined) return null;
  const target16 = share * total16 + (balance.tiaoHouBonus.get(element) ?? 0);
  const actual16 = natalValue + todayValue;
  const gap16 = target16 - actual16;
  let label: string;
  if (gap16 > 2.0) label = '极缺';
  else if (gap16 > 0.3) label = '偏少';
  else if (gap16 > -0.3) label = '适中';
  else if (gap16 > -2.0) label = '偏多';
  else label = '过旺';
  return { element, gap: gap16, natal: natalValue, today: todayValue, total: actual16, label, isExcess: gap16 < -0.3 };
}
export { supplyStrength, supplyImplication };

// ───────────── PatternAnalyzer ─────────────

export interface ChartPattern {
  name: string; basis: string; status: '成格' | '破格' | '待定'; god: TenGod;
  favorable: TenGod[]; unfavorable: TenGod[];
}

const PATTERN_NAMES: Record<TenGod, string> = {
  正官: '正官格', 七杀: '七杀格', 正财: '正财格', 偏财: '偏财格', 食神: '食神格',
  伤官: '伤官格', 正印: '正印格', 偏印: '偏印格', 比肩: '建禄格', 劫财: '月刃格',
};
const FAVOR_TABLE: Record<TenGod, [TenGod[], TenGod[]]> = {
  正印: [['正财', '偏财', '正官', '七杀'], ['正印', '偏印', '比肩', '劫财']],
  偏印: [['正财', '偏财', '正官', '七杀'], ['正印', '偏印', '比肩', '劫财']],
  七杀: [['食神', '正印', '偏印'], ['正财', '偏财', '正官']],
  正官: [['正财', '偏财', '正印', '偏印'], ['伤官', '七杀']],
  食神: [['正财', '偏财', '食神', '伤官'], ['偏印']],
  伤官: [['正财', '偏财', '正印', '偏印'], ['正官']],
  正财: [['正官', '七杀', '食神', '伤官'], ['比肩', '劫财', '正印', '偏印']],
  偏财: [['正官', '七杀', '食神', '伤官'], ['比肩', '劫财', '正印', '偏印']],
  比肩: [['正官', '七杀', '正财', '偏财'], ['比肩', '劫财', '正印', '偏印']],
  劫财: [['正官', '七杀', '正财', '偏财'], ['比肩', '劫财', '正印', '偏印']],
};

function isLikelyFollowPattern(chart: BaZiChart): boolean {
  const me = ganElement(chart.dayMaster);
  const natal = natalMap(chart);
  const total = sumValues(natal);
  if (total <= 0) return false;
  const hasStemRoot = chart.pillars.some((p) => ganElement(gzGan(p.gz)) === me);
  const hasBranchRoot = chart.pillars.some((p) => p.hidden.some((h) => ganElement(h.gan) === me));
  if (hasStemRoot || hasBranchRoot) return false;
  const support = (natal.get(me) ?? 0) + (natal.get(GENERATED_BY[me]) ?? 0);
  return support / total < 0.20;
}

export function analyzePattern(chart: BaZiChart): ChartPattern | null {
  const monthZhi = gzZhi(chart.monthGZ);
  const benQi = zhiPrimaryStem(monthZhi);
  const god = tenGodOf(benQi, chart.dayMaster);
  const [fav, unfav] = FAVOR_TABLE[god];
  const basisParts = [`月令${ZHI_HANZI[monthZhi]}本气${'甲乙丙丁戊己庚辛壬癸'[benQi]}（${god}）`];
  const stems = chart.pillars.map((p) => gzGan(p.gz));
  if (stems.includes(benQi)) basisParts.push('本气透干');
  else {
    const aux: string[] = [];
    for (const h of zhiHidden(monthZhi).slice(1)) {
      if (stems.includes(h)) aux.push(`${'甲乙丙丁戊己庚辛壬癸'[h]}（${tenGodOf(h, chart.dayMaster)}）透干`);
    }
    basisParts.push(aux.length === 0 ? '本气未透' : aux.join('、'));
  }
  let status: '成格' | '破格' | '待定' = '成格';
  if (isLikelyFollowPattern(chart)) status = '待定';
  else {
    let clashStrength = 0;
    for (const other of chart.pillars) {
      if (other.position === '月柱') continue;
      const slots: SlottedGanZhi[] = [
        { gz: chart.monthGZ, slot: '月' },
        { gz: other.gz, slot: slotFromPosition(other.position) },
      ];
      for (const h of branchHits(slots)) if (h.relation === '六冲') clashStrength += h.weight;
    }
    if (clashStrength >= 144) status = '待定';
  }
  return { name: PATTERN_NAMES[god], basis: basisParts.join('，'), status, god, favorable: fav, unfavorable: unfav };
}

// ───────────── ShenSha ─────────────

export type ShenShaTendency = '吉' | '偏吉' | '中性' | '双面' | '偏忌';
export interface ShenShaItem {
  id: string; name: string; tendency: ShenShaTendency; position: PillarPosition; palace: string; note: string;
}

type ShenShaKind = '天乙贵人' | '驿马' | '桃花' | '将星' | '羊刃' | '文昌';

const SHENSHA_META: Record<ShenShaKind, { tendency: ShenShaTendency; gloss: string; intact: string; clash: string }> = {
  天乙贵人: { tendency: '吉', gloss: '天乙为贵人之首，主逢凶化吉、遇难有人扶', intact: '贵人可倚', clash: '贵人有阻 —— 助力打折，但不至于没有' },
  驿马: { tendency: '双面', gloss: '驿马主奔波迁动、外地发展、行业浮动', intact: '动而得力', clash: '动上加动，主该年有明确的迁居或转岗' },
  桃花: { tendency: '双面', gloss: '桃花主异性缘、人缘、才艺外显', intact: '人缘顺畅', clash: '缘起缘灭快，来得急去得也急' },
  将星: { tendency: '偏吉', gloss: '将星主领导统御、能任事掌权', intact: '权位稳当', clash: '权位有变，可能升也可能降' },
  羊刃: { tendency: '偏忌', gloss: '羊刃主刚烈、竞争、行事果决而失于急', intact: '刚气可用', clash: '争竞，易起冲突' },
  文昌: { tendency: '吉', gloss: '文昌主学业、文书、考试与表达', intact: '文思清畅', clash: '文思受扰，考试文书之事易有反复' },
};

function shenShaPalaceReading(kind: ShenShaKind, p: PillarPosition): string {
  const idx = p === '年柱' ? 0 : p === '月柱' ? 1 : p === '日柱' ? 2 : 3;
  const readings: Record<ShenShaKind, string[]> = {
    驿马: ['落年支为祖上根基与少年际遇带流动性', '落月支则青年至中年事业路径多变，宜异地求发展', '落日支主自身好动，或配偶来自异地', '落时支主晚岁不安于一地，或子女在外'],
    天乙贵人: ['落年支为长辈中有可倚之人', '落月支为事业上多得提携', '落日支为自身逢难有救，或配偶即贵人', '落时支为晚岁得人扶助、子女助力'],
    桃花: ['落年支早年即人缘好，长辈缘佳', '落月支主社交圈广，事业中易因人情得助', '落日支主自身吸引力强，感情事多', '落时支晚岁仍有情缘，或子女出众'],
    将星: ['落年支少年即有主见，易为同辈之首', '落月支事业上易掌实权', '落日支性格自主，不受人管', '落时支主晚年仍有号召力，或子女有成'],
    羊刃: ['落年支少年性烈，家中管教较严', '落月支事业上争竞心强，得失皆快', '落日支性格刚硬，婚姻中需让一步', '落时支主晚岁仍不服老，或子女个性强'],
    文昌: ['落年支主自幼读书顺', '落月支主以文书、专业立身', '落日支主自身好学，以知识为长', '落时支主晚岁仍著述或教学'],
  };
  return readings[kind][idx];
}

function sanHeGroupOf(z: number): number {
  if (z === 8 || z === 0 || z === 4) return 0;
  if (z === 11 || z === 3 || z === 7) return 1;
  if (z === 2 || z === 6 || z === 10) return 2;
  return 3;
}

function shenShaMatches(kind: ShenShaKind, gan: number, zhi: number, dayBranch: number): boolean {
  switch (kind) {
    case '天乙贵人':
      if (gan === 0 || gan === 4 || gan === 6) return zhi === 1 || zhi === 7;
      if (gan === 1 || gan === 5) return zhi === 0 || zhi === 8;
      if (gan === 2 || gan === 3) return zhi === 11 || zhi === 9;
      if (gan === 8 || gan === 9) return zhi === 3 || zhi === 5;
      return zhi === 2 || zhi === 6; // 辛
    case '驿马': {
      const g = sanHeGroupOf(dayBranch);
      return zhi === (g === 0 ? 2 : g === 1 ? 5 : g === 2 ? 8 : 11);
    }
    case '桃花': {
      const g = sanHeGroupOf(dayBranch);
      return zhi === (g === 0 ? 9 : g === 1 ? 0 : g === 2 ? 3 : 6);
    }
    case '将星': {
      const g = sanHeGroupOf(dayBranch);
      return zhi === (g === 0 ? 0 : g === 1 ? 3 : g === 2 ? 6 : 9);
    }
    case '羊刃':
      if (gan === 0) return zhi === 3;
      if (gan === 1) return zhi === 2;
      if (gan === 2 || gan === 4) return zhi === 6;
      if (gan === 3 || gan === 5) return zhi === 5;
      if (gan === 6) return zhi === 9;
      if (gan === 7) return zhi === 8;
      if (gan === 8) return zhi === 0;
      return zhi === 11;
    case '文昌':
      if (gan === 0) return zhi === 5;
      if (gan === 1) return zhi === 6;
      if (gan === 2 || gan === 4) return zhi === 8;
      if (gan === 3 || gan === 5) return zhi === 9;
      if (gan === 6) return zhi === 11;
      if (gan === 7) return zhi === 0;
      if (gan === 8) return zhi === 2;
      return zhi === 3;
  }
}

function pillarIsClashed(position: PillarPosition, gz: number, chart: BaZiChart): boolean {
  for (const other of chart.pillars) {
    if (other.position === position) continue;
    const slots: SlottedGanZhi[] = [
      { gz, slot: slotFromPosition(position) },
      { gz: other.gz, slot: slotFromPosition(other.position) },
    ];
    if (branchHits(slots).some((h) => h.relation === '六冲')) return true;
  }
  return false;
}

export function shenShaItems(chart: BaZiChart): ShenShaItem[] {
  const out: ShenShaItem[] = [];
  const dayGan = chart.dayMaster;
  const dayZhi = gzZhi(chart.dayGZ);
  const kinds: ShenShaKind[] = ['天乙贵人', '驿马', '桃花', '将星', '羊刃', '文昌'];
  for (const pillar of chart.pillars) {
    const zhi = gzZhi(pillar.gz);
    for (const kind of kinds) {
      if (!shenShaMatches(kind, dayGan, zhi, dayZhi)) continue;
      const meta = SHENSHA_META[kind];
      const clash = pillarIsClashed(pillar.position, pillar.gz, chart);
      const note = meta.gloss + '。' + shenShaPalaceReading(kind, pillar.position) + '。'
        + (clash ? '此位逢冲：' + meta.clash : '此位未被冲，' + meta.intact);
      out.push({
        id: kind + pillar.position, name: kind, tendency: meta.tendency,
        position: pillar.position, palace: pillarPalace(pillar.position), note,
      });
    }
  }
  return out;
}

// ───────────── ElementFlow / ElementTrend ─────────────

export interface ElementFlowLayer { name: string; gz: number; weight: number }
export interface ElementFlowItem { element: WuXing; natal: number; current: number; delta: number }
export interface ElementFlow { items: ElementFlowItem[]; layers: ElementFlowLayer[]; maxScore: number }

export function computeElementFlow(chart: BaZiChart, layers: ElementFlowLayer[], balance: BalanceAnalysis | null): ElementFlow {
  const natal = new Map<WuXing, number>(chart.elementScores);
  let current: Map<WuXing, number>;
  if (balance) {
    current = new Map(balance.natal);
    for (const [e, v] of balance.added) current.set(e, (current.get(e) ?? 0) + v);
  } else {
    current = new Map(natal);
    for (const layer of layers) {
      const gz = layer.gz;
      current.set(ganElement(gzGan(gz)), (current.get(ganElement(gzGan(gz))) ?? 0) + layer.weight);
      zhiHidden(gzZhi(gz)).forEach((gan, i) => {
        current.set(ganElement(gan), (current.get(ganElement(gan)) ?? 0) + HIDDEN_WEIGHTS[Math.min(i, 2)] * layer.weight);
      });
    }
  }
  const items: ElementFlowItem[] = WUXING.map((e) => {
    const n = natal.get(e) ?? 0, c = current.get(e) ?? 0;
    return { element: e, natal: n, current: c, delta: c - n };
  });
  const maxScore = Math.max(1, ...items.map((i) => i.current));
  return { items, layers, maxScore };
}

export interface ElementTrendPoint { date: number; dayOffset: number; scores: Map<WuXing, number>; deviation: number }

export function elementTrend(
  chart: BaZiChart, luck: LuckCycle | null, center: number, daysBefore: number, daysAfter: number,
): ElementTrendPoint[] {
  const base = startOfDay(center);
  const points: ElementTrendPoint[] = [];
  const ideal = idealShares(chart);
  for (let offset = -daysBefore; offset <= daysAfter; offset++) {
    const date = addDays(base, offset);
    const day = ganzhiDay(date);
    if (!day) continue;
    const luckPillar = luck ? luckPillarAt(luck, date) : null;
    const layers: ElementFlowLayer[] = [];
    if (luckPillar) layers.push({ name: '大运', gz: luckPillar.gz, weight: 0.8 });
    layers.push({ name: '流年', gz: day.year, weight: 0.5 });
    layers.push({ name: '流月', gz: day.month, weight: 0.3 });
    layers.push({ name: '流日', gz: day.day, weight: 0.15 });
    const slots = panelSlots16(chart, luckPillar ? luckPillar.gz : null, day);
    const bH = branchHits(slots);
    const sH = computeStemHits(slots);
    const bal = analyzeBalance(chart, luckPillar ? luckPillar.gz : null, day, bH, sH);
    const flow = computeElementFlow(chart, layers, bal);
    const natalTotal = Math.max(0.001, flow.items.reduce((s, it) => s + it.natal, 0));
    const currentTotal = Math.max(0.001, flow.items.reduce((s, it) => s + it.current, 0));
    const scale = natalTotal / currentTotal;
    const scores = new Map<WuXing, number>();
    for (const it of flow.items) scores.set(it.element, it.current * scale);
    points.push({ date, dayOffset: offset, scores, deviation: deviation(scores, ideal) });
  }
  return points;
}

export { analyzeCombined, termName, slotFromPosition, pillarShort, ganYinYang, sumValues, isCycleSlotName };
