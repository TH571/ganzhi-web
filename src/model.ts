// 应用状态：档案、账号与云同步、阈值标定缓存、日报告缓存。对应 App/Shared/AppModel.swift
// 本地 localStorage 始终保存一份缓存；登录后以账号（Vercel Blob）为准，多端登录自动恢复档案。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BaZiChart, BirthInput, Profile } from './core/types';
import { buildChart, luckCycleFor, type LuckCycle } from './core/chart';
import { bjParts, dayOrdinal, startOfDay } from './core/calendar';
import {
  buildDayReport, calibrateAll, CALIBRATED_FALLBACK,
  type CalibratedSets, type DayReport, type ToneThresholds,
} from './core/score';
import { evaluateDay, type ScoredDay } from './core/dayScore';
import { authApi, profilesApi, mergeProfiles, syncSignature, ApiError, apiErrorMessage, type RemoteProfiles } from './sync';

const PROFILES_KEY = 'ganzhi.profiles.v1';
const ACTIVE_KEY = 'ganzhi.activeProfileID.v1';
const SYNC_META_KEY = 'ganzhi.sync.v1';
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

interface SyncMeta { email: string; remoteUpdatedAt: number; dirty: boolean }
function loadSyncMeta(): SyncMeta | null {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<SyncMeta>;
    if (typeof m.email !== 'string') return null;
    return { email: m.email, remoteUpdatedAt: typeof m.remoteUpdatedAt === 'number' ? m.remoteUpdatedAt : 0, dirty: !!m.dirty };
  } catch { return null; }
}
function saveSyncMeta(m: SyncMeta | null) {
  try {
    if (m) localStorage.setItem(SYNC_META_KEY, JSON.stringify(m));
    else localStorage.removeItem(SYNC_META_KEY);
  } catch { /* ignore */ }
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

export interface AuthState {
  /** 当前登录的账号邮箱；null = 未登录（游客模式，仅本机保存） */
  email: string | null;
  /** 启动时是否已完成登录态检查 */
  ready: boolean;
  syncing: boolean;
  lastSyncAt: number | null;
  error: string | null;
}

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
  /** 账号：登录 / 注册 / 退出，以及同步状态 */
  auth: AuthState;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

function demoProfiles(): Profile[] {
  const mk = (name: string, year: number, month: number, day: number, hour: number, minute: number, gender: '男' | '女'): Profile => ({
    id: makeId(), name, createdAt: Date.now(), updatedAt: Date.now(),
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
  const [auth, setAuth] = useState<AuthState>({ email: null, ready: false, syncing: false, lastSyncAt: null, error: null });

  // ─── 同步用的可变引用 ───
  const stateRef = useRef({ profiles, activeID });
  stateRef.current = { profiles, activeID };
  const syncingRef = useRef({
    email: null as string | null,
    remoteUpdatedAt: 0,
    hydrating: false,
    inFlight: false,
    dirty: false,
    timer: 0,
    lastSig: '',
  });

  const applyLocal = useCallback((list: Profile[], id: string | null) => {
    saveProfiles(list); saveActiveID(id);
    stateRef.current = { profiles: list, activeID: id };
    setProfiles(list); setActiveID(id);
  }, []);

  // 把本地改动推到云端
  const pushNow = useCallback(async () => {
    const s = syncingRef.current;
    const email = s.email;
    if (!email || s.hydrating) return;
    if (s.inFlight) { s.dirty = true; return; }
    const { profiles: curProfiles, activeID: curActive } = stateRef.current;
    const sig = syncSignature(curProfiles, curActive);
    if (sig === s.lastSig) return;
    s.inFlight = true;
    setAuth((a) => ({ ...a, syncing: true, error: null }));
    try {
      let attempt = 0;
      for (;;) {
        const snap = stateRef.current;
        const snapSig = syncSignature(snap.profiles, snap.activeID);
        try {
          const res = await profilesApi.put(snap.profiles, snap.activeID, s.remoteUpdatedAt);
          s.remoteUpdatedAt = res.updatedAt;
          s.lastSig = snapSig;
          saveSyncMeta({ email, remoteUpdatedAt: res.updatedAt, dirty: false });
          if (syncSignature(stateRef.current.profiles, stateRef.current.activeID) !== snapSig) {
            // 写入期间本地又改了，稍后再推一次
            s.dirty = true;
          }
          setAuth((a) => ({ ...a, syncing: s.dirty, lastSyncAt: Date.now(), error: s.dirty ? a.error : null }));
          break;
        } catch (e) {
          if (e instanceof ApiError && e.status === 409 && attempt < 2) {
            // 另一台设备先写了：与服务端合并后重试
            attempt += 1;
            const server = e.data as unknown as RemoteProfiles;
            const merged = mergeProfiles(stateRef.current.profiles, server.profiles);
            const keepActive = server.activeId && merged.some((p) => p.id === server.activeId)
              ? server.activeId
              : stateRef.current.activeID && merged.some((p) => p.id === stateRef.current.activeID)
                ? stateRef.current.activeID
                : merged[0]?.id ?? null;
            s.remoteUpdatedAt = server.updatedAt;
            applyLocal(merged, keepActive);
            continue;
          }
          if (e instanceof ApiError && e.status === 401) {
            // 登录态失效：退回未登录，本地档案仍在
            s.email = null;
            saveSyncMeta(null);
            setAuth({ email: null, ready: true, syncing: false, lastSyncAt: null, error: '登录已过期，请重新登录' });
            break;
          }
          setAuth((a) => ({ ...a, syncing: false, error: apiErrorMessage(e) }));
          break;
        }
      }
    } finally {
      s.inFlight = false;
      if (s.dirty && s.email) {
        s.dirty = false;
        window.setTimeout(() => { void pushNow(); }, 800);
      }
    }
  }, [applyLocal]);

  /** 切到某账号：拉取云端档案并与本地合并 */
  const adoptRemote = useCallback(async (email: string) => {
    const s = syncingRef.current;
    s.hydrating = true;
    s.email = email;
    setAuth({ email, ready: true, syncing: true, lastSyncAt: null, error: null });
    try {
      const remote = await profilesApi.get();
      const meta = loadSyncMeta();
      const local = stateRef.current.profiles;
      const localActive = stateRef.current.activeID;
      const sameAccountClean = meta !== null && meta.email === email && remote.updatedAt > 0 && !meta.dirty;
      let list: Profile[];
      let nextActive: string | null;
      let needPush = false;
      if (sameAccountClean) {
        // 本机只是这份账号的缓存且没有未同步改动 → 以云端为准（尊重别的设备上的删除）
        list = remote.profiles;
        nextActive = remote.activeId && list.some((p) => p.id === remote.activeId)
          ? remote.activeId
          : list[0]?.id ?? null;
      } else {
        list = mergeProfiles(local, remote.profiles);
        const remoteEmpty = remote.updatedAt === 0 || remote.profiles.length === 0;
        nextActive = !remoteEmpty && remote.activeId && list.some((p) => p.id === remote.activeId)
          ? remote.activeId
          : localActive && list.some((p) => p.id === localActive)
            ? localActive
            : list[0]?.id ?? null;
        needPush = syncSignature(list, nextActive) !== syncSignature(remote.profiles, remote.activeId);
      }
      s.remoteUpdatedAt = remote.updatedAt;
      s.lastSig = needPush ? '' : syncSignature(list, nextActive);
      applyLocal(list, nextActive);
      saveSyncMeta({ email, remoteUpdatedAt: remote.updatedAt, dirty: needPush });
      s.hydrating = false;
      if (needPush) {
        await pushNow();
      } else {
        setAuth((a) => ({ ...a, syncing: false, lastSyncAt: Date.now(), error: null }));
      }
    } catch (e) {
      s.hydrating = false;
      if (e instanceof ApiError && e.status === 401) {
        s.email = null;
        saveSyncMeta(null);
        setAuth({ email: null, ready: true, syncing: false, lastSyncAt: null, error: '登录已过期，请重新登录' });
      } else {
        setAuth((a) => ({ ...a, syncing: false, error: apiErrorMessage(e) }));
      }
      throw e;
    }
  }, [applyLocal, pushNow]);

  // 启动：恢复登录态
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await authApi.me();
        if (!cancelled) await adoptRemote(me.email);
      } catch {
        if (!cancelled) setAuth((a) => ({ ...a, ready: true }));
      }
    })();
    return () => { cancelled = true; };
    // 仅首次挂载执行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 已登录时，本地档案 / 当前档案变化 → 防抖推送
  useEffect(() => {
    const s = syncingRef.current;
    if (!s.email || s.hydrating) return;
    const sig = syncSignature(profiles, activeID);
    if (sig === s.lastSig) return;
    const meta = loadSyncMeta();
    if (meta && meta.email === s.email) saveSyncMeta({ ...meta, dirty: true });
    window.clearTimeout(s.timer);
    s.timer = window.setTimeout(() => { void pushNow(); }, 600);
    return () => window.clearTimeout(s.timer);
  }, [profiles, activeID, pushNow]);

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

  const switchTo = useCallback((id: string) => {
    setActiveID((cur) => {
      if (cur === id) return cur;
      saveActiveID(id);
      stateRef.current = { ...stateRef.current, activeID: id };
      return id;
    });
  }, []);

  const addProfile = useCallback((name: string, b: BirthInput) => {
    const nowMs = Date.now();
    const p: Profile = { id: makeId(), name, birth: b, createdAt: nowMs, updatedAt: nowMs };
    setProfiles((list) => {
      const next = [...list, p];
      saveProfiles(next); saveActiveID(p.id);
      stateRef.current = { profiles: next, activeID: p.id };
      return next;
    });
    setActiveID(p.id);
    return p;
  }, []);

  const updateProfile = useCallback((id: string, name: string, b: BirthInput) => {
    setProfiles((list) => {
      const next = list.map((p) => (p.id === id ? { ...p, name, birth: b, updatedAt: Date.now() } : p));
      saveProfiles(next);
      return next;
    });
  }, []);

  const updateActiveBirth = useCallback((b: BirthInput) => {
    setProfiles((list) => {
      if (!activeID) {
        const nowMs = Date.now();
        const p: Profile = { id: makeId(), name: '我', birth: b, createdAt: nowMs, updatedAt: nowMs };
        const next = [p];
        saveProfiles(next); saveActiveID(p.id);
        setActiveID(p.id);
        return next;
      }
      const next = list.map((p) => (p.id === activeID ? { ...p, birth: b, updatedAt: Date.now() } : p));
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
      stateRef.current = { profiles: remaining, activeID: nextActive };
      setActiveID(nextActive);
      return remaining;
    });
  }, [activeID]);

  const login = useCallback(async (email: string, password: string) => {
    const r = await authApi.login(email, password);
    await adoptRemote(r.email);
  }, [adoptRemote]);

  const register = useCallback(async (email: string, password: string) => {
    const r = await authApi.register(email, password);
    await adoptRemote(r.email);
  }, [adoptRemote]);

  const logout = useCallback(async () => {
    const s = syncingRef.current;
    window.clearTimeout(s.timer);
    s.email = null; s.remoteUpdatedAt = 0; s.lastSig = ''; s.dirty = false; s.hydrating = false;
    try { await authApi.logout(); } catch { /* 即使请求失败也清掉本机状态 */ }
    saveSyncMeta(null);
    applyLocal([], null);
    setAuth({ email: null, ready: true, syncing: false, lastSyncAt: null, error: null });
  }, [applyLocal]);

  const thresholds = useCallback((g: ToneGranularity): ToneThresholds => {
    switch (g) {
      case 'ten': return toneSets.ten;
      case 'twelve': return toneSets.twelve;
      case 'fourteen': return toneSets.fourteen;
      case 'sixteen': return toneSets.sixteen;
    }
  }, [toneSets]);

  const refreshNow = useCallback(() => setNow(Date.now()), []);

  return {
    now, profiles, activeID, activeProfile, birth, chart, luck, toneSets, toneThresholds, calibrated,
    thresholds, reportFor, todayReport, scoredDays, switchTo, addProfile, updateProfile, updateActiveBirth,
    deleteProfile, refreshNow, auth, login, register, logout,
  };
}
