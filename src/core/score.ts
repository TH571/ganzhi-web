// 评分、日报告、十神分层、走势、大运评估、流年引动、阈值标定。
// 对应 Swift 的 Report/*.swift 与 Chart/CycleTrend.swift
import {
  WUXING, ZHI_HANZI, ganElement, gzGan, gzHanzi, gzZhi, zhiHidden, zhiPrimaryStem, voidBranches, pillarPalace,
  slotDisplayName, slotFromPosition, slotIsNatal,
  type BaZiChart, type ChartSlot, type GanzhiDay, type PillarPosition, type TenGod, type WuXing,
} from './types';
import {
  addDays, bjParts, dateBJ, ganzhiDay, startOfDay, termName,
} from './calendar';
import {
  analyzeCombined, branchHits as computeBranchHits, domainName, hiddenStemHits as computeHiddenHits,
  relationInsightText, relationIsHarmonious, slotShort, stemHits as computeStemHits, stemInsightText, summarizeRelations,
  type BranchRelation, type HiddenStemHit, type RelationHit, type SlottedGanZhi, type StemHit, type StemRelation,
} from './relations';
import {
  analyzeBalance, analyzeFourteen, analyzeTen, analyzeTwelve, supplyOf, elementGaps, evaluatePanel,
  panelRoot, panelIsRevealed, panelSlots10, panelSlots14,
  type BalanceAnalysis, type ElementSupply,
} from './analysis';
import {
  fleetingYearFor, luckPillarAt, tenGodCategory, tenGodIsDraining, tenGodOf, TEN_GOD_THEME_HINT,
  type LuckCycle, type LuckPillar,
} from './chart';

const GAN_CHARS = '甲乙丙丁戊己庚辛壬癸';

// ───────────── 建除十二神 ─────────────

export const JIANCHU_NAMES = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
const JIANCHU_MEANING = [
  '万物始生，宜起头、立项', '除旧布新，宜清理、去旧', '丰盈将满，宜收成、忌过满', '平常安稳，宜按常规推进',
  '安定成事，宜定约、落定', '执持守成，宜坚守、忌轻动', '破旧冲损，宜破旧、忌开新', '危而不安，宜谨慎、宜守',
  '成就结果，宜收尾、成事', '收获收纳，宜进账、收纳', '开通顺畅，宜开启、出行', '闭藏收敛，宜静养、收尾',
];
export const jianChuName = (j: number): string => JIANCHU_NAMES[j];
export const jianChuMeaning = (j: number): string => JIANCHU_MEANING[j];
export function jianChuCalculate(monthBranch: number, dayBranch: number): number {
  return (((dayBranch - monthBranch) % 12) + 12) % 12;
}

// ───────────── 基调 ─────────────

export type DayTone = '大顺' | '顺势' | '平稳' | '起伏' | '收敛';
export const DAY_TONES: DayTone[] = ['大顺', '顺势', '平稳', '起伏', '收敛'];
export function toneLevel(t: DayTone): number {
  if (t === '大顺' || t === '顺势') return 2;
  if (t === '平稳') return 1;
  if (t === '起伏') return -1;
  return -2;
}
export function toneRank(t: DayTone): number { return DAY_TONES.indexOf(t); }

export interface ToneThresholds { great: number; smooth: number; steady: number; tense: number }
export const TONE_CURRENT: ToneThresholds = { great: 26.0, smooth: 16.3, steady: 13.0, tense: 9.5 };
export const TONE_TEN_CHAR: ToneThresholds = { great: 40.1, smooth: 11.3, steady: 0.7, tense: -6.3 };
export const TONE_YEAR12: ToneThresholds = { great: 26.0, smooth: 6.5, steady: -4.0, tense: -8.3 };
export const TONE_MONTH14: ToneThresholds = { great: 30.0, smooth: 20.3, steady: 14.6, tense: 9.8 };

export function thresholdsClose(a: ToneThresholds, b: ToneThresholds, tol = 0.05): boolean {
  return Math.abs(a.great - b.great) < tol && Math.abs(a.smooth - b.smooth) < tol
    && Math.abs(a.steady - b.steady) < tol && Math.abs(a.tense - b.tense) < tol;
}

export function calibratedThresholds(scores: number[], minimumGap = 1.5): ToneThresholds | null {
  if (scores.length < 8) return null;
  const sorted = [...scores].sort((a, b) => a - b);
  const percentile = (q: number): number => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)));
    return sorted[idx];
  };
  const values = [percentile(0.20), percentile(0.45), percentile(0.70), percentile(0.88)];
  const span = values[3] - values[0];
  const useGap = span < minimumGap * 4;
  for (let i = 1; i < values.length; i++) {
    const floor = useGap ? values[i - 1] + minimumGap : values[i - 1] + 0.01;
    if (values[i] < floor) values[i] = floor;
  }
  return { great: values[3], smooth: values[2], steady: values[1], tense: values[0] };
}

export function computeTone(rankScore: number, thresholds: ToneThresholds): DayTone {
  if (rankScore >= thresholds.great) return '大顺';
  if (rankScore >= thresholds.smooth) return '顺势';
  if (rankScore >= thresholds.steady) return '平稳';
  if (rankScore >= thresholds.tense) return '起伏';
  return '收敛';
}

export interface CalibratedSets { ten: ToneThresholds; twelve: ToneThresholds; fourteen: ToneThresholds; sixteen: ToneThresholds }
export const CALIBRATED_FALLBACK: CalibratedSets = {
  ten: TONE_TEN_CHAR, twelve: TONE_YEAR12, fourteen: TONE_MONTH14, sixteen: TONE_CURRENT,
};

// ───────────── DayRanking ─────────────

