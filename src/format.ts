// 文本与时间格式化
import { bjParts, dateBJ } from './core/calendar';

export const pad2 = (n: number): string => (n < 10 ? '0' + n : '' + n);

export function monthDay(ms: number): string {
  const p = bjParts(ms);
  return `${p.month}/${p.day}`;
}
export function monthDayCN(ms: number): string {
  const p = bjParts(ms);
  return `${p.month}月${p.day}日`;
}
export function fullDay(ms: number): string {
  const p = bjParts(ms);
  return `${p.year} 年 ${p.month} 月 ${p.day} 日`;
}
export function weekday(ms: number): string {
  const p = bjParts(ms);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d];
}
export function dateTime(ms: number): string {
  const p = bjParts(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}`;
}
export function countdown(to: number, from: number): string {
  const seconds = (to - from) / 1000;
  if (seconds <= 0) return '已过';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds - days * 86400) / 3600);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  const minutes = Math.floor((seconds - hours * 3600) / 60);
  return `${hours} 小时 ${minutes} 分`;
}
export function clockDate(input: { year: number; month: number; day: number; hour: number; minute: number }): number {
  return dateBJ(input.year, input.month, input.day, input.hour, input.minute);
}
