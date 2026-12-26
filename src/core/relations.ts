// 地支/天干关系引擎。对应 Swift 的 Relations/*.swift
import {
  CONTROLLED_BY, CONTROLS, GENERATED_BY, GENERATES, WUXING, ZHI_HANZI,
  ganYang, gzGan, gzZhi, zhiHidden, zhiIsCardinal,
  type ChartSlot, type WuXing,
} from './types';
import { slotDisplayName, slotIsNatal } from './types';

export type BranchRelation = '三会' | '三合' | '半合' | '拱合' | '六冲' | '六合' | '相刑' | '自刑' | '六害' | '相破';

export const BRANCH_RELATION_WEIGHT: Record<BranchRelation, number> = {
  三会: 100, 三合: 92, 半合: 70, 六冲: 72, 六合: 65, 相刑: 55, 自刑: 48, 拱合: 40, 六害: 38, 相破: 28,
};
export function relationIsHarmonious(r: BranchRelation): boolean {
  return r === '三会' || r === '三合' || r === '半合' || r === '六合' || r === '拱合';
}

export type StemRelation = '天干五合' | '天干相冲';
export const STEM_RELATION_WEIGHT: Record<StemRelation, number> = { 天干五合: 60, 天干相冲: 50 };

export interface SlottedGanZhi { gz: number; slot: ChartSlot }

export interface RelationHit {
  id: string;
  relation: BranchRelation;
  branches: number[];
  slots: ChartSlot[];
  resultElement?: WuXing;
  isHidden: boolean;
  strengthScale: number;
  weight: number;
  displayText: string;
}

export interface StemHit {
  id: string;
  relation: StemRelation;
  stems: number[];
  slots: ChartSlot[];
  resultElement?: WuXing;
  weight: number;
  displayText: string;
}

export interface HiddenStemHit {
  id: string;
  relation: StemRelation;
  stems: number[];
  branches: number[];
  slots: ChartSlot[];
  resultElement?: WuXing;
  strengthScale: number;
  weight: number;
  displayText: string;
}

const WU_HE_ELEMENTS: WuXing[] = ['土', '金', '水', '木', '火'];

export function wuHeElement(a: number, b: number): WuXing | null {
  if (a === b || a % 5 !== b % 5) return null;
  return WU_HE_ELEMENTS[a % 5];
}

function makeSlotPairs(slots: ChartSlot[], rem: BranchRelation): string {
  return slots.map(slotDisplayName).join('-') + rem;
}

export function makeRelationHit(
  relation: BranchRelation, branches: number[], slots: ChartSlot[],
  resultElement?: WuXing, isHidden = false, strengthScale = 1.0,
): RelationHit {
  const id = relation + branches.map((b) => ZHI_HANZI[b]).join('') + slots.map((s) => s).join('-');
  const weight = Math.trunc(BRANCH_RELATION_WEIGHT[relation] * strengthScale);
  const parts = slots.map((s, i) => `${slotDisplayName(s)}${ZHI_HANZI[branches[i]]}`).join(' ');
  let displayText = parts + ' ' + relation;
  if (resultElement) displayText += ' 化' + resultElement;
  return { id, relation, branches, slots, resultElement, isHidden, strengthScale, weight, displayText };
}

export function makeStemHit(
  relation: StemRelation, stems: number[], slots: ChartSlot[], resultElement?: WuXing,
): StemHit {
  const res = resultElement ?? (relation === '天干五合' && stems.length === 2 ? wuHeElement(stems[0], stems[1]) ?? undefined : undefined);
  const id = relation + stems.map((s) => '甲乙丙丁戊己庚辛壬癸'[s]).join('') + slots.map((s) => s).join('-');
  const parts = slots.map((s, i) => `${slotDisplayName(s)}${'甲乙丙丁戊己庚辛壬癸'[stems[i]]}`).join(' ');
  let displayText = parts + ' ' + relation;
  if (res) displayText += ' 化' + res;
  const weight = STEM_RELATION_WEIGHT[relation];
  return { id, relation, stems, slots, resultElement: res, weight, displayText };
}