function isCycleSlot(s: ChartSlot): boolean { return !slotIsNatal(s); }

function rankingSlotWeight(s: ChartSlot): number {
  switch (s) {
    case '大运': return 1.0;
    case '流年': return 0.75;
    case '流月': return 0.5;
    case '流日': return 0.25;
    default: return 1.0;
  }
}

function layerWeightUnion(isUnion: boolean, slots: ChartSlot[]): number {
  const weights = slots.map(rankingSlotWeight);
  if (weights.length === 0) return 1.0;
  if (isUnion) return weights.reduce((a, b) => a + b, 0) / weights.length;
  return Math.min(...weights);
}
function branchLayerWeight(relation: BranchRelation, slots: ChartSlot[]): number {
  const isUnion = relation === '三会' || relation === '三合' || relation === '半合' || relation === '拱合' || relation === '六合';
  return layerWeightUnion(isUnion, slots);
}
function stemLayerWeight(relation: StemRelation, slots: ChartSlot[]): number {
  return layerWeightUnion(relation === '天干五合', slots);
}

function harmScale(gaps: Map<WuXing, number>): number {
  let deficits = 0, excesses = 0;
  for (const v of gaps.values()) { if (v > 0) deficits += v; else excesses -= v; }
  const total = deficits + excesses;
  if (total <= 0.01) return 1.0;
  return 1.0 - 0.5 * (excesses / total);
}

function branchRelationPoints(relation: BranchRelation, resultElement: WuXing | undefined, gaps: Map<WuXing, number>): number {
  switch (relation) {
    case '三会': case '三合': case '半合': case '拱合': case '六合': {
      const full = relation === '三会' || relation === '三合';
      if (!resultElement) return full ? 1.5 : 1.0;
      const normalized = Math.max(-1.0, Math.min(1.0, (gaps.get(resultElement) ?? 0) / 1.5));
      let strength: number;
      if (relation === '三会' || relation === '三合') strength = 6.0;
      else if (relation === '六合') strength = 3.5;
      else strength = 2.5;
      const eff = normalized < 0 ? normalized * 0.5 : normalized;
      return eff * strength;
    }
    case '六冲': return -6 * harmScale(gaps);
    case '相刑': case '六害': return -4 * harmScale(gaps);
    case '自刑': case '相破': return -2 * harmScale(gaps);
  }
}

function jianChuPointsOf(j: number): number {
  // 成(8) 开(10) → +2；定(4) 除(1) 满(2) 收(9) → +1；破(6) 危(7) 闭(11) → -1；建(0) 平(3) 执(5) → 0
  if (j === 8 || j === 10) return 2;
  if (j === 4 || j === 1 || j === 2 || j === 9) return 1;
  if (j === 6 || j === 7 || j === 11) return -1;
  return 0;
}

export interface ScoreBreakdown {
  balanceComponent: number;
  relationComponent: number;
  jianChuComponent: number;
  hiddenComponent: number;
  total: number;
  topRelations: RelationExplanation[];
}
export interface RelationExplanation {
  id: string; summary: string; meaning: string; contribution: number; isHelpful: boolean;
}

const SLOT_ORDER: ChartSlot[] = ['年', '月', '日', '时', '大运', '流年', '流月', '流日'];
function sourcePrefix(slots: ChartSlot[]): string {
  return [...slots].sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b)).map(slotShort).join('·');
}
function domainText(slots: ChartSlot[]): string {
  const natal = slots.filter(slotIsNatal);
  if (natal.length === 0) {
    return `（${slots.map(slotShort).join('×')} 互动，不直接指向某一宫）`;
  }
  const seen: string[] = [];
  for (const s of natal) { const name = domainName(s); if (!seen.includes(name)) seen.push(name); }
  return seen.join('、');
}
function branchExplanation(hit: RelationHit, contribution: number, dayMasterGan: number): RelationExplanation {
  const summary = `${sourcePrefix(hit.slots)} ${hit.branches.map((b) => ZHI_HANZI[b]).join('')} ${hit.relation} ${domainText(hit.slots)}`;
  return { id: summary, summary, meaning: relationInsightText(hit, dayMasterGan), contribution, isHelpful: contribution > 0 };
}
function stemExplanation(hit: StemHit, contribution: number, dayMasterGan: number): RelationExplanation {
  const summary = `${sourcePrefix(hit.slots)} ${hit.stems.map((s) => GAN_CHARS[s]).join('')} ${hit.relation} ${domainText(hit.slots)}`;
  return { id: summary, summary, meaning: stemInsightText(hit, dayMasterGan), contribution, isHelpful: contribution > 0 };
}

/** 三会/三合成局后，吸收其子集（半合、拱合）—— 需字与位置都被覆盖 */
export function absorbedHitIDs(hits: RelationHit[]): Set<string> {
  const fullGroups = hits.filter((h) => h.relation === '三合' || h.relation === '三会')
    .map((h) => ({ branches: new Set(h.branches), slots: new Set(h.slots) }));
  const absorbed = new Set<string>();
  if (fullGroups.length === 0) return absorbed;
  for (const hit of hits) {
    if (hit.relation !== '半合' && hit.relation !== '拱合') continue;
    const branches = new Set(hit.branches);
    const slots = new Set(hit.slots);
    const covered = fullGroups.some((g) =>
      [...branches].every((b) => g.branches.has(b)) && [...slots].every((s) => g.slots.has(s)));
    if (covered) absorbed.add(hit.id);
  }
  return absorbed;
}

export interface BreakdownInput {
  balance: BalanceAnalysis;
  branchHits: RelationHit[];
  stemHits: StemHit[];
  jianChu: number;
  dayMaster?: number;
  dampenedWeights?: Record<string, number>;
  absorbSubsets?: boolean;
  hiddenHits?: HiddenStemHit[];
}

