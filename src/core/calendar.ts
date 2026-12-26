// 历法：北京时间、节气表、农历、干支日。对应 Swift 的 Calendar/*.swift 与 HourBoundary.swift
import { TERM_INDEX, TERM_MINUTES, TERM_FIRST_YEAR, TERM_LAST_YEAR } from './data/solarTermData';
import { LUNAR_NEW_YEAR_ORDINAL, LUNAR_LEAP_MONTH, LUNAR_MONTH_BITS, LUNAR_FIRST_YEAR, LUNAR_LAST_YEAR } from './data/lunarData';
import { gzIndex, makeGZ, zhiHidden, type GanzhiDay, type LunarDate, type SolarTermInfo, zhiPrimaryStem } from './types';

// ───────────── 北京时间（固定 UTC+8，不用系统时区） ─────────────

export const BJ_OFFSET = 8 * 3600 * 1000;
const DAY_MS = 86400000;

export interface Parts { year: number; month: number; day: number; hour: number; minute: number; second: number }

export function bjParts(ms: number): Parts {
  const d = new Date(ms + BJ_OFFSET);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(),
  };
}

/** 北京时间的年月日 → 距 1970-01-01 的天数 */
export function dayOrdinalOfDate(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}
export const dayOrdinal = (ms: number): number => Math.floor((ms + BJ_OFFSET) / DAY_MS);

export function civilFromOrdinal(ord: number): { year: number; month: number; day: number } {
  const d = new Date(ord * DAY_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function dateBJ(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return Date.UTC(year, month - 1, day, hour, minute) - BJ_OFFSET;
}

export const startOfDay = (ms: number): number => Math.floor((ms + BJ_OFFSET) / DAY_MS) * DAY_MS - BJ_OFFSET;
export const addDays = (ms: number, n: number): number => ms + n * DAY_MS;
export const weekdayIndex = (ms: number): number => new Date(ms + BJ_OFFSET).getUTCDay(); // 0=周日

// ───────────── 二十四节气 ─────────────

export const SOLAR_TERM_NAMES = [
  '冬至', '小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明',
  '谷雨', '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋',
  '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪',
];
export const termName = (t: number): string => SOLAR_TERM_NAMES[t];
export const termIsJie = (t: number): boolean => t % 2 === 1;
/** 该节引入的月建地支（仅对「节」有意义） */
export function termMonthBranch(t: number): number | null {
  if (!termIsJie(t)) return null;
  const offset = Math.floor((t - 3) / 2);
  return ((offset + 2) % 12 + 12) % 12;
}
const MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];

// 1900-01-01 00:00（东八区）到 1970-01-01 00:00 UTC 的秒数差
const SECONDS_1900_TO_1970 = -2209017600;
const minutesSince1900 = (ms: number): number => (ms / 1000 - SECONDS_1900_TO_1970) / 60;
const dateFromMinutes = (m: number): number => (m * 60 + SECONDS_1900_TO_1970) * 1000;

const termVals = TERM_MINUTES;
function lastIndexAtOrBefore(target: number): number {
  const n = termVals.length;
  if (target < termVals[0]) return -1;
  if (target >= termVals[n - 1]) return n - 1;
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (termVals[mid] <= target) lo = mid; else hi = mid - 1;
  }
  return lo;
}
function firstIndexAtOrAfter(target: number): number {
  const n = termVals.length;
  if (target <= termVals[0]) return 0;
  let lo = 0, hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (termVals[mid] < target) lo = mid + 1; else hi = mid;
  }
  return lo;
}

