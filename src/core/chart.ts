// 排盘、十神、干支内部关系、原局作用、大运流年。对应 Swift 的 Chart/*.swift 与 Chart/BaZi.swift
import {
  CONTROLLED_BY, CONTROLS, GENERATED_BY, GENERATES, GAN_HANZI, WUXING, ZHI_HANZI,
  ganElement, ganYinYang, gzAdvanced, gzGan, gzHanzi, gzIndex, gzZhi, makeGZ, zhiHidden,
  type BaZiChart, type BirthInput, type ChartSlot, type Gender, type LunarDate, type Pillar,
  type PillarPosition, type TenGod, type TenGodCategory, type WuXing,
  pillarShort, slotFromPosition,
} from './types';
import {
  bjParts, dateBJ, dayOrdinal, ganzhiDay, hourGanzhi,
  latestJie, lunarDateFromOrdinal, monthGanzhi, nextJie, termDateInYear, termMonthBranch, yearGanzhi,
} from './calendar';
import {
  branchHits, relationIsHarmonious, wuHeElement, type RelationHit, type SlottedGanZhi,
} from './relations';

void pillarShort; void GAN_HANZI;

type GanZhiAlias = number;
export type { GanZhiAlias as GanZhi };

// ───────────── 十神 ─────────────

export function tenGodOf(target: number, me: number): TenGod {
  const t = ganElement(target), m = ganElement(me);
  const same = (target % 2) === (me % 2);
  if (t === m) return same ? '比肩' : '劫财';
  if (GENERATES[m] === t) return same ? '食神' : '伤官';
  if (CONTROLS[m] === t) return same ? '偏财' : '正财';
  if (CONTROLS[t] === m) return same ? '七杀' : '正官';
  return same ? '偏印' : '正印';
}

export function tenGodCategory(g: TenGod): TenGodCategory {
  switch (g) {
    case '比肩': case '劫财': return '比劫';
    case '食神': case '伤官': return '食伤';
    case '偏财': case '正财': return '财星';
    case '七杀': case '正官': return '官杀';
    case '偏印': case '正印': return '印星';
  }
}
export function tenGodCategoryFull(c: TenGodCategory): string {
  switch (c) {
    case '比劫': return '比劫（同类）';
    case '食伤': return '食伤（我生）';
    case '财星': return '财星（我克）';
    case '官杀': return '官杀（克我）';
    case '印星': return '印星（生我）';
  }
}
export function tenGodIsDraining(g: TenGod): boolean {
  return g === '食神' || g === '伤官' || g === '偏财' || g === '正财' || g === '七杀';
}
export const TEN_GOD_THEME_HINT: Record<TenGod, string> = {
  比肩: '同辈、协作、并肩推进。',
  劫财: '竞争、分利、注意边界。',
  食神: '表达、享受、输出想法。',
  伤官: '创意、直言、打破常规。',
  偏财: '机会财、外部资源。',
  正财: '正职收入、务实经营。',
  七杀: '压力、竞争、临场应对。',
  正官: '规则、责任、正式场合。',
  偏印: '思考、独处、非主流路径。',
  正印: '学习、被支持、稳步累积。',
};
export type TenGodStrength = 'excess' | 'balanced' | 'deficient';