export function rankingBreakdown(input: BreakdownInput): ScoreBreakdown {
  const { balance, branchHits, stemHits, jianChu, dayMaster, dampenedWeights = {}, absorbSubsets = false, hiddenHits = [] } = input;
  const gaps = balance.gaps;
  const absorbed = absorbSubsets ? absorbedHitIDs(branchHits) : new Set<string>();
  const explanations: [RelationExplanation, number][] = [];
  let relationTotal = 0;
  for (const hit of branchHits) {
    if (!hit.slots.some(isCycleSlot)) continue;
    if (absorbed.has(hit.id)) continue;
    const base = branchRelationPoints(hit.relation, hit.resultElement, gaps);
    const weight = branchLayerWeight(hit.relation, hit.slots);
    const eff = dampenedWeights[hit.id] ?? hit.weight;
    const damp = hit.weight > 0 ? eff / hit.weight : 1.0;
    const contribution = base * weight * damp;
    relationTotal += contribution;
    if (Math.abs(contribution) >= 0.5) {
      const expl = dayMaster !== undefined
        ? branchExplanation(hit, contribution, dayMaster)
        : { ...branchExplanation(hit, contribution, 0), meaning: '' };
      if (dayMaster === undefined) expl.id = expl.summary;
      explanations.push([expl, contribution]);
    }
  }
  for (const hit of stemHits) {
    if (!hit.slots.some(isCycleSlot)) continue;
    let base: number;
    if (hit.relation === '天干五合' && hit.resultElement) {
      const normalized = Math.max(-1.0, Math.min(1.0, (gaps.get(hit.resultElement) ?? 0) / 1.5));
      base = normalized * 2.5;
    } else {
      base = hit.relation === '天干五合' ? 1.5 : -2;
    }
    const contribution = base * stemLayerWeight(hit.relation, hit.slots);
    relationTotal += contribution;
    if (Math.abs(contribution) >= 0.5) {
      const expl = dayMaster !== undefined
        ? stemExplanation(hit, contribution, dayMaster)
        : { ...stemExplanation(hit, contribution, 0), meaning: '' };
      explanations.push([expl, contribution]);
    }
  }
  let hiddenTotal = 0;
  for (const hit of hiddenHits) {
    if (!hit.slots.some(isCycleSlot)) continue;
    const sign = hit.relation === '天干五合' ? 1.0 : -1.0;
    let factor = 1.0;
    if (hit.relation === '天干五合' && hit.resultElement) {
      factor = Math.max(-1.0, Math.min(1.0, (gaps.get(hit.resultElement) ?? 0) / 1.5));
    }
    hiddenTotal += sign * factor * hit.weight * 0.02;
  }
  const top = [...explanations].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([e]) => e);
  const balanceComponent = balance.score;
  const relationComponent = relationTotal * 0.6;
  const jianChuComponent = jianChuPointsOf(jianChu) * 0.8;
  return {
    balanceComponent, relationComponent, jianChuComponent, hiddenComponent: hiddenTotal,
    total: balanceComponent + relationComponent + jianChuComponent + hiddenTotal,
    topRelations: top,
  };
}

function neutralJianChu(): number { return 3; } // 平 → 0 分

function tenCharScore(luck: number, chart: BaZiChart): number {
  const slots = panelSlots10(chart, luck);
  const bH = computeBranchHits(slots);
  const sH = computeStemHits(slots);
  const hH = computeHiddenHits(slots);
  const balance = analyzeTen(chart, luck, bH, sH);
  const combined = analyzeCombined(bH);
  const dampened: Record<string, number> = {};
  for (const it of combined.items) dampened[it.hit.id] = it.effectiveWeight;
  return rankingBreakdown({
    balance, branchHits: bH, stemHits: sH, jianChu: neutralJianChu(), dayMaster: chart.dayMaster,
    dampenedWeights: dampened, absorbSubsets: true, hiddenHits: hH,
  }).total;
}
function twelveCharScore(luck: number, year: number, chart: BaZiChart): number {
  const slots: SlottedGanZhi[] = chart.pillars.map((p) => ({ gz: p.gz, slot: slotFromPosition(p.position) }));
  slots.push({ gz: luck, slot: '大运' });
  slots.push({ gz: year, slot: '流年' });
  const bH = computeBranchHits(slots);
  const sH = computeStemHits(slots);
  const hH = computeHiddenHits(slots);
  const balance = analyzeTwelve(chart, luck, year, bH, sH);
  const dampened: Record<string, number> = {};
  for (const it of analyzeCombined(bH).items) dampened[it.hit.id] = it.effectiveWeight;
  return rankingBreakdown({
    balance, branchHits: bH, stemHits: sH, jianChu: neutralJianChu(), dayMaster: chart.dayMaster,
    dampenedWeights: dampened, absorbSubsets: true, hiddenHits: hH,
  }).total;
}
export function fourteenCharScore(luck: number, year: number, month: number, chart: BaZiChart): number {
  const slots = panelSlots14(chart, luck, year, month);
  const bH = computeBranchHits(slots);
  const sH = computeStemHits(slots);
  const hH = computeHiddenHits(slots);
  const balance = analyzeFourteen(chart, luck, year, month, bH, sH);
  const dampened: Record<string, number> = {};
  for (const it of analyzeCombined(bH).items) dampened[it.hit.id] = it.effectiveWeight;
  return rankingBreakdown({
    balance, branchHits: bH, stemHits: sH, jianChu: neutralJianChu(), dayMaster: chart.dayMaster,
    dampenedWeights: dampened, absorbSubsets: true, hiddenHits: hH,
  }).total;
}