export function makeHiddenStemHit(
  relation: StemRelation, stems: number[], branches: number[], slots: ChartSlot[],
  resultElement: WuXing | undefined, strengthScale: number,
): HiddenStemHit {
  const stemKey = stems.map((s) => '甲乙丙丁戊己庚辛壬癸'[s]).sort().join('');
  const branchKey = branches.map((b) => ZHI_HANZI[b]).sort().join('');
  const slotKey = [...slots].sort().join('-');
  const id = relation + stemKey + branchKey + slotKey;
  const base = relation === '天干五合' ? 8.0 : 6.0;
  const weight = Math.round(base * strengthScale);
  const parts = branches.map((b, i) => `${ZHI_HANZI[b]}中${'甲乙丙丁戊己庚辛壬癸'[stems[i]]}`).join(' ');
  let displayText = parts + ' 暗' + relation;
  if (resultElement) displayText += ' 化' + resultElement;
  return { id, relation, stems, branches, slots, resultElement, strengthScale, weight, displayText };
}

// ─── 查表 ───

const LIU_HE: [number, number, WuXing][] = [
  [0, 1, '土'], [2, 11, '木'], [3, 10, '火'], [4, 9, '金'], [5, 8, '水'], [6, 7, '土'],
];
const LIU_HAI: [number, number][] = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]];
const XIANG_PO: [number, number][] = [[0, 9], [3, 6], [4, 1], [7, 10], [2, 11], [5, 8]];
const SAN_HE: [number[], WuXing][] = [
  [[8, 0, 4], '水'], [[11, 3, 7], '木'], [[2, 6, 10], '火'], [[5, 9, 1], '金'],
];
const SAN_HUI: [number[], WuXing][] = [
  [[2, 3, 4], '木'], [[5, 6, 7], '火'], [[8, 9, 10], '金'], [[11, 0, 1], '水'],
];
const XING_PAIRS: [number, number][] = [[0, 3], [2, 5], [5, 8], [8, 2], [1, 10], [10, 7], [7, 1]];
const SAN_XING_GROUPS: number[][] = [[2, 5, 8], [1, 10, 7]];
const SELF_XING = new Set([4, 6, 9, 11]);
const STEM_HE: [number, number][] = [[0, 5], [1, 6], [2, 7], [3, 8], [4, 9]];
const STEM_CHONG: [number, number][] = [[0, 6], [1, 7], [2, 8], [3, 9]];

function pairContains(pairs: [number, number][], a: number, b: number): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}
function sameSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

export function pairHit(a: number, b: number, slots: ChartSlot[]): RelationHit | null {
  if (a === b && SELF_XING.has(a)) return makeRelationHit('自刑', [a, b], slots);
  if (a === b) return null;
  const he = LIU_HE.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  if (he) return makeRelationHit('六合', [a, b], slots, he[2]);
  if (Math.abs(a - b) === 6) return makeRelationHit('六冲', [a, b], slots);
  if (pairContains(XING_PAIRS, a, b)) return makeRelationHit('相刑', [a, b], slots);
  if (pairContains(LIU_HAI, a, b)) return makeRelationHit('六害', [a, b], slots);
  if (pairContains(XIANG_PO, a, b)) return makeRelationHit('相破', [a, b], slots);
  for (const [group, element] of SAN_HE) {
    if (!group.includes(a) || !group.includes(b)) continue;
    const cardinal = group.find((z) => zhiIsCardinal(z));
    if (a === cardinal || b === cardinal) return makeRelationHit('半合', [a, b], slots, element);
    return makeRelationHit('拱合', [a, b], slots, element);
  }
  return null;
}

