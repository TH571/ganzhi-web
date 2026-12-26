// 干支核心类型：阴阳、五行、天干、地支、六十甲子。对应 Swift 的 Ganzhi/Core.swift

export type WuXing = '木' | '火' | '土' | '金' | '水';
export const WUXING: WuXing[] = ['木', '火', '土', '金', '水'];

export type YinYang = '阳' | '阴';

export const GAN_HANZI = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const ZHI_HANZI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

const GAN_ELEMENT: WuXing[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
// 子水 丑土 寅木 卯木 辰土 巳火 午火 未土 申金 酉金 戌土 亥水
const ZHI_ELEMENT: WuXing[] = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
const ZHI_HIDDEN: number[][] = [
  [9], [5, 9, 7], [0, 2, 4], [1], [4, 1, 9], [2, 6, 4],
  [3, 5], [5, 3, 1], [6, 8, 4], [7], [4, 7, 3], [8, 0],
];

export const GENERATES: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
export const CONTROLS: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
export const GENERATED_BY: Record<WuXing, WuXing> = { 火: '木', 土: '火', 金: '土', 水: '金', 木: '水' };
export const CONTROLLED_BY: Record<WuXing, WuXing> = { 土: '木', 水: '土', 火: '水', 金: '火', 木: '金' };

export const ganElement = (g: number): WuXing => GAN_ELEMENT[g];
export const zhiElement = (z: number): WuXing => ZHI_ELEMENT[z];
export const ganYang = (g: number): boolean => g % 2 === 0;
export const ganYinYang = (g: number): YinYang => (g % 2 === 0 ? '阳' : '阴');
export const zhiHidden = (z: number): number[] => ZHI_HIDDEN[z];
export const zhiPrimaryStem = (z: number): number => ZHI_HIDDEN[z][0];
export const zhiIsCardinal = (z: number): boolean => z === 0 || z === 6 || z === 3 || z === 9;

/** 六十甲子序号 0…59（0 = 甲子） */
export const gzIndex = (i: number): number => ((i % 60) + 60) % 60;
export const gzGan = (i: number): number => gzIndex(i) % 10;
export const gzZhi = (i: number): number => gzIndex(i) % 12;
export const gzHanzi = (i: number): string => GAN_HANZI[gzGan(i)] + ZHI_HANZI[gzZhi(i)];

/** 由干、支反解六十甲子序号；阴阳不配返回 null */
export function makeGZ(gan: number, zhi: number): number | null {
  if (gan % 2 !== zhi % 2) return null;
  let v = gan;
  while (v % 12 !== zhi) v += 10;
  return gzIndex(v);
}
export const gzAdvanced = (i: number, n: number): number => gzIndex(i + n);

export const NAYIN_TABLE = [
  '海中金', '炉中火', '大林木', '路旁土', '剑锋金',
  '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
  '泉中水', '屋上土', '霹雳火', '松柏木', '长流水',
  '沙中金', '山下火', '平地木', '壁上土', '金箔金',
  '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木',
  '大溪水', '沙中土', '天上火', '石榴木', '大海水',
];
export const naYin = (gz: number): string => NAYIN_TABLE[Math.floor(gzIndex(gz) / 2)];

/** 旬空两个地支 */
export function voidBranches(gz: number): [number, number] {
  const idx = gzIndex(gz);
  const xunStart = Math.floor(idx / 10) * 10;
  const base = xunStart % 12;
  return [(base + 10) % 12, (base + 11) % 12];
}

// ─── 柱位 ───

export type PillarPosition = '年柱' | '月柱' | '日柱' | '时柱';
export const PILLAR_POSITIONS: PillarPosition[] = ['年柱', '月柱', '日柱', '时柱'];
export const pillarShort = (p: PillarPosition): string => p[0];
export function pillarPalace(p: PillarPosition): string {
  switch (p) {
    case '年柱': return '祖辈 · 童年';
    case '月柱': return '父母 · 事业';
    case '日柱': return '自身 · 配偶';
    case '时柱': return '子女 · 晚年';
  }
}

export type ChartSlot = '年' | '月' | '日' | '时' | '大运' | '流年' | '流月' | '流日';
export function slotIsNatal(s: ChartSlot): boolean {
  return s === '年' || s === '月' || s === '日' || s === '时';
}
export function slotDisplayName(s: ChartSlot): string {
  return slotIsNatal(s) ? s + '柱' : s;
}
export const slotFromPosition = (p: PillarPosition): ChartSlot => p[0] as ChartSlot;

// ─── 输入与盘 ───

export type Gender = '男' | '女';

export interface BirthInput {
  year: number; month: number; day: number; hour: number; minute: number;
  gender: Gender;
  longitude: number | null;
  usesTrueSolarTime: boolean;
  adjustsForDaylightSaving: boolean;
  ziHourStartsNewDay: boolean;
}

export interface Profile {
  id: string;
  name: string;
  birth: BirthInput;
  createdAt: number;
  /** 最后修改时间（用于多端合并，新的覆盖旧的） */
  updatedAt?: number;
  note?: string;
}

export type TenGod =
  | '比肩' | '劫财' | '食神' | '伤官' | '偏财' | '正财' | '七杀' | '正官' | '偏印' | '正印';

export type TenGodCategory = '比劫' | '食伤' | '财星' | '官杀' | '印星';

export interface HiddenStem {
  gan: number;
  tenGod: TenGod;
  weight: number;
}

export interface Pillar {
  position: PillarPosition;
  posIdx: number; // 0..3
  gz: number;
  stemTenGod: TenGod | null;
  hidden: HiddenStem[];
}

export interface LunarDate {
  year: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
}

export interface SolarTermInfo {
  term: number; // 0..23
  date: number; // epoch ms
}

export interface GanzhiDay {
  date: number;
  year: number; // GanZhi index
  month: number;
  day: number;
  lunar: LunarDate;
  currentTerm: number;
  termToday: number | null;
  nextTerm: SolarTermInfo | null;
}

export interface BaZiChart {
  input: BirthInput;
  effectiveDate: number;
  trueSolarOffsetMinutes: number;
  pillars: Pillar[];
  lunar: LunarDate;
  yearGZ: number;
  monthGZ: number;
  dayGZ: number;
  hourGZ: number;
  dayMaster: number;
  gender: Gender;
  yearPolarity: YinYang;
  /** 原局五行（本命 8 字），按分数降序 */
  elementScores: [WuXing, number][];
}