// ───────────── 运限层十神 ─────────────

export type CycleLayer = '大运' | '流年' | '流月' | '流日';
export interface HiddenTenGod { gan: number; tenGod: TenGod; supply: ElementSupply; position: string }
export interface LayerTenGod {
  layer: CycleLayer; gz: number; stemTenGod: TenGod; stemSupply: ElementSupply;
  hidden: HiddenTenGod[]; isToday: boolean;
}

export function layerFocusTitle(layer: CycleLayer, isToday: boolean): string {
  switch (layer) {
    case '大运': return '这十年注意';
    case '流年': return '今年注意';
    case '流月': return '本月注意';
    case '流日': return isToday ? '今天注意' : '当天注意';
  }
}

export function layerFocus(item: LayerTenGod): string {
  const isNeeded = item.stemSupply.gap > 0.3;
  const isExcess = item.stemSupply.gap < -0.3;
  const draining = tenGodIsDraining(item.stemTenGod);
  const d = item.isToday ? '今天' : '当天';
  switch (item.layer) {
    case '大运':
      if (isExcess) return '这十年这一路来得偏重，不必再往上加同类的事，宜转向泄与化。';
      if (isNeeded) return '这十年正是补这一路的时候，着力点放这里，长期看是底气。';
      return '这十年这一路不偏不倚，按部就班即可，不是关键变量。';
    case '流年':
      if (isExcess) return '今年这一路偏重，同类的事再多就是负担，主线宜收。';
      if (isNeeded) return '今年的主题就在这一路，值得把主要精力押在这上面。';
      return '今年这一路平顺，主线不在它身上，跟着节奏走即可。';
    case '流月':
      if (isExcess) return draining ? '这个月这一路过重，外放的事容易失控，宜收口不宜铺开。' : '这个月这一路偏重，容易懒、容易拖，宜主动找事做。';
      if (isNeeded) return draining ? '这个月正缺这一路，适合往外走、谈事、落定。' : '这个月正缺这一路，适合学习、蓄力、把根扎稳。';
      return '这个月平顺，不必刻意用力，正常推进即可。';
    case '流日':
      if (isExcess) return draining ? `${d}这一路过重，别硬推，容易招口舌或消耗。` : `${d}这一路偏重，易懒散、易被动，先动起来再说。`;
      if (isNeeded) return draining ? `${d}正需要这一路，适合把要紧的事摆上台面。` : `${d}正需要这一路，适合沉下来做需要耐心的事。`;
      return `${d}不偏不缺，按平常的节奏走就好。`;
  }
}

export function layerHiddenFocus(item: LayerTenGod): string | null {
  if (item.hidden.length === 0) return null;
  const excessive = item.hidden.find((h) => h.supply.isExcess);
  if (excessive) {
    return `地支${ZHI_HANZI[gzZhi(item.gz)]}藏${GAN_CHARS[excessive.gan]}（${excessive.tenGod}）偏重，这层里${tenGodCategory(excessive.tenGod)}的事容易过头。`;
  }
  const lacking = item.hidden.find((h) => h.supply.gap > 2.0);
  if (lacking) {
    return `地支${ZHI_HANZI[gzZhi(item.gz)]}藏${GAN_CHARS[lacking.gan]}（${lacking.tenGod}）极缺，这层里${tenGodCategory(lacking.tenGod)}的事最薄。`;
  }
  return null;
}

function positionName(index: number): string {
  return index === 0 ? '本气' : index === 1 ? '中气' : '余气';
}

function makeLayers(chart: BaZiChart, balance: BalanceAnalysis, luck: number | null, day: GanzhiDay, isToday: boolean): LayerTenGod[] {
  const out: LayerTenGod[] = [];
  const master = chart.dayMaster;
  const make = (layer: CycleLayer, gz: number): LayerTenGod | null => {
    const stemSupply = supplyOf(balance, ganElement(gzGan(gz)));
    if (!stemSupply) return null;
    const hidden: HiddenTenGod[] = [];
    zhiHidden(gzZhi(gz)).forEach((gan, index) => {
      const s = supplyOf(balance, ganElement(gan));
      if (!s) return;
      hidden.push({ gan, tenGod: tenGodOf(gan, master), supply: s, position: positionName(index) });
    });
    return { layer, gz, stemTenGod: tenGodOf(gzGan(gz), master), stemSupply, hidden, isToday };
  };
  if (luck !== null) { const x = make('大运', luck); if (x) out.push(x); }
  let x = make('流年', day.year); if (x) out.push(x);
  x = make('流月', day.month); if (x) out.push(x);
  x = make('流日', day.day); if (x) out.push(x);
  return out;
}

// ───────────── DayReport ─────────────

export interface ReportHighlight { id: string; title: string; detail: string; polarity: number }
export interface DayConversions { branches: number[]; stems: number[]; into: WuXing[] }

export interface DayReport {
  ganzhi: GanzhiDay;
  chart: BaZiChart | null;
  luckGanzhi: number | null;
  dayStemTenGod: TenGod | null;
  dayHiddenTenGods: { gan: number; tenGod: TenGod }[];
  layers: LayerTenGod[];
  hiddenHits: HiddenStemHit[];
  branchHits: RelationHit[];
  stemHits: StemHit[];
  jianChu: number;
  voidBranches: [number, number];
  tone: DayTone;
  headline: string;
  highlights: ReportHighlight[];
  balance: BalanceAnalysis | null;
  rankScore: number;
  scoreBreakdown: ScoreBreakdown | null;
  isToday: boolean;
}

function fmt1(v: number): string { return v.toFixed(1); }