export function tenGodHint(g: TenGod, strength: TenGodStrength): string {
  const k = strength;
  switch (g) {
    case '比肩':
      if (k === 'excess') return '同辈扎堆，主见大而易固执，也易被人分走力气。';
      if (k === 'balanced') return '自立有度，与人并肩而不失分寸。';
      return '自信偏薄，易依赖他人，也易被同辈带着走。';
    case '劫财':
      if (k === 'excess') return '竞争与分利之事偏多，财易旁落，边界要守住。';
      if (k === 'balanced') return '有竞争意识，但守得住自己的那份。';
      return '助力单薄，多靠己力，少人可托。';
    case '食神':
      if (k === 'excess') return '享受与表达的出口开得太大，易懒散、易耗。';
      if (k === 'balanced') return '温和表达，衣食安稳，能自得其乐。';
      return '有想法不易说出口，享受与才艺都显薄。';
    case '伤官':
      if (k === 'excess') return '锋芒偏露，才气足，但易招口舌、易顶撞。';
      if (k === 'balanced') return '创意灵、敢直言，锋芒尚在可控之内。';
      return '才气不外露，说出来也少人接。';
    case '偏财':
      if (k === 'excess') return '机会多而散，财来财去，易失于挥霍。';
      if (k === 'balanced') return '活络，有意外进项，拿得住也放得开。';
      return '外财机会少，横财不易得。';
    case '正财':
      if (k === 'excess') return '务实却易为钱所累，俭而多劳。';
      if (k === 'balanced') return '收入稳定，务实经营，积少成多。';
      return '进项不足，需靠经营慢慢补。';
    case '七杀':
      if (k === 'excess') return '压力与竞争偏重，易觉吃紧，需防硬碰。';
      if (k === 'balanced') return '有魄力，扛得住事，压力化为推力。';
      return '压力小，但担当与决断也弱。';
    case '正官':
      if (k === 'excess') return '规矩与限制偏重，易觉束缚，事事有人管。';
      if (k === 'balanced') return '名分正、责任清，行事有据。';
      return '约束偏松，名分不足，事难立威。';
    case '偏印':
      if (k === 'excess') return '思虑过重，易孤、易钻偏门。';
      if (k === 'balanced') return '善思考，能独处，走非常规路径。';
      return '少人扶持，学而难化，思虑空转。';
    case '正印':
      if (k === 'excess') return '庇护太过，依赖心重，懒于动手。';
      if (k === 'balanced') return '有靠山，稳步累积，学有所承。';
      return '支持不足，凡事需自立。';
  }
}

// ───────────── 柱内干支关系 ─────────────

export type StemBranchRelation = '盖头' | '截脚' | '天覆地载' | '地支生扶' | '天干泄气' | '平';

export function stemFactorOf(r: StemBranchRelation): number {
  switch (r) {
    case '天覆地载': return 1.10;
    case '地支生扶': return 1.05;
    case '平': return 1.00;
    case '天干泄气': return 0.96;
    case '截脚': return 0.92;
    case '盖头': return 0.94;
  }
}
export function branchFactorOf(r: StemBranchRelation): number {
  switch (r) {
    case '天覆地载': return 1.10;
    case '地支生扶': return 0.96;
    case '平': return 1.00;
    case '天干泄气': return 1.05;
    case '截脚': return 1.05;
    case '盖头': return 0.94;
  }
}
export function isConflictingRelation(r: StemBranchRelation): boolean {
  return r === '盖头' || r === '截脚';
}
export function stemBranchRelation(gz: number): StemBranchRelation {
  const stem = ganElement(gzGan(gz));
  const branch = ganElement(zhiHidden(gzZhi(gz))[0]);
  if (stem === branch) return '天覆地载';
  if (CONTROLS[stem] === branch) return '盖头';
  if (CONTROLS[branch] === stem) return '截脚';
  if (GENERATES[branch] === stem) return '地支生扶';
  if (GENERATES[stem] === branch) return '天干泄气';
  return '平';
}

// ───────────── 原局内部作用 ─────────────

export interface NatalInteraction { kind: '支' | '干'; text: string; transformsTo: WuXing | null }

function slotsOfChart(chart: BaZiChart): SlottedGanZhi[] {
  return chart.pillars.map((p) => ({ gz: p.gz, slot: slotFromPosition(p.position) }));
}

export function natalHarmoniousHits(chart: BaZiChart): RelationHit[] {
  return branchHits(slotsOfChart(chart)).filter((h) => relationIsHarmonious(h.relation));
}

/** 原局内部的冲刑害破 → 每个地支的力量折扣（取最重，不叠乘） */
export function natalPenalties(chart: BaZiChart): Map<number, number> {
  const hits = branchHits(slotsOfChart(chart)).filter((h) => !relationIsHarmonious(h.relation));
  const penalty = new Map<number, number>();
  for (const hit of hits) {
    let factor = 1.0;
    switch (hit.relation) {
      case '六冲': factor = 0.75; break;
      case '相刑': factor = 0.85; break;
      case '自刑': factor = 0.85; break;
      case '六害': factor = 0.90; break;
      case '相破': factor = 0.95; break;
      default: break;
    }
    for (const b of hit.branches) penalty.set(b, Math.min(penalty.get(b) ?? 1.0, factor));
  }
  return penalty;
}

export interface NatalConversions {
  converted: Set<number>;
  convertedStems: Set<number>;
  transformed: Map<WuXing, number>;
  branchTargets: Map<PillarPosition, WuXing>;
  stemTargets: Map<PillarPosition, WuXing>;
}