export function latestTerm(beforeOrAt: number): SolarTermInfo | null {
  const pos = lastIndexAtOrBefore(minutesSince1900(beforeOrAt));
  if (pos < 0) return null;
  return { term: TERM_INDEX[pos], date: dateFromMinutes(termVals[pos]) };
}
export function nextTerm(after: number): SolarTermInfo | null {
  const pos = lastIndexAtOrBefore(minutesSince1900(after));
  if (pos < 0 || pos + 1 >= termVals.length) return null;
  return { term: TERM_INDEX[pos + 1], date: dateFromMinutes(termVals[pos + 1]) };
}
export function latestJie(beforeOrAt: number): SolarTermInfo | null {
  let pos = lastIndexAtOrBefore(minutesSince1900(beforeOrAt));
  while (pos >= 0) {
    if (termIsJie(TERM_INDEX[pos])) return { term: TERM_INDEX[pos], date: dateFromMinutes(termVals[pos]) };
    pos -= 1;
  }
  return null;
}
export function nextJie(after: number): SolarTermInfo | null {
  let pos = lastIndexAtOrBefore(minutesSince1900(after));
  if (pos < 0) return null;
  pos += 1;
  while (pos < termVals.length) {
    if (termIsJie(TERM_INDEX[pos])) return { term: TERM_INDEX[pos], date: dateFromMinutes(termVals[pos]) };
    pos += 1;
  }
  return null;
}
export function termsInYear(year: number): SolarTermInfo[] {
  const lo = minutesSince1900(dateBJ(year, 1, 1));
  const hi = minutesSince1900(dateBJ(year + 1, 1, 1));
  const result: SolarTermInfo[] = [];
  let pos = firstIndexAtOrAfter(lo);
  while (pos < termVals.length && termVals[pos] < hi) {
    result.push({ term: TERM_INDEX[pos], date: dateFromMinutes(termVals[pos]) });
    pos += 1;
  }
  return result;
}
export function termDateInYear(term: number, year: number): number | null {
  return termsInYear(year).find((x) => x.term === term)?.date ?? null;
}
/** 若当天恰好交节，返回该节气 */
export function termStartingOn(dayMs: number): number | null {
  const start = startOfDay(dayMs);
  const lo = minutesSince1900(start);
  const hi = minutesSince1900(start + DAY_MS);
  const pos = firstIndexAtOrAfter(lo);
  if (pos < termVals.length && termVals[pos] < hi) return TERM_INDEX[pos];
  return null;
}

// ───────────── 农历 ─────────────

const LUNAR_MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];
const LUNAR_DAY_TENS = ['初', '十', '廿', '三'];
const LUNAR_DAY_UNITS = ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function lunarMonthName(l: LunarDate): string {
  return (l.isLeapMonth ? '闰' : '') + LUNAR_MONTH_NAMES[l.month - 1];
}
export function lunarDayName(day: number): string {
  if (day === 10) return '初十';
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  return LUNAR_DAY_TENS[Math.floor(day / 10)] + LUNAR_DAY_UNITS[day % 10];
}
export function lunarDisplayName(l: LunarDate): string {
  return lunarMonthName(l) + lunarDayName(l.day);
}
export function lunarZodiac(year: number): string {
  return ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'][((year - 4) % 12 + 12) % 12];
}