function buildHeadline(tone: DayTone, hits: RelationHit[], day: GanzhiDay, isToday: boolean, balance: BalanceAnalysis | null): string {
  const todayHits = hits.filter((h) => h.slots.includes('流日') && h.slots.some(slotIsNatal));
  const strongest = todayHits[0];
  const dayWord = isToday ? '今日' : '当日';
  let prefix: string;
  switch (tone) {
    case '大顺': prefix = `${dayWord}是少有的好局`; break;
    case '顺势': prefix = `${dayWord}气场相对顺`; break;
    case '平稳': prefix = `${dayWord}大体平顺`; break;
    case '起伏': prefix = `${dayWord}起伏偏多`; break;
    case '收敛': prefix = `${dayWord}宜守不宜进`; break;
  }
  const reason = balance?.note && (balance.note.includes('过旺') || balance.note.includes('补') || balance.note.includes('化')) ? balance.note : null;
  if (!strongest) {
    if (reason) return `${prefix}，${dayWord}气偏${reason}。`;
    return `${prefix}，与你的四柱无冲无合。`;
  }
  const natalSlot = strongest.slots.find(slotIsNatal);
  const counterpart = natalSlot ? slotDisplayName(natalSlot) : '原局';
  let relationText: string;
  switch (strongest.relation) {
    case '六冲': relationText = `与你${counterpart}相冲`; break;
    case '六合': relationText = `与你${counterpart}六合`; break;
    case '三合': relationText = `与你${counterpart}成三合局`; break;
    case '三会': relationText = `与你${counterpart}成三会局`; break;
    case '半合': relationText = `与你${counterpart}半合`; break;
    case '拱合': relationText = `与你${counterpart}拱合`; break;
    case '相刑': relationText = `与你${counterpart}相刑`; break;
    case '自刑': relationText = `与你${counterpart}自刑`; break;
    case '六害': relationText = `与你${counterpart}相害`; break;
    case '相破': relationText = `与你${counterpart}相破`; break;
  }
  const dayGzText = gzHanzi(day.day);
  if (reason) return `${prefix}，流日${dayGzText}${relationText}，气${reason}。`;
  return `${prefix}，流日${dayGzText}${relationText}。`;
}

function buildHighlights(day: GanzhiDay, chart: BaZiChart, hits: RelationHit[], sHits: StemHit[], tenGod: TenGod, hidden: { gan: number; tenGod: TenGod }[], jianChu: number): ReportHighlight[] {
  const items: ReportHighlight[] = [];
  items.push({
    id: 'tengod',
    title: `流日十神 · ${tenGod}`,
    detail: `${gzHanzi(day.day)}日天干为${GAN_CHARS[gzGan(day.day)]}，对日主${GAN_CHARS[chart.dayMaster]}而言是${tenGod}，主题偏${tenGodCategory(tenGod)}。${TEN_GOD_THEME_HINT[tenGod]}`,
    polarity: tenGodIsDraining(tenGod) ? -1 : 1,
  });
  for (const hit of hits) {
    if (!(hit.slots.includes('流日') && hit.slots.some(slotIsNatal))) continue;
    items.push({ id: 'rel-' + hit.id, title: hit.relation, detail: hit.displayText, polarity: relationIsHarmonious(hit.relation) ? 1 : -1 });
  }
  for (const hit of sHits) {
    if (!(hit.slots.includes('流日') && hit.slots.some(slotIsNatal))) continue;
    items.push({ id: 'stem-' + hit.id, title: hit.relation, detail: hit.displayText, polarity: hit.relation === '天干五合' ? 1 : -1 });
  }
  items.push({ id: 'jianchu', title: `建除十二神 · ${jianChuName(jianChu)}`, detail: jianChuMeaning(jianChu), polarity: 0 });
  const scores = chart.elementScores;
  const strongest = scores[0], weakest = scores[scores.length - 1];
  if (strongest && weakest) {
    items.push({ id: 'elements', title: '原局五行', detail: `${strongest[0]}最旺（${fmt1(strongest[1])}），${weakest[0]}最弱（${fmt1(weakest[1])}）。`, polarity: 0 });
  }
  if (day.termToday !== null) {
    items.push({ id: 'term', title: `今日交节 · ${termName(day.termToday)}`, detail: '节气交替之日，月令换气，整体节奏容易切换。', polarity: 0 });
  }
  void hidden;
  return items;
}

export interface BuildReportOptions {
  ziHourStartsNewDay?: boolean;
  isToday?: boolean;
  thresholds?: ToneThresholds;
}