export function natalRootOf(element: WuXing, chart: BaZiChart): number {
  const hiddenWeights = [1.0, 0.5, 0.25];
  let total = 0;
  for (const pillar of chart.pillars) {
    if (ganElement(gzGan(pillar.gz)) === element) total += 0.8;
    const isMonth = pillar.position === '月柱';
    const hs = zhiHidden(gzZhi(pillar.gz));
    hs.forEach((gan, index) => {
      if (ganElement(gan) === element) {
        let w = hiddenWeights[Math.min(index, 2)];
        if (isMonth) w *= 1.5;
        total += w;
      }
    });
  }
  return total;
}

export function natalConversions(chart: BaZiChart): NatalConversions {
  const converted = new Set<number>();
  const convertedStems = new Set<number>();
  const transformed = new Map<WuXing, number>();
  const branchTargets = new Map<PillarPosition, WuXing>();
  const stemTargets = new Map<PillarPosition, WuXing>();
  const consumed = new Set<PillarPosition>();

  const stems = chart.pillars.map((p) => gzGan(p.gz));
  for (let i = 0; i < stems.length; i++) {
    for (let j = i + 1; j < stems.length; j++) {
      const element = wuHeElement(stems[i], stems[j]);
      if (!element) continue;
      if (natalRootOf(element, chart) < 1.2) continue;
      convertedStems.add(stems[i]);
      convertedStems.add(stems[j]);
      transformed.set(element, 1.0);
      stemTargets.set(chart.pillars[i].position, element);
      stemTargets.set(chart.pillars[j].position, element);
    }
  }

  const sorted = natalHarmoniousHits(chart).sort((a, b) => b.weight - a.weight);
  for (const hit of sorted) {
    const element = hit.resultElement;
    if (!element) continue;
    const root = natalRootOf(element, chart);
    const threeWay = hit.relation === '三会' || hit.relation === '三合';
    const threshold = threeWay ? 0.6 : 1.2;
    if (root < threshold) continue;
    const hitSlots = new Set(hit.slots);
    const involved = chart.pillars.filter(
      (p) => hit.branches.includes(gzZhi(p.gz)) && hitSlots.has(slotFromPosition(p.position)),
    );
    if (involved.length === 0) continue;
    if (involved.some((p) => consumed.has(p.position))) continue;
    for (const p of involved) {
      converted.add(gzZhi(p.gz));
      branchTargets.set(p.position, element);
      consumed.add(p.position);
    }
    transformed.set(element, 1.0);
  }
  return { converted, convertedStems, transformed, branchTargets, stemTargets };
}

function computeElementScores(pillars: Pillar[]): [WuXing, number][] {
  const scores = new Map<WuXing, number>();
  const fakeChart = { pillars } as BaZiChart;
  const penalty = natalPenalties(fakeChart);
  for (const pillar of pillars) {
    const judge = stemBranchRelation(pillar.gz);
    const gan = gzGan(pillar.gz);
    const zhi = gzZhi(pillar.gz);
    scores.set(ganElement(gan), (scores.get(ganElement(gan)) ?? 0) + 1.0 * stemFactorOf(judge));
    const branchFactor = (penalty.get(zhi) ?? 1.0) * branchFactorOf(judge);
    for (const item of pillar.hidden) {
      scores.set(ganElement(item.gan), (scores.get(ganElement(item.gan)) ?? 0) + item.weight * branchFactor);
    }
  }
  return WUXING.map((e) => [e, scores.get(e) ?? 0] as [WuXing, number]).sort((a, b) => b[1] - a[1]);
}

// ───────────── 排盘 ─────────────

export const CHINA_DST_PERIODS: Record<number, { start: [number, number]; end: [number, number] }> = {
  1986: { start: [5, 4], end: [9, 14] },
  1987: { start: [4, 12], end: [9, 13] },
  1988: { start: [4, 17], end: [9, 11] },
  1989: { start: [4, 16], end: [9, 17] },
  1990: { start: [4, 15], end: [9, 16] },
  1991: { start: [4, 14], end: [9, 15] },
};

export function clockDateOf(input: BirthInput): number {
  return dateBJ(input.year, input.month, input.day, input.hour, input.minute);
}