function compareHits(a: RelationHit, b: RelationHit): number {
  if (a.weight !== b.weight) return b.weight - a.weight;
  if (a.branches.length !== b.branches.length) return b.branches.length - a.branches.length;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function dedupeHits(hits: RelationHit[]): RelationHit[] {
  const seen = new Set<string>();
  const out: RelationHit[] = [];
  for (const h of hits) if (!seen.has(h.id)) { seen.add(h.id); out.push(h); }
  return out;
}

export function branchHits(items: SlottedGanZhi[]): RelationHit[] {
  if (items.length === 0) return [];
  const hits: RelationHit[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const h = pairHit(gzZhi(a.gz), gzZhi(b.gz), [a.slot, b.slot]);
      if (h) hits.push(h);
    }
  }
  if (items.length >= 3) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        for (let k = j + 1; k < items.length; k++) {
          const trio = [items[i], items[j], items[k]];
          const zs = trio.map((t) => gzZhi(t.gz));
          if (new Set(zs).size !== 3) continue;
          const slots = trio.map((t) => t.slot);
          const branches = zs;
          const hui = SAN_HUI.find(([g]) => sameSet(g, zs));
          if (hui) hits.push(makeRelationHit('三会', branches, slots, hui[1]));
          const he = SAN_HE.find(([g]) => sameSet(g, zs));
          if (he) hits.push(makeRelationHit('三合', branches, slots, he[1]));
          if (SAN_XING_GROUPS.some((g) => sameSet(g, zs))) hits.push(makeRelationHit('相刑', branches, slots));
        }
      }
    }
  }
  // 三刑成组时去掉两两相刑
  const tripleSets = hits.filter((h) => h.relation === '相刑' && h.branches.length === 3).map((h) => h.branches);
  let result = hits;
  if (tripleSets.length > 0) {
    result = hits.filter((h) => {
      if (!(h.relation === '相刑' && h.branches.length === 2)) return true;
      return !tripleSets.some((t) => h.branches.every((b) => t.includes(b)));
    });
  }
  return dedupeHits(result).sort(compareHits);
}

export function stemRelation(a: number, b: number): StemRelation | null {
  if (wuHeElement(a, b) !== null) return '天干五合';
  if (pairContains(STEM_CHONG, a, b)) return '天干相冲';
  return null;
}

export function hiddenStemHits(items: SlottedGanZhi[]): HiddenStemHit[] {
  if (items.length < 2) return [];
  const hits: HiddenStemHit[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const za = gzZhi(a.gz), zb = gzZhi(b.gz);
      if (za === zb) continue;
      const branchesAlreadyClash = Math.abs(za - zb) === 6;
      const ha = zhiHidden(za), hb = zhiHidden(zb);
      for (let ia = 0; ia < ha.length; ia++) {
        for (let ib = 0; ib < hb.length; ib++) {
          if (!(ia === 0 || ib === 0)) continue;
          const ga = ha[ia], gb = hb[ib];
          const rel = stemRelation(ga, gb);
          if (!rel) continue;
          if (branchesAlreadyClash && rel === '天干相冲') continue;
          const bothPrimary = ia === 0 && ib === 0;
          const scale = bothPrimary ? 1.0 : 0.6;
          hits.push(makeHiddenStemHit(
            rel, [ga, gb], [za, zb], [a.slot, b.slot],
            rel === '天干五合' ? wuHeElement(ga, gb) ?? undefined : undefined, scale,
          ));
        }
      }
    }
  }
  const seen = new Set<string>();
  return hits.filter((h) => { if (seen.has(h.id)) return false; seen.add(h.id); return true; });
}

export function stemHits(items: SlottedGanZhi[]): StemHit[] {
  const hits: StemHit[] = [];
  if (items.length < 2) return hits;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const ga = gzGan(a.gz), gb = gzGan(b.gz);
      const slots: ChartSlot[] = [a.slot, b.slot];
      if (pairContains(STEM_HE, ga, gb)) hits.push(makeStemHit('天干五合', [ga, gb], slots));
      else if (pairContains(STEM_CHONG, ga, gb)) hits.push(makeStemHit('天干相冲', [ga, gb], slots));
    }
  }
  return hits.sort((x, y) => (x.weight === y.weight ? (x.id < y.id ? -1 : 1) : y.weight - x.weight));
}