export function buildDayReport(
  dateMs: number, chart: BaZiChart | null, luck: LuckCycle | null,
  opts: BuildReportOptions = {},
): DayReport | null {
  const { ziHourStartsNewDay = true, isToday = true, thresholds = TONE_CURRENT } = opts;
  const day = ganzhiDay(dateMs, ziHourStartsNewDay);
  if (!day) return null;
  const jianChu = jianChuCalculate(gzZhi(day.month), gzZhi(day.day));
  const luckPillar = luck ? luckPillarAt(luck, dateMs) : null;
  if (!chart) {
    return {
      ganzhi: day, chart: null, luckGanzhi: luckPillar ? luckPillar.gz : null, dayStemTenGod: null,
      dayHiddenTenGods: [], layers: [], hiddenHits: [], branchHits: [], stemHits: [], jianChu,
      voidBranches: voidBranches(day.day), tone: '平稳', headline: '未录入生辰，仅显示历法信息。',
      highlights: [], balance: null, rankScore: 0, scoreBreakdown: null, isToday,
    };
  }
  const master = chart.dayMaster;
  const slotted: SlottedGanZhi[] = chart.pillars.map((p) => ({ gz: p.gz, slot: slotFromPosition(p.position) }));
  if (luckPillar) slotted.push({ gz: luckPillar.gz, slot: '大运' });
  slotted.push({ gz: day.year, slot: '流年' });
  slotted.push({ gz: day.month, slot: '流月' });
  slotted.push({ gz: day.day, slot: '流日' });
  const bH = computeBranchHits(slotted);
  const sH = computeStemHits(slotted);
  const hH = computeHiddenHits(slotted);
  const stemTenGod = tenGodOf(gzGan(day.day), master);
  const hiddenGods = zhiHidden(gzZhi(day.day)).map((g) => ({ gan: g, tenGod: tenGodOf(g, master) }));
  const balance = analyzeBalance(chart, luckPillar ? luckPillar.gz : null, day, bH, sH);
  const dampened: Record<string, number> = {};
  for (const it of analyzeCombined(bH).items) dampened[it.hit.id] = it.effectiveWeight;
  const breakdown = rankingBreakdown({
    balance, branchHits: bH, stemHits: sH, jianChu, dayMaster: master,
    dampenedWeights: dampened, absorbSubsets: true, hiddenHits: hH,
  });
  const rankScore = breakdown.total;
  const tone = computeTone(rankScore, thresholds);
  const headline = buildHeadline(tone, bH, day, isToday, balance);
  const highlights = buildHighlights(day, chart, bH, sH, stemTenGod, hiddenGods, jianChu);
  return {
    ganzhi: day, chart, luckGanzhi: luckPillar ? luckPillar.gz : null, dayStemTenGod: stemTenGod,
    dayHiddenTenGods: hiddenGods,
    layers: makeLayers(chart, balance, luckPillar ? luckPillar.gz : null, day, isToday),
    hiddenHits: hH, branchHits: bH, stemHits: sH, jianChu, voidBranches: voidBranches(day.day),
    tone, headline, highlights, balance, rankScore, scoreBreakdown: breakdown, isToday,
  };
}

// 日报告派生列表
export function reportNatalInternalHits(r: DayReport): RelationHit[] {
  return r.branchHits.filter((h) => h.slots.every((s) => !isCycleSlot(s)));
}
export function reportCycleInvolvedHits(r: DayReport): RelationHit[] {
  return r.branchHits.filter((h) => h.slots.some((s) => isCycleSlot(s)));
}
export function reportCycleInvolvedStemHits(r: DayReport): StemHit[] {
  return r.stemHits.filter((h) => h.slots.some((s) => isCycleSlot(s)));
}
export function reportConversions(r: DayReport): DayConversions | null {
  const b = r.balance;
  if (!b) return null;
  if (b.convertedBranches.length === 0 && b.convertedStems.length === 0) return null;
  return {
    branches: b.convertedBranches, stems: b.convertedStems,
    into: [...b.transformed.keys()].sort((a, c) => (a < c ? -1 : a > c ? 1 : 0)),
  };
}
export function reportDampenedMap(r: DayReport): Record<string, string> {
  const map: Record<string, string> = {};
  for (const it of analyzeCombined(r.branchHits).items) if (it.isDampened && it.dampenedBy) map[it.hit.id] = it.dampenedBy;
  return map;
}
export function reportSummary(r: DayReport): string {
  const a = summarizeRelations(reportCycleInvolvedHits(r), reportCycleInvolvedStemHits(r));
  return a.headline;
}

// ───────────── LuckAnalyzer ─────────────

export interface LuckYear { year: number; gz: number; age: number; score: number; stemTenGod: TenGod; branchTenGod: TenGod }
export interface LuckPhase {
  pillar: LuckPillar; years: LuckYear[]; averageScore: number; score: number;
  best: LuckYear | null; worst: LuckYear | null; note: string | null;
}

function luckActualContribution(luck: number, chart: BaZiChart) {
  const slots = panelSlots10(chart, luck);
  const bH = computeBranchHits(slots);
  const sH = computeStemHits(slots);
  const panel = evaluatePanel(chart, slots, bH, sH,
    (element, relation) => {
      const root = panelRoot(element, chart, slots);
      const threeWay = relation === '三会' || relation === '三合';
      if (!(root >= (threeWay ? 0.6 : 1.2))) return false;
      return panelIsRevealed(element, chart, slots);
    },
    (element) => panelRoot(element, chart, slots) >= 1.2,
  );
  return { cycle: panel.cyclePart, convertedBranches: panel.convertedBranches, convertedStems: panel.convertedStems, convertedPrior: panel.transformed, branchHits: bH, stemHits: sH, slots };
}

function luckPhaseNote(luck: number, gaps: Map<WuXing, number>, chart: BaZiChart): string | null {
  if (gaps.size === 0) return null;
  const actual = luckActualContribution(luck, chart);
  const own = actual.cycle;
  const contributions: [WuXing, number][] = [];
  for (const e of WUXING) {
    const v = (own.get(e) ?? 0) * (gaps.get(e) ?? 0);
    if (Math.abs(v) > 0.1) contributions.push([e, v]);
  }
  let suffix = '';
  const lz = gzZhi(luck), lg = gzGan(luck);
  const ZHI_EL = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
  const GAN_EL = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
  let branchSuffix = '';
  if (actual.convertedBranches.includes(lz)) {
    const hit = actual.branchHits.find((h) => relationIsHarmonious(h.relation) && h.slots.includes('大运') && h.branches.includes(lz));
    if (hit?.resultElement && hit.resultElement !== ZHI_EL[lz]) branchSuffix = `·${ZHI_HANZI[lz]}化${hit.resultElement}`;
  }
  if (branchSuffix !== '') suffix = branchSuffix;
  else if (actual.convertedStems.includes(lg)) {
    const hit = actual.stemHits.find((h) => h.relation === '天干五合' && h.slots.includes('大运') && h.stems.includes(lg));
    if (hit?.resultElement && hit.resultElement !== GAN_EL[lg]) suffix = `·${GAN_CHARS[lg]}化${hit.resultElement}`;
  }
  let dominant: [WuXing, number] | null = null;
  for (const c of contributions) if (!dominant || Math.abs(c[1]) > Math.abs(dominant[1])) dominant = c;
  if (!dominant) return suffix === '' ? null : suffix;
  const head = dominant[1] > 0 ? `补${dominant[0]}` : `${dominant[0]}过旺`;
  return head + suffix;
}