export function equationOfTime(forMs: number): number {
  const c = bjParts(forMs);
  const dayOfYear = dayOrdinal(dateBJ(c.year, c.month, c.day)) - dayOrdinal(dateBJ(c.year, 1, 1)) + 1;
  const b = 2 * Math.PI * (dayOfYear - 81) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

export function isDaylightSaving(forMs: number): boolean {
  const c = bjParts(forMs);
  const period = CHINA_DST_PERIODS[c.year];
  if (!period) return false;
  const md = [c.month, c.day] as [number, number];
  const cmp = (a: [number, number], b: [number, number]) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]);
  if (cmp(md, period.start) < 0 || cmp(md, period.end) > 0) return false;
  if (cmp(md, period.start) === 0) return c.hour >= 3;
  if (cmp(md, period.end) === 0) return c.hour < 2;
  return true;
}

export function effectiveDateOf(input: BirthInput): { date: number; offsetMinutes: number } {
  let date = clockDateOf(input);
  let offset = 0;
  if (input.adjustsForDaylightSaving && isDaylightSaving(date)) {
    date -= 3600 * 1000;
    offset -= 60;
  }
  if (input.usesTrueSolarTime && input.longitude != null) {
    const longitudeMinutes = (input.longitude - 120.0) * 4.0;
    const eot = equationOfTime(date);
    date += (longitudeMinutes + eot) * 60 * 1000;
    offset += longitudeMinutes + eot;
  }
  return { date, offsetMinutes: offset };
}

const HIDDEN_WEIGHTS = [1.0, 0.5, 0.25];

export function buildChart(input: BirthInput): BaZiChart | null {
  const { date: effective, offsetMinutes } = effectiveDateOf(input);
  const yGz = yearGanzhi(effective);
  if (yGz === null) return null;
  const mGz = monthGanzhi(effective, gzGan(yGz));
  if (mGz === null) return null;
  const comps = bjParts(effective);
  const hour = comps.hour, minute = comps.minute;
  const ordinal = dayOrdinal(effective);
  const baseIndex = gzIndex(ordinal - 10957 + 54);
  const dGz = gzIndex(input.ziHourStartsNewDay && hour >= 23 ? baseIndex + 1 : baseIndex);
  const hGz = hourGanzhi(hour, minute, gzGan(dGz));
  const lunar: LunarDate = lunarDateFromOrdinal(ordinal) ?? { year: 2000, month: 1, day: 1, isLeapMonth: false };
  const master = gzGan(dGz);

  const makePillar = (position: PillarPosition, gz: number, posIdx: number): Pillar => {
    const hidden = zhiHidden(gzZhi(gz)).map((gan, index) => ({
      gan, tenGod: tenGodOf(gan, master), weight: HIDDEN_WEIGHTS[Math.min(index, HIDDEN_WEIGHTS.length - 1)],
    }));
    return {
      position, posIdx, gz,
      stemTenGod: position === '日柱' ? null : tenGodOf(gzGan(gz), master),
      hidden,
    };
  };
  const pillars = [
    makePillar('年柱', yGz, 0),
    makePillar('月柱', mGz, 1),
    makePillar('日柱', dGz, 2),
    makePillar('时柱', hGz, 3),
  ];
  const chart: BaZiChart = {
    input, effectiveDate: effective, trueSolarOffsetMinutes: offsetMinutes,
    pillars, lunar, yearGZ: yGz, monthGZ: mGz, dayGZ: dGz, hourGZ: hGz,
    dayMaster: master, gender: input.gender,
    yearPolarity: ganYinYang(gzGan(yGz)),
    elementScores: [[], []] as unknown as [WuXing, number][],
  };
  // 需要 pillars 齐全后算原局五行
  chart.elementScores = computeElementScoresForChart(chart);
  return chart;
}

function computeElementScoresForChart(chart: BaZiChart): [WuXing, number][] {
  return computeElementScores(chart.pillars);
}

