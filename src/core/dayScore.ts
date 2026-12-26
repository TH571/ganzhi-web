// 择日评分与一句话依据。对应 App/Shared/DayScore.swift
import {
  WUXING, ZHI_HANZI, gzZhi, slotDisplayName, type BaZiChart, type ChartSlot, type WuXing,
} from './types';
import { analyzeCombined, relationIsHarmonious, type BranchRelation } from './relations';
import { balanceStrength, elementGaps, strengthLabel, strengthLevel, supplementable, tiaoHou } from './analysis';
import type { DayReport } from './score';

export interface DayScore {
  score: number;
  highlight: string;
  layer: string | null;
  balanceNote: string | null;
  flags: string[];
  polarity: number;
}
export interface ScoredDay { date: number; noon: number; report: DayReport; score: DayScore }

function branchPoints(relation: BranchRelation, resultElement: WuXing | undefined, gaps: Map<WuXing, number>): number {
  switch (relation) {
    case '三会': case '三合': case '半合': case '拱合': case '六合': {
      const full = relation === '三会' || relation === '三合';
      if (!resultElement) return full ? 1.5 : 1.0;
      const normalized = Math.max(-1.0, Math.min(1.0, (gaps.get(resultElement) ?? 0) / 1.5));
      let strength: number;
      if (relation === '三会' || relation === '三合') strength = 6.0;
      else if (relation === '六合') strength = 3.5;
      else strength = 2.5;
      return normalized * strength;
    }
    case '六冲': return -6;
    case '相刑': case '六害': return -4;
    case '自刑': case '相破': return -2;
  }
}

function magnitude(relation: BranchRelation): number {
  switch (relation) {
    case '三会': case '三合': return 6;
    case '六合': return 3.5;
    case '半合': case '拱合': return 2.5;
    case '六冲': return 6;
    case '相刑': case '六害': return 4;
    case '自刑': case '相破': return 2;
  }
}

function layerName(slots: ChartSlot[]): string | null {
  if (slots.includes('大运')) return '大运';
  if (slots.includes('流年')) return '流年';
  if (slots.includes('流月')) return '流月';
  if (slots.includes('流日')) return '流日';
  return null;
}

export function structuralFlags(report: DayReport): string[] {
  const flags: string[] = [];
  const clashesLuck = report.branchHits.some((hit) => hit.relation === '六冲' && hit.slots.includes('大运') && hit.slots.includes('流日'));
  if (clashesLuck) flags.push('冲动大运');
  const combinedKeys = new Set<string>();
  for (const hit of report.branchHits) {
    if (!relationIsHarmonious(hit.relation)) continue;
    hit.slots.forEach((slot, i) => combinedKeys.add(`${slotDisplayName(slot)}${ZHI_HANZI[hit.branches[i]]}`));
  }
  let broken = false;
  for (const hit of report.branchHits) {
    if (!(hit.relation === '六冲' && hit.slots.includes('流日'))) continue;
    for (let i = 0; i < hit.slots.length; i++) {
      if (hit.slots[i] === '流日') continue;
      if (combinedKeys.has(`${slotDisplayName(hit.slots[i])}${ZHI_HANZI[hit.branches[i]]}`)) { broken = true; break; }
    }
    if (broken) break;
  }
  if (broken) flags.push('冲开合局');
  return flags;
}

export function evaluateDay(report: DayReport): DayScore {
  const dayMaster = report.chart?.dayMaster ?? 7; // 辛
  const combined = analyzeCombined(report.branchHits);
  const gaps = report.balance?.gaps ?? new Map<WuXing, number>();
  const total = report.rankScore;

  const dayBranchHits = combined.items
    .filter((it) => it.hit.slots.includes('流日'))
    .sort((a, b) => b.effectiveWeight - a.effectiveWeight);
  const dayStemHits = report.stemHits
    .filter((h) => h.slots.includes('流日'))
    .sort((a, b) => b.weight - a.weight);

  const attachStem = (branchText: string): string => {
    const stem = dayStemHits.find((h) => h.relation === '天干五合' || h.relation === '天干相冲');
    if (!stem) return branchText;
    return branchText === '' ? stem.displayText : branchText + '；' + stem.displayText;
  };

  const transformedElements = new Set(report.balance ? [...report.balance.transformed.keys()] : []);
  const transformative = dayBranchHits.find((item) => {
    if (!relationIsHarmonious(item.hit.relation)) return false;
    const el = item.hit.resultElement;
    return el !== undefined && transformedElements.has(el);
  });

  let highlight: string;
  let layer: string | null;
  let polarity: number;
  if (transformative && report.balance?.note?.includes('化')) {
    highlight = attachStem(transformative.hit.displayText);
    layer = layerName(transformative.hit.slots);
    polarity = 1;
  } else if (dayBranchHits.length > 0 && magnitude(dayBranchHits[0].hit.relation) >= 2) {
    const best = dayBranchHits[0];
    highlight = attachStem(best.hit.displayText);
    layer = layerName(best.hit.slots);
    const base = branchPoints(best.hit.relation, best.hit.resultElement, gaps);
    polarity = base > 0.01 ? 1 : base < -0.01 ? -1 : 0;
  } else if (dayStemHits.length > 0 && (dayStemHits[0].relation === '天干五合' || dayStemHits[0].relation === '天干相冲')) {
    const stem = dayStemHits[0];
    highlight = stem.displayText;
    layer = '流日';
    polarity = stem.relation === '天干五合' ? 1 : -1;
  } else {
    highlight = `无冲合 · 建除${['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'][report.jianChu]}`;
    layer = '流日';
    polarity = 0;
  }
  void dayMaster;
  return {
    score: Math.round(total * 10) / 10,
    highlight, layer, balanceNote: report.balance?.note ?? null,
    flags: structuralFlags(report), polarity,
  };
}

export function balanceSummary(chart: BaZiChart): string {
  const gaps = elementGaps(chart);
  if (gaps.size === 0) return '';
  const ranked = WUXING.map((e) => [e, gaps.get(e) ?? 0] as [WuXing, number]).sort((a, b) => b[1] - a[1]);
  const me = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'][chart.dayMaster] as WuXing;
  const level = strengthLevel(balanceStrength(chart).ratio);
  const strength = strengthLabel(level);
  const allowed = supplementable(level, me);
  const positives = ranked.filter(([, v]) => v > 0.15);
  const need = positives.filter(([e]) => allowed.has(e)).slice(0, 2).map(([e]) => e).join('');
  const blocked = positives.filter(([e]) => !allowed.has(e)).slice(0, 2).map(([e]) => e).join('');
  const excess = ranked.slice(-2).filter(([, v]) => v < -0.15).map(([e]) => e).join('');
  let text = `日主${'甲乙丙丁戊己庚辛壬癸'[chart.dayMaster]}${me}${strength}`;
  if (need) text += `，宜补${need}`;
  if (blocked) text += `；${blocked}虽缺，但身${level === 'weak' ? '弱' : '强'}不宜再${level === 'weak' ? '泄' : '助'}`;
  if (excess) text += `；${excess}已过旺，再加则滞`;
  const th = tiaoHou(chart);
  if (th) {
    const season = th.weight >= 1.0 ? '' : '（初春/深秋，力减半）';
    text += `。${ZHI_HANZI[gzZhi((chart as { monthGZ: number }).monthGZ)]}月调候需${th.element}${season}`;
  }
  return text + '。';
}