export function luckPhase(pillar: LuckPillar, chart: BaZiChart): LuckPhase {
  const gaps = elementGapsForLuck(chart);
  const years: LuckYear[] = [];
  for (let offset = 0; offset < 10; offset++) {
    const year = pillar.startYear + offset;
    const fleeting = fleetingYearFor(year, chart);
    if (!fleeting) continue;
    years.push({
      year, gz: fleeting.gz, age: fleeting.nominalAge,
      score: twelveCharScore(pillar.gz, fleeting.gz, chart),
      stemTenGod: fleeting.stemTenGod, branchTenGod: fleeting.branchTenGod,
    });
  }
  const average = years.length === 0 ? 0 : years.reduce((s, y) => s + y.score, 0) / years.length;
  let best: LuckYear | null = null, worst: LuckYear | null = null;
  for (const y of years) {
    if (!best || y.score > best.score) best = y;
    if (!worst || y.score < worst.score) worst = y;
  }
  return {
    pillar, years, averageScore: average, score: tenCharScore(pillar.gz, chart),
    best, worst, note: luckPhaseNote(pillar.gz, gaps, chart),
  };
}

function elementGapsForLuck(chart: BaZiChart): Map<WuXing, number> { return elementGaps(chart); }

export function luckPhases(luck: LuckCycle, chart: BaZiChart): LuckPhase[] {
  return luck.pillars.map((p) => luckPhase(p, chart));
}

// ───────────── CycleTrend ─────────────

export type TrendKind = '大运' | '流年' | '流月';
export interface CycleTrendPoint {
  kind: TrendKind; date: number; label: string; gz: number; score: number;
  averageScore: number | null; tone: DayTone; isCurrent: boolean;
}

export function trendDecades(luck: LuckCycle, chart: BaZiChart, now: number, thresholds: ToneThresholds = TONE_TEN_CHAR): CycleTrendPoint[] {
  const currentIndex = luckPillarAt(luck, now)?.index;
  return luck.pillars.map((pillar) => {
    const phase = luckPhase(pillar, chart);
    return {
      kind: '大运' as TrendKind, date: pillar.startDate, label: `${pillar.startAge}岁`, gz: pillar.gz,
      score: phase.score, averageScore: phase.averageScore,
      tone: computeTone(phase.score, thresholds), isCurrent: pillar.index === currentIndex,
    };
  });
}

export function trendYears(phase: LuckPhase, now: number, thresholds: ToneThresholds = TONE_YEAR12): CycleTrendPoint[] {
  const nowYear = bjParts(now).year;
  return phase.years.map((year) => ({
    kind: '流年' as TrendKind, date: dateBJ(year.year, 7, 1), label: `${year.year}`, gz: year.gz,
    score: year.score, averageScore: null, tone: computeTone(year.score, thresholds), isCurrent: nowYear === year.year,
  }));
}

export function trendMonths(year: number, luck: LuckCycle, chart: BaZiChart, now: number, thresholds: ToneThresholds = TONE_MONTH14): CycleTrendPoint[] {
  const nowP = bjParts(now);
  const result: CycleTrendPoint[] = [];
  for (let m = 1; m <= 12; m++) {
    const mid = dateBJ(year, m, 15);
    const day = ganzhiDay(mid);
    if (!day) continue;
    const luckGZ = luckPillarAt(luck, mid)?.gz;
    if (luckGZ === undefined) continue;
    const score = fourteenCharScore(luckGZ, day.year, day.month, chart);
    result.push({
      kind: '流月', date: dateBJ(year, m, 1), label: `${m}月`, gz: day.month, score, averageScore: null,
      tone: computeTone(score, thresholds), isCurrent: year === nowP.year && m === nowP.month,
    });
  }
  return result;
}

// ───────────── 流年引动 YearActivation ─────────────

export type ActivationTier = '主年' | '次线' | '引动年' | '平年';
export interface ActivationThresholds { mainSingle: number; mainTotal: number; secondaryTotal: number; triggeredTotal: number; palaceLeadRatio: number }
export const ACTIVATION_CALIBRATED: ActivationThresholds = { mainSingle: 92, mainTotal: 370, secondaryTotal: 280, triggeredTotal: 186, palaceLeadRatio: 1.2 };

export interface PalaceHit { position: PillarPosition; palace: string; relation: BranchRelation; weight: number; fromSlot: ChartSlot; summary: string }
export interface StemTrigger { year: number; gz: number; tenGod: TenGod; label: string }
export interface YearActivation {
  year: number; gz: number; age: number; luckPillar: number | null;
  hits: PalaceHit[]; stemTriggers: StemTrigger[]; tier: ActivationTier;
  primaryPalace: PillarPosition | null; primaryReason: string | null; secondaryPalace: PillarPosition | null;
}