export function lunarMonthLengths(lunarYear: number): number[] {
  if (lunarYear < LUNAR_FIRST_YEAR || lunarYear > LUNAR_LAST_YEAR) return [];
  const offset = lunarYear - LUNAR_FIRST_YEAR;
  const leap = LUNAR_LEAP_MONTH[offset];
  const bits = LUNAR_MONTH_BITS[offset];
  const count = leap === 0 ? 12 : 13;
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(((bits >> (12 - i)) & 1) === 1 ? 30 : 29);
  return out;
}
export function lunarLeapMonth(lunarYear: number): number {
  if (lunarYear < LUNAR_FIRST_YEAR || lunarYear > LUNAR_LAST_YEAR) return 0;
  return LUNAR_LEAP_MONTH[lunarYear - LUNAR_FIRST_YEAR];
}
export function lunarNewYearOrdinal(lunarYear: number): number {
  if (lunarYear < LUNAR_FIRST_YEAR || lunarYear > LUNAR_LAST_YEAR) return -Infinity;
  return LUNAR_NEW_YEAR_ORDINAL[lunarYear - LUNAR_FIRST_YEAR];
}
export function lunarDaysInMonth(lunarYear: number, month: number, isLeapMonth: boolean): number {
  const lengths = lunarMonthLengths(lunarYear);
  if (lengths.length === 0 || month < 1 || month > 12) return 0;
  const leap = lunarLeapMonth(lunarYear);
  if (isLeapMonth) {
    if (leap !== month) return 0;
    return lengths[leap];
  }
  const shift = leap !== 0 && leap < month ? 1 : 0;
  if (month - 1 + shift >= lengths.length) return 0;
  return lengths[month - 1 + shift];
}
export function lunarDateFromOrdinal(ordinal: number): LunarDate | null {
  if (ordinal < lunarNewYearOrdinal(LUNAR_FIRST_YEAR) || ordinal >= lunarNewYearOrdinal(LUNAR_LAST_YEAR) + 400) return null;
  let lo = LUNAR_FIRST_YEAR, hi = LUNAR_LAST_YEAR;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lunarNewYearOrdinal(mid) <= ordinal) lo = mid; else hi = mid - 1;
  }
  const lunarYear = lo;
  let remaining = ordinal - lunarNewYearOrdinal(lunarYear);
  const leap = lunarLeapMonth(lunarYear);
  const lengths = lunarMonthLengths(lunarYear);
  if (lengths.length === 0) return null;
  let index = 0;
  for (let m = 1; m <= 12; m++) {
    const length = lengths[index];
    if (remaining < length) return { year: lunarYear, month: m, day: remaining + 1, isLeapMonth: false };
    remaining -= length;
    index += 1;
    if (leap === m && index < lengths.length) {
      const leapLength = lengths[index];
      if (remaining < leapLength) return { year: lunarYear, month: m, day: remaining + 1, isLeapMonth: true };
      remaining -= leapLength;
      index += 1;
    }
  }
  return null;
}
export function lunarDateOf(ms: number): LunarDate | null {
  return lunarDateFromOrdinal(dayOrdinal(ms));
}
export function lunarOrdinal(lunarYear: number, month: number, day: number, isLeapMonth: boolean): number | null {
  if (lunarYear < LUNAR_FIRST_YEAR || lunarYear > LUNAR_LAST_YEAR) return null;
  const leap = lunarLeapMonth(lunarYear);
  const lengths = lunarMonthLengths(lunarYear);
  if (lengths.length === 0 || month < 1 || month > 12 || day < 1 || day > 30) return null;
  if (isLeapMonth && leap !== month) return null;
  let offset = 0, index = 0;
  for (let m = 1; m <= 12; m++) {
    if (m === month && !isLeapMonth) {
      if (day > lengths[index]) return null;
      return lunarNewYearOrdinal(lunarYear) + offset + day - 1;
    }
    offset += lengths[index];
    index += 1;
    if (leap === m && index < lengths.length) {
      if (m === month && isLeapMonth) {
        if (day > lengths[index]) return null;
        return lunarNewYearOrdinal(lunarYear) + offset + day - 1;
      }
      offset += lengths[index];
      index += 1;
    }
  }
  return null;
}
export function lunarSolarDate(lunarYear: number, month: number, day: number, isLeapMonth: boolean, hour: number, minute: number): number | null {
  const ord = lunarOrdinal(lunarYear, month, day, isLeapMonth);
  if (ord === null) return null;
  const civil = civilFromOrdinal(ord);
  return dateBJ(civil.year, civil.month, civil.day, hour, minute);
}

/** 农历录入的求解：闰月夹紧、月末夹紧、越界返回 null */
export function resolveLunarInput(
  year: number, month: number, day: number, isLeapMonth: boolean,
  hour: number, minute: number, minDate: number, maxDate: number,
): number | null {
  const leapValid = isLeapMonth && lunarLeapMonth(year) === month;
  const maxDay = lunarDaysInMonth(year, month, leapValid);
  if (maxDay <= 0) return null;
  const safeDay = Math.min(Math.max(1, day), maxDay);
  const date = lunarSolarDate(year, month, safeDay, leapValid, hour, minute);
  if (date === null) return null;
  if (date < minDate || date > maxDate) return null;
  return date;
}

// ───────────── 干支历 ─────────────

export function yearGanzhi(forMs: number): number | null {
  const civilYear = bjParts(forMs).year;
  let effectiveYear = civilYear;
  const liChun = termDateInYear(3, civilYear); // 3 = 立春
  if (liChun !== null && forMs < liChun) effectiveYear -= 1;
  if (effectiveYear < 1900 || effectiveYear > 2100) return null;
  return gzIndex(effectiveYear - 4);
}