void makeSlotPairs;

// ─── 十六字合参（贪合忘冲折扣） ───

export interface CombinedHit { hit: RelationHit; isDampened: boolean; dampenedBy: string | null; effectiveWeight: number }
export interface CombinedAnalysis { items: CombinedHit[]; headline: string; keyPoint: string; dampenNote: string | null }

export const DAMPEN_FACTOR = 0.5;

function isCycleSlot(s: ChartSlot): boolean {
  return s === '大运' || s === '流年' || s === '流月' || s === '流日';
}
function hitKeys(hit: RelationHit): string[] {
  return hit.slots.map((s, i) => `${slotDisplayName(s)}${ZHI_HANZI[hit.branches[i]]}`);
}

export function analyzeCombined(hits: RelationHit[]): CombinedAnalysis {
  const combinations = hits.filter((h) => relationIsHarmonious(h.relation)).sort((a, b) => b.weight - a.weight);
  const clashes = hits.filter((h) => !relationIsHarmonious(h.relation)).sort((a, b) => b.weight - a.weight);
  const occupied = new Map<string, string>();
  const items: CombinedHit[] = [];
  for (const hit of combinations) {
    items.push({ hit, isDampened: false, dampenedBy: null, effectiveWeight: hit.weight });
    if (hit.slots.some(isCycleSlot)) {
      for (const k of hitKeys(hit)) occupied.set(k, hit.relation);
    }
  }
  for (const hit of clashes) {
    let by: string | null = null;
    for (const k of hitKeys(hit)) { const r = occupied.get(k); if (r) { by = r; break; } }
    const dampened = by !== null;
    const weight = dampened ? Math.trunc(hit.weight * DAMPEN_FACTOR) : hit.weight;
    items.push({ hit, isDampened: dampened, dampenedBy: by, effectiveWeight: weight });
  }
  let net = 0;
  for (const it of items) net += relationIsHarmonious(it.hit.relation) ? it.effectiveWeight : -it.effectiveWeight;
  let tone: string;
  if (net >= 40) tone = '整体偏顺';
  else if (net <= -40) tone = '整体偏紧，宜守不宜进';
  else tone = '有助有阻，整体平稳';
  const headline = `十六字合参：共 ${items.length} 条作用，${tone}。`;
  let heaviest: CombinedHit | null = null;
  for (const it of items) if (!heaviest || it.effectiveWeight > heaviest.effectiveWeight) heaviest = it;
  const keyPoint = heaviest
    ? `最吃重的是${heaviest.hit.displayText}，${relationIsHarmonious(heaviest.hit.relation) ? '助力' : '压力'}来自这一条。`
    : '各字之间没有明显的冲合。';
  const dampenedItems = items.filter((x) => x.isDampened);
  const dampenNote = dampenedItems.length === 0
    ? null
    : `${dampenedItems.slice(0, 2).map((x) => x.hit.displayText).join('；')} 已被合住，力道减半。`;
  return { items, headline, keyPoint, dampenNote };
}

// ─── 关系摘要 ───

export interface RelationSummary {
  total: number; helpful: number; blocking: number; netScore: number;
  focusSlot: ChartSlot | null; headline: string;
}

export function domainName(slot: ChartSlot): string {
  switch (slot) {
    case '年': return '长辈与根基';
    case '月': return '父母兄弟与事业';
    case '日': return '自身与配偶';
    case '时': return '子女与晚年';
    case '大运': return '大运';
    case '流年': return '流年';
    case '流月': return '流月';
    case '流日': return '流日';
  }
}
export function slotShort(slot: ChartSlot): string {
  return slot;
}

