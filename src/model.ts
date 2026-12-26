// 应用状态：档案、阈值标定缓存、日报告缓存。对应 App/Shared/AppModel.swift
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BaZiChart, BirthInput, Profile } from './core/types';
import { buildChart, luckCycleFor, type LuckCycle } from './core/chart';
import { bjParts, dayOrdinal, startOfDay } from './core/calendar';
import {
  buildDayReport, calibrateAll, CALIBRATED_FALLBACK, TONE_CURRENT, TONE_MONTH14, TONE_TEN_CHAR, TONE_YEAR12,
  type CalibratedSets, type DayReport, type ToneThresholds,
} from './core/score';
import { evaluateDay, type ScoredDay } from './core/dayScore';

const PROFILES_KEY = 'ganzhi.profiles.v1';
const ACTIVE_KEY = 'ganzhi.activeProfileID.v1';
const THRESHOLD_PREFIX = 'ganzhi.toneThresholds.v5.';

export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'p-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
}

function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function saveProfiles(p: Profile[]) {
  try { localStorage.setItem(PROFILES_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}
function loadActiveID(): string | null {
  try { return localStorage.getItem(ACTIVE_KEY); } catch { return null; }
}
function saveActiveID(id: string | null) {
  try { if (id) localStorage.setItem(ACTIVE_KEY, id); else localStorage.removeItem(ACTIVE_KEY); } catch { /* ignore */ }
}

function loadThresholds(key: string): CalibratedSets | null {
  try {
    const raw = localStorage.getItem(THRESHOLD_PREFIX + key);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (obj && obj.sixteen && obj.ten && obj.twelve && obj.fourteen) return obj as CalibratedSets;
    return null;
  } catch { return null; }
}
function saveThresholds(key: string, sets: CalibratedSets) {
  try { localStorage.setItem(THRESHOLD_PREFIX + key, JSON.stringify(sets)); } catch { /* ignore */ }
}

const thresholdsMemory = new Map<string, CalibratedSets>();
const calibrating = new Set<string>();

export type ToneGranularity = 'ten' | 'twelve' | 'fourteen' | 'sixteen';

export interface GanzhiModel {
  now: number;
  profiles: Profile[];
  activeID: string | null;
  activeProfile: Profile | null;
  birth: BirthInput | null;
  chart: BaZiChart | null;
  luck: LuckCycle | null;
  toneSets: CalibratedSets;
  toneThresholds: ToneThresholds;
  calibrated: boolean;
  thresholds: (g: ToneGranularity) => ToneThresholds;
  reportFor: (dateMs: number) => DayReport | null;
  todayReport: DayReport | null;
  scoredDays: (within: number, pastDays?: number) => ScoredDay[];
  switchTo: (id: string) => void;
  addProfile: (name: string, birth: BirthInput) => Profile;
  updateProfile: (id: string, name: string, birth: BirthInput) => void;
  updateActiveBirth: (birth: BirthInput) => void;
  deleteProfile: (id: string) => void;
  refreshNow: () => void;
}

function demoProfiles(): Profile[] {
  const mk = (name: string, year: number, month: number, day: number, hour: number, minute: number, gender: '男' | '女'): Profile => ({
    id: makeId(), name, createdAt: Date.now(),
    birth: { year, month, day, hour, minute, gender, longitude: 120.16, usesTrueSolarTime: true, adjustsForDaylightSaving: true, ziHourStartsNewDay: true },
  });
  return [
    mk('我', 1977, 5, 22, 8, 5, '男'),
    mk('妈妈', 1952, 9, 3, 14, 20, '女'),
    mk('小满', 2015, 6, 1, 6, 40, '女'),
  ];
}

export function useGanzhiModel(): GanzhiModel {
  const [profiles, setProfiles] = useState<Profile[]>(() => {
    const stored = loadProfiles();
    if (stored.length === 0 && typeof location !== 'undefined' && /[?&]demo=1\b/.test(location.search)) {
      const demo = demoProfiles();
      saveProfiles(demo); saveActiveID(demo[0].id);
      return demo;
    }
    return stored;
  });
  const [activeID, setActiveID] = useState<string | null>(() => {
    const stored = loadActiveID();
    const list = loadProfiles();
    if (stored && list.some((p) => p.id === stored)) return stored;
    return list[0]?.id ?? null;
  });
  const [now, setNow] = useState<number>(() => Date.now());
  const [toneSets, setToneSets] = useState<CalibratedSets>(CALIBRATED_FALLBACK);
  const [calibrated, setCalibrated] = useState(false);

  // 每分钟刷新，并监听跨天（整点检查）
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 60_000);
    const onVis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const activeProfile = useMemo(() => profiles.find((p) => p.id === activeID) ?? null, [profiles, activeID]);
  const birth = activeProfile?.birth ?? null;

  const chart = useMemo<BaZiChart | null>(() => (birth ? buildChart(birth) : null), [birth]);
  const luck = useMemo<LuckCycle | null>(() => (chart ? luckCycleFor(chart) : null), [chart]);

  // 阈值标定
  const currentYear = bjParts(now).year;
  const thresholdKey = activeID ? `${activeID}-${currentYear}` : null;
  useEffect(() => {
    setCalibrated(false);
    if (!thresholdKey || !chart || !luck) {
      setToneSets(CALIBRATED_FALLBACK);
      return;
    }
    const cached = thresholdsMemory.get(thresholdKey) ?? loadThresholds(thresholdKey);
    if (cached) {
      thresholdsMemory.set(thresholdKey, cached);
      setToneSets(cached);
      setCalibrated(true);
      return;
    }
    setToneSets(CALIBRATED_FALLBACK);
    if (calibrating.has(thresholdKey)) return;
    calibrating.add(thresholdKey);
    const timer = window.setTimeout(() => {
      try {
        const sets = calibrateAll(chart, luck, currentYear, Date.now());
        if (sets) {
          saveThresholds(thresholdKey, sets);
          thresholdsMemory.set(thresholdKey, sets);
          setToneSets(sets);
          setCalibrated(true);
        }
      } finally {
        calibrating.delete(thresholdKey);
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [thresholdKey, chart, luck, currentYear]);

  const toneThresholds = toneSets.sixteen;

  const reportCache = useRef(new Map<string, DayReport | null>());
  const cacheEpoch = useRef(0);
  useEffect(() => { cacheEpoch.current += 1; reportCache.current.clear(); }, [chart, toneThresholds]);

  const reportFor = useCallback((dateMs: number): DayReport | null => {
    const ordinal = dayOrdinal(dateMs);
    const key = `${ordinal}`;
    if (reportCache.current.has(key)) return reportCache.current.get(key)!;
    const isToday = dayOrdinal(dateMs) === dayOrdinal(Date.now());
    const built = buildDayReport(dateMs, chart, luck, {
      ziHourStartsNewDay: birth?.ziHourStartsNewDay ?? true,
      isToday,
      thresholds: toneThresholds,
    });
    if (reportCache.current.size > 500) reportCache.current.clear();
    reportCache.current.set(key, built);
    return built;
  }, [chart, luck, birth, toneThresholds]);

  const scoredDays = useCallback((within: number, pastDays = 0): ScoredDay[] => {
    if (!chart) return [];
    const start = startOfDay(now);
    const raw: ScoredDay[] = [];
    for (let offset = -pastDays; offset < within; offset++) {
      const date = start + offset * 86400000;
      const noon = date + 12 * 3600 * 1000;
      const rep = reportFor(noon);
      if (!rep) continue;
      raw.push({ date, noon, report: rep, score: evaluateDay(rep) });
    }
    const baselinePool = raw.filter((x) => x.date >= start).map((x) => x.score.score);
    const pool = baselinePool.length > 0 ? baselinePool : raw.map((x) => x.score.score);
    if (pool.length === 0) return [];
    const baseline = Math.min(...pool);
    const normalized = raw.map((x) => ({ ...x, score: { ...x.score, score: x.score.score - baseline } }));
    return normalized.sort((a, b) => (b.score.score !== a.score.score ? b.score.score - a.score.score : a.date - b.date));
  }, [chart, now, reportFor]);

  const todayReport = useMemo(() => reportFor(now), [reportFor, now]);

  const persist = useCallback((list: Profile[], id: string | null) => {
    saveProfiles(list); saveActiveID(id);
  }, []);

  const switchTo = useCallback((id: string) => {
    setActiveID((cur) => {
      if (cur === id) return cur;
      saveActiveID(id);
      return id;
    });
  }, []);

  const addProfile = useCallback((name: string, b: BirthInput) => {
    const p: Profile = { id: makeId(), name, birth: b, createdAt: Date.now() };
    setProfiles((list) => {
      const next = [...list, p];
      saveProfiles(next); saveActiveID(p.id);
      return next;
    });
    setActiveID(p.id);
    return p;
  }, []);

  const updateProfile = useCallback((id: string, name: string, b: BirthInput) => {
    setProfiles((list) => {
      const next = list.map((p) => (p.id === id ? { ...p, name, birth: b } : p));
      saveProfiles(next);
      return next;
    });
  }, []);

  const updateActiveBirth = useCallback((b: BirthInput) => {
    setProfiles((list) => {
      if (!activeID) {
        const p: Profile = { id: makeId(), name: '我', birth: b, createdAt: Date.now() };
        const next = [p];
        saveProfiles(next); saveActiveID(p.id);
        setActiveID(p.id);
        return next;
      }
      const next = list.map((p) => (p.id === activeID ? { ...p, birth: b } : p));
      saveProfiles(next);
      return next;
    });
  }, [activeID]);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((list) => {
      const idx = list.findIndex((p) => p.id === id);
      const remaining = list.filter((p) => p.id !== id);
      let nextActive = activeID;
      if (activeID === id) {
        if (idx >= 0 && idx < remaining.length) nextActive = remaining[idx].id;
        else nextActive = remaining[remaining.length - 1]?.id ?? null;
      }
      saveProfiles(remaining); saveActiveID(nextActive);
      setActiveID(nextActive);
      return remaining;
    });
  }, [activeID]);

  const thresholds = useCallback((g: ToneGranularity): ToneThresholds => {
    switch (g) {
      case 'ten': return toneSets.ten;
      case 'twelve': return toneSets.twelve;
      case 'fourteen': return toneSets.fourteen;
      case 'sixteen': return toneSets.sixteen;
    }
  }, [toneSets]);

  const refreshNow = useCallback(() => setNow(Date.now()), []);

  void persist; void TONE_CURRENT; void TONE_MONTH14; void TONE_TEN_CHAR; void TONE_YEAR12;

  return {
    now, profiles, activeID, activeProfile, birth, chart, luck, toneSets, toneThresholds, calibrated,
    thresholds, reportFor, todayReport, scoredDays, switchTo, addProfile, updateProfile, updateActiveBirth,
    deleteProfile, refreshNow,
  };
}