export function monthGanzhi(forMs: number, yearGan: number): number | null {
  const jie = latestJie(forMs);
  if (!jie) return null;
  const branch = termMonthBranch(jie.term);
  if (branch === null) return null;
  const offset = (branch - 2 + 12) % 12;
  const yinGan = (yearGan * 2 + 2) % 10;
  const gan = (yinGan + offset) % 10;
  return makeGZ(gan, branch);
}

export function hourGanzhi(hour: number, _minute: number, dayGan: number): number {
  const h = Math.max(0, Math.min(23, hour));
  const branchIndex = Math.floor((h + 1) / 2) % 12;
  const ziGan = (dayGan % 5) * 2;
  const gan = (ziGan + branchIndex) % 10;
  return makeGZ(gan, branchIndex)!;
}

export function ganzhiDay(forMs: number, ziHourStartsNewDay = true): GanzhiDay | null {
  const ordinal = dayOrdinal(forMs);
  const hour = bjParts(forMs).hour;
  const lunar = lunarDateFromOrdinal(ordinal);
  const yGz = yearGanzhi(forMs);
  if (!lunar || yGz === null) return null;
  const mGz = monthGanzhi(forMs, yGz % 10);
  const latest = latestTerm(forMs);
  if (mGz === null || !latest) return null;
  const dayIndex = gzIndex(ordinal - 10957 + 54);
  const dayGZ = gzIndex(ziHourStartsNewDay && hour >= 23 ? dayIndex + 1 : dayIndex);
  return {
    date: forMs,
    year: yGz,
    month: mGz,
    day: dayGZ,
    lunar,
    currentTerm: latest.term,
    termToday: termStartingOn(forMs),
    nextTerm: nextTerm(forMs),
  };
}

// ───────────── 时辰交界 ─────────────

export const HOUR_BOUNDARIES = Array.from({ length: 12 }, (_, i) => (i * 2 + 1) * 60); // 60,180…1380

export interface HourAlert { current: number; neighbour: number; minutesToEdge: number }

export function hourBoundaryAlert(forMs: number, tolerance = 15): HourAlert | null {
  const p = bjParts(forMs);
  const minutesOfDay = p.hour * 60 + p.minute;
  let nearest = HOUR_BOUNDARIES[0];
  for (const b of HOUR_BOUNDARIES) if (Math.abs(b - minutesOfDay) < Math.abs(nearest - minutesOfDay)) nearest = b;
  const gap = Math.abs(nearest - minutesOfDay);
  if (gap > tolerance) return null;
  const currentIndex = Math.floor((p.hour + 1) / 2) % 12;
  const goesForward = nearest > minutesOfDay;
  const neighbourIndex = goesForward ? (currentIndex + 1) % 12 : (currentIndex + 11) % 12;
  return { current: currentIndex, neighbour: neighbourIndex, minutesToEdge: gap };
}

export function hourAlertText(a: HourAlert): string {
  if (a.minutesToEdge === 0) return `正落在${'子丑寅卯辰巳午未申酉戌亥'[a.current]}时交界`;
  return `距${'子丑寅卯辰巳午未申酉戌亥'[a.neighbour]}时还差 ${a.minutesToEdge} 分钟`;
}

export function representativeHourDate(nearMs: number): number {
  const p = bjParts(nearMs);
  const minutesOfDay = p.hour * 60 + p.minute;
  let nearest = HOUR_BOUNDARIES[0];
  for (const b of HOUR_BOUNDARIES) if (Math.abs(b - minutesOfDay) < Math.abs(nearest - minutesOfDay)) nearest = b;
  const target = nearest > minutesOfDay ? nearest + 60 : nearest - 60;
  const wrapped = ((target % 1440) + 1440) % 1440;
  return dateBJ(p.year, p.month, p.day, Math.floor(wrapped / 60), wrapped % 60);
}

export { TERM_FIRST_YEAR, TERM_LAST_YEAR, LUNAR_FIRST_YEAR, LUNAR_LAST_YEAR };

// 供其它模块直接取「某天正午」等便利函数
export function noonOf(ms: number): number {
  return startOfDay(ms) + 12 * 3600 * 1000;
}

// 避免未使用告警：zhiPrimaryStem 在别处可能用到
void zhiPrimaryStem;
void zhiHidden;
