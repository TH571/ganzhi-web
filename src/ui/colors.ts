import type { WuXing } from '../core/types';
import type { DayTone } from '../core/score';

const TONE_KEY: Record<DayTone, string> = { 大顺: 'great', 顺势: 'smooth', 平稳: 'steady', 起伏: 'tense', 收敛: 'clash' };
const EL_KEY: Record<WuXing, string> = { 木: 'mu', 火: 'huo', 土: 'tu', 金: 'jin', 水: 'shui' };

export const toneVar = (t: DayTone): string => `var(--tone-${TONE_KEY[t]})`;
export const toneHex = toneVar;
export const elVar = (e: WuXing): string => `var(--el-${EL_KEY[e]})`;