export function analyzeYearActivation(year: number, chart: BaZiChart, luck: LuckCycle | null, thresholds: ActivationThresholds = ACTIVATION_CALIBRATED): YearActivation | null {
  const mid = dateBJ(year, 6, 15, 12);
  const day = ganzhiDay(mid, true);
  const fleeting = fleetingYearFor(year, chart);
  if (!day || !fleeting) return null;
  const luckPillar = luck ? luckPillarAt(luck, mid)?.gz ?? null : null;
  const slots: SlottedGanZhi[] = chart.pillars.map((p) => ({ gz: p.gz, slot: slotFromPosition(p.position) }));
  slots.push({ gz: fleeting.gz, slot: '流年' });
  if (luckPillar !== null) slots.push({ gz: luckPillar, slot: '大运' });
  const bH = computeBranchHits(slots);
  const sH = computeStemHits(slots);
  const palaceHits: PalaceHit[] = [];
  for (const hit of bH) {
    const natal = hit.slots.filter(slotIsNatal);
    const cycle = hit.slots.filter((s) => !slotIsNatal(s));
    if (natal.length !== 1 || cycle.length !== 1) continue;
    const pos = natal[0] as PillarPosition;
    const position = (pos + '柱') as PillarPosition;
    palaceHits.push({
      position, palace: pillarPalace(position), relation: hit.relation, weight: hit.weight, fromSlot: cycle[0],
      summary: `${slotDisplayName(cycle[0])} ${hit.relation} ${position}`,
    });
  }
  const triggers: StemTrigger[] = [];
  for (const hit of sH) {
    if (hit.relation !== '天干五合') continue;
    if (!(hit.slots.includes('流年') || hit.slots.includes('大运'))) continue;
    triggers.push({ year, gz: fleeting.gz, tenGod: fleeting.stemTenGod, label: `${fleeting.stemTenGod}合身` });
  }
  const total = palaceHits.reduce((s, h) => s + h.weight, 0);
  const maxSingle = palaceHits.reduce((m, h) => Math.max(m, h.weight), 0);
  const sorted = [...palaceHits].sort((a, b) => b.weight - a.weight);
  let tier: ActivationTier;
  if (total >= thresholds.mainTotal) tier = '主年';
  else if (maxSingle >= thresholds.mainSingle && total >= thresholds.secondaryTotal) tier = '主年';
  else if (total >= thresholds.secondaryTotal) tier = '次线';
  else if (total >= thresholds.triggeredTotal || triggers.length > 0) tier = '引动年';
  else tier = '平年';

  const byPalace = new Map<PillarPosition, number>();
  for (const h of sorted) byPalace.set(h.position, (byPalace.get(h.position) ?? 0) + h.weight);
  let top: [PillarPosition, number] | null = null;
  for (const e of byPalace) if (!top || e[1] > top[1]) top = e;
  let primaryPalace: PillarPosition | null = null, primaryReason: string | null = null, secondaryPalace: PillarPosition | null = null;
  if (!top) {
    primaryReason = null;
  } else {
    let second = 0;
    for (const [k, v] of byPalace) if (k !== top[0] && v > second) second = v;
    if (second > 0 && top[1] < second * thresholds.palaceLeadRatio) {
      primaryReason = '多宫同时发动，无明确主次';
    } else {
      primaryPalace = top[0];
      const count = sorted.filter((h) => h.position === top![0]).length;
      let sec: PillarPosition | null = null; let secVal = 0;
      for (const [k, v] of byPalace) if (k !== top[0] && v > secVal) { secVal = v; sec = k; }
      secondaryPalace = sec;
      primaryReason = `${top[0]} ${count} 条，总强度 ${top[1]}` + (second > 0 ? `（次高 ${second}）` : '');
    }
  }
  return {
    year, gz: fleeting.gz, age: fleeting.nominalAge, luckPillar,
    hits: sorted, stemTriggers: triggers, tier,
    primaryPalace, primaryReason, secondaryPalace,
  };
}

// ───────────── 阈值标定 ─────────────

export function calibrateForYear(chart: BaZiChart, luck: LuckCycle | null, year: number, step = 2): ToneThresholds | null {
  const scores: number[] = [];
  const start = dateBJ(year, 1, 1);
  let offset = 0;
  while (true) {
    const day = addDays(start, offset);
    const p = bjParts(day);
    if (p.year !== year) break;
    const noon = day + 12 * 3600 * 1000;
    const rep = buildDayReport(noon, chart, luck, { isToday: false });
    if (rep) scores.push(rep.rankScore);
    offset += Math.max(1, step);
  }
  return calibratedThresholds(scores);
}

export function calibrateAll(chart: BaZiChart, luck: LuckCycle, year: number, now: number = Date.now()): CalibratedSets | null {
  const phases = luckPhases(luck, chart);
  const tenScores = phases.map((p) => p.score);
  const twelveScores = phases.flatMap((p) => p.years.map((y) => y.score));
  const ten = calibratedThresholds(tenScores);
  const twelve = calibratedThresholds(twelveScores);
  if (!ten || !twelve) return null;
  const fourteenScores: number[] = [];
  for (let offset = 0; offset < 60; offset += 2) {
    const d = addDays(startOfDay(now), 0);
    const dt = new Date(d + BJ_OFFSET_FOR_CAL);
    dt.setUTCMonth(dt.getUTCMonth() + offset);
    const noon = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), 12) - BJ_OFFSET_FOR_CAL;
    const day = ganzhiDay(noon, true);
    if (!day) continue;
    const lp = luckPillarAt(luck, noon);
    if (!lp) continue;
    fourteenScores.push(fourteenCharScore(lp.gz, day.year, day.month, chart));
  }
  const fourteen = calibratedThresholds(fourteenScores);
  if (!fourteen) return null;
  const sixteen = calibrateForYear(chart, luck, year);
  if (!sixteen) return null;
  return { ten, twelve, fourteen, sixteen };
}
const BJ_OFFSET_FOR_CAL = 8 * 3600 * 1000;

export type { ElementSupply, TenGod, WuXing };