/** 原局在某时点的实际五行（允许外来运限合化） */
export function effectiveScores(
  chart: BaZiChart, branches: Set<number>, stems: Set<number>,
): [WuXing, number][] {
  const scores = new Map<WuXing, number>();
  const own = natalConversions(chart);
  const penalty = natalPenalties(chart);
  let freedMass = 0;
  for (const pillar of chart.pillars) {
    const judge = stemBranchRelation(pillar.gz);
    const gan = gzGan(pillar.gz);
    const zhi = gzZhi(pillar.gz);
    const stemDeadByForeign = stems.has(gan);
    const stemDead = own.convertedStems.has(gan) || stemDeadByForeign;
    if (!stemDead) {
      scores.set(ganElement(gan), (scores.get(ganElement(gan)) ?? 0) + stemFactorOf(judge));
    } else if (stemDeadByForeign && !own.convertedStems.has(gan)) {
      freedMass += stemFactorOf(judge);
    }
    const branchDeadByForeign = branches.has(zhi);
    const branchDead = own.converted.has(zhi) || branchDeadByForeign;
    if (branchDead) {
      if (branchDeadByForeign && !own.converted.has(zhi)) {
        const bf = (penalty.get(zhi) ?? 1.0) * branchFactorOf(judge);
        for (const item of pillar.hidden) freedMass += item.weight * bf;
      }
      continue;
    }
    const branchFactor = (penalty.get(zhi) ?? 1.0) * branchFactorOf(judge);
    for (const item of pillar.hidden) {
      scores.set(ganElement(item.gan), (scores.get(ganElement(item.gan)) ?? 0) + item.weight * branchFactor);
    }
  }
  for (const [element] of own.transformed) {
    scores.set(element, (scores.get(element) ?? 0) + 1.0);
  }
  const primary = [...own.transformed.keys()][0];
  if (primary && freedMass > 0) scores.set(primary, (scores.get(primary) ?? 0) + freedMass);
  return WUXING.map((e) => [e, scores.get(e) ?? 0] as [WuXing, number]).sort((a, b) => b[1] - a[1]);
}

// ───────────── 大运与流年 ─────────────

export interface LuckPillar {
  index: number;
  gz: number;
  startAge: number;
  startYear: number;
  startDate: number;
  stemTenGod: TenGod;
  branchTenGod: TenGod;
}
export interface LuckCycle {
  startAgeExact: number;
  startDate: number;
  isForward: boolean;
  pillars: LuckPillar[];
}
export interface FleetingYear {
  year: number;
  gz: number;
  startDate: number;
  nominalAge: number;
  stemTenGod: TenGod;
  branchTenGod: TenGod;
}

export function luckCycleFor(chart: BaZiChart, count = 10): LuckCycle | null {
  const birth = chart.effectiveDate;
  const isYangYear = chart.yearPolarity === '阳';
  const isMale = chart.gender === '男';
  const isForward = (isYangYear && isMale) || (!isYangYear && !isMale);
  const reference = isForward ? nextJie(birth)?.date : latestJie(birth)?.date;
  if (reference == null) return null;
  const minutes = Math.abs(reference - birth) / 60000;
  const startAgeExact = minutes / (3 * 24 * 60);
  const startDate = birth + startAgeExact * 365.2422 * 24 * 3600 * 1000;
  const birthYear = bjParts(birth).year;
  const master = chart.dayMaster;
  const pillars: LuckPillar[] = [];
  for (let i = 1; i <= count; i++) {
    const step = isForward ? i : -i;
    const gz = gzAdvanced(chart.monthGZ, step);
    const startAge = Math.floor(startAgeExact + (i - 1) * 10);
    const pillarDate = startDate + (i - 1) * 10 * 365.2422 * 24 * 3600 * 1000;
    const year = birthYear + startAge;
    pillars.push({
      index: i, gz, startAge, startYear: year, startDate: pillarDate,
      stemTenGod: tenGodOf(gzGan(gz), master),
      branchTenGod: tenGodOf(zhiHidden(gzZhi(gz))[0], master),
    });
  }
  return { startAgeExact, startDate, isForward, pillars };
}

export function luckPillarAt(luck: LuckCycle, dateMs: number): LuckPillar | null {
  let found: LuckPillar | null = null;
  for (const p of luck.pillars) if (p.startDate <= dateMs) found = p;
  return found ?? luck.pillars[0] ?? null;
}

export function fleetingYearFor(year: number, chart: BaZiChart): FleetingYear | null {
  if (year < 1900 || year > 2100) return null;
  const gz = gzIndex(year - 4);
  const liChun = termDateInYear(3, year) ?? dateBJ(year, 2, 4);
  const birthYear = bjParts(chart.effectiveDate).year;
  const master = chart.dayMaster;
  return {
    year, gz, startDate: liChun, nominalAge: year - birthYear + 1,
    stemTenGod: tenGodOf(gzGan(gz), master),
    branchTenGod: tenGodOf(zhiHidden(gzZhi(gz))[0], master),
  };
}

void WUXING; void ZHI_HANZI; void tenGodCategory; void pillarShort; void clockDateOf; void makeGZ; void ganzhiDay;
export type { ChartSlot };