export function summarizeRelations(hits: RelationHit[], stems: StemHit[]): RelationSummary {
  let helpful = 0, blocking = 0, net = 0;
  const slotCount = new Map<ChartSlot, number>();
  const record = (weight: number, isHelpful: boolean, slots: ChartSlot[]) => {
    if (isHelpful) { helpful += 1; net += weight; } else { blocking += 1; net -= weight; }
    for (const s of slots) if (slotIsNatal(s)) slotCount.set(s, (slotCount.get(s) ?? 0) + 1);
  };
  for (const h of hits) record(h.weight, relationIsHarmonious(h.relation), h.slots);
  for (const h of stems) record(h.weight, h.relation === '天干五合', h.slots);
  const total = helpful + blocking;
  let focus: ChartSlot | null = null; let maxCount = -1;
  for (const [k, v] of slotCount) if (v > maxCount) { maxCount = v; focus = k; }
  let headline: string;
  if (total === 0) headline = '与四柱没有冲合，整体平顺。';
  else {
    let tone: string;
    if (net >= 30) tone = '整体偏顺';
    else if (net <= -30) tone = '整体偏紧，宜守';
    else tone = '有助有阻，整体平稳';
    let text = `共 ${total} 条作用：${helpful} 条偏助、${blocking} 条偏阻，${tone}`;
    if (focus) text += `。压力与变化集中在${slotDisplayName(focus)}（${domainName(focus)}）`;
    headline = text + '。';
  }
  return { total, helpful, blocking, netScore: net, focusSlot: focus, headline };
}

// ─── 关系释义 ───

function insightDomain(slots: ChartSlot[]): string {
  const slot = slots.find(slotIsNatal);
  if (!slot) return '';
  switch (slot) {
    case '年': return '年柱管长辈与根基，';
    case '月': return '月柱管父母兄弟与事业环境，';
    case '日': return '日柱是自身与配偶，';
    case '时': return '时柱管子女、下属与晚年，';
    default: return '';
  }
}
function insightNature(r: BranchRelation): string {
  switch (r) {
    case '三会': return '三会成势，力量最集中，事情推得快';
    case '三合': return '三合成局，易成事，也多牵绊';
    case '半合': return '半合有助力，力量只到一半';
    case '拱合': return '拱合是暗蓄，尚未成形';
    case '六冲': return '逢冲，主变动与冲突，来得急去得也快';
    case '六合': return '逢合，主结合与牵绊，有助也有束';
    case '相刑': return '相刑，主摩擦、口舌与官非';
    case '自刑': return '自刑，多是自己跟自己过不去，内耗';
    case '六害': return '逢害，主暗损内耗，不易察觉';
    case '相破': return '相破，主小损与意外破耗';
  }
}
function stemInsightNature(r: StemRelation): string {
  return r === '天干五合' ? '逢合，主牵绊与合作，事多纠缠' : '相冲，主直接对立，容易起争执';
}
function elementEffect(element: WuXing, dayMasterGan: number): string {
  const me = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][dayMasterGan] as WuXing;
  if (element === me) return `合而化${element}，与你同气，主竞争分利，也有同辈相助。`;
  if (element === GENERATES[me]) return `合而化${element}，为你所生，主输出与消耗，宜表达不宜硬扛。`;
  if (element === CONTROLS[me]) return `合而化${element}，为你所克，主进项与掌控，务实可得。`;
  if (element === CONTROLLED_BY[me]) return `合而化${element}，为克你之物，主压力与责任加身。`;
  if (element === GENERATED_BY[me]) return `合而化${element}，为生你之物，主得助与庇护，宜学习休整。`;
  return '';
}
export function relationInsightText(hit: RelationHit, dayMasterGan: number): string {
  let text = insightDomain(hit.slots) + insightNature(hit.relation) + '。';
  if (hit.resultElement) text += elementEffect(hit.resultElement, dayMasterGan);
  return text;
}
export function stemInsightText(hit: StemHit, dayMasterGan: number): string {
  let text = insightDomain(hit.slots) + stemInsightNature(hit.relation) + '。';
  if (hit.resultElement) text += elementEffect(hit.resultElement, dayMasterGan);
  return text;
}

void WUXING; void ganYang; void gzGan;
