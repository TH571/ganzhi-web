import React, { useMemo, useState } from 'react';
import type { GanzhiModel } from '../model';
import type { Gender } from '../core/types';
import { gzHanzi } from '../core/types';
import { buildChart } from '../core/chart';
import {
  bjParts, dateBJ, lunarDateOf, lunarDaysInMonth, lunarLeapMonth, lunarMonthName, lunarZodiac,
  resolveLunarInput, lunarDateFromOrdinal, lunarNewYearOrdinal, dayOrdinal,
} from '../core/calendar';
import { dateTime, pad2 } from '../format';

const PRESETS: { name: string; longitude: number }[] = [
  { name: '北京', longitude: 116.41 }, { name: '上海', longitude: 121.47 }, { name: '广州', longitude: 113.26 },
  { name: '深圳', longitude: 114.06 }, { name: '成都', longitude: 104.07 }, { name: '重庆', longitude: 106.55 },
  { name: '西安', longitude: 108.94 }, { name: '武汉', longitude: 114.30 }, { name: '杭州', longitude: 120.16 },
  { name: '南京', longitude: 118.80 }, { name: '天津', longitude: 117.20 }, { name: '沈阳', longitude: 123.43 },
  { name: '哈尔滨', longitude: 126.53 }, { name: '济南', longitude: 117.00 }, { name: '郑州', longitude: 113.62 },
  { name: '长沙', longitude: 112.94 }, { name: '福州', longitude: 119.30 }, { name: '昆明', longitude: 102.83 },
  { name: '贵阳', longitude: 106.63 }, { name: '兰州', longitude: 103.83 }, { name: '西宁', longitude: 101.78 },
  { name: '银川', longitude: 106.23 }, { name: '呼和浩特', longitude: 111.75 }, { name: '乌鲁木齐', longitude: 87.62 },
  { name: '拉萨', longitude: 91.11 }, { name: '香港', longitude: 114.17 }, { name: '澳门', longitude: 113.55 },
  { name: '台北', longitude: 121.51 },
];

export function SetupSheet({ model, mode, onClose }: { model: GanzhiModel; mode: 'new' | 'edit'; onClose: () => void }) {
  const active = model.activeProfile;
  const isCreating = mode === 'new' || !active;
  const initBirth = !isCreating && active ? active.birth : null;

  const [name, setName] = useState(!isCreating && active ? active.name : '');
  const [year, setYear] = useState(initBirth?.year ?? 1990);
  const [month, setMonth] = useState(initBirth?.month ?? 6);
  const [day, setDay] = useState(initBirth?.day ?? 15);
  const [hour, setHour] = useState(initBirth?.hour ?? 12);
  const [minute, setMinute] = useState(initBirth?.minute ?? 0);
  const [gender, setGender] = useState<Gender>(initBirth?.gender ?? '男');
  const [calendarMode, setCalendarMode] = useState<'solar' | 'lunar'>('solar');
  const [placeIndex, setPlaceIndex] = useState<number>(() => {
    if (!initBirth) return 0;
    if (initBirth.longitude == null) return -1;
    let best = 0, bestDiff = Infinity;
    PRESETS.forEach((p, i) => { const d = Math.abs(p.longitude - initBirth.longitude!); if (d < bestDiff) { bestDiff = d; best = i; } });
    return best;
  });
  const [usesTrueSolar, setUsesTrueSolar] = useState(initBirth?.usesTrueSolarTime ?? true);
  const [adjustsDST, setAdjustsDST] = useState(initBirth?.adjustsForDaylightSaving ?? true);
  const [ziNewDay, setZiNewDay] = useState(initBirth?.ziHourStartsNewDay ?? true);

  const maxDate = Date.now();
  const minDate = dateBJ(1901, 1, 1);
  const ms = dateBJ(year, month, day, hour, minute);

  const place = placeIndex >= 0 ? PRESETS[placeIndex] : null;
  const candidate = useMemo(() => ({
    year, month, day, hour, minute, gender,
    longitude: place ? place.longitude : null,
    usesTrueSolarTime: usesTrueSolar && place !== null,
    adjustsForDaylightSaving: adjustsDST,
    ziHourStartsNewDay: ziNewDay,
  }), [year, month, day, hour, minute, gender, place, usesTrueSolar, adjustsDST, ziNewDay]);

  const preview = useMemo(() => buildChart(candidate), [candidate]);

  const daysInSolarMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const setSolarDate = (y: number, m: number, d: number) => {
    const dd = Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate());
    setYear(y); setMonth(m); setDay(dd);
  };
  const clampDay = (y: number, m: number, d: number): number => Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate());
  void daysInSolarMonth; void clampDay;

  const lunar = lunarDateOf(ms) ?? { year: 1990, month: 1, day: 1, isLeapMonth: false };
  const thisYear = bjParts(Date.now()).year;
  const lunarYears: number[] = [];
  for (let y = 1901; y <= thisYear; y++) lunarYears.push(y);
  const lunarMonths: { month: number; isLeap: boolean }[] = [];
  for (let m = 1; m <= 12; m++) {
    lunarMonths.push({ month: m, isLeap: false });
    if (lunarLeapMonth(lunar.year) === m) lunarMonths.push({ month: m, isLeap: true });
  }
  const lunarMaxDay = Math.max(1, lunarDaysInMonth(lunar.year, lunar.month, lunar.isLeapMonth));
  const applyLunar = (y: number, m: number, d: number, isLeap: boolean) => {
    const next = resolveLunarInput(y, m, d, isLeap, hour, minute, minDate, maxDate);
    if (next === null) return;
    const c = bjParts(next);
    setYear(c.year); setMonth(c.month); setDay(c.day); setHour(c.hour); setMinute(c.minute);
  };

  const effectiveName = name.trim() || `${month}月${day}日`;
  const save = () => {
    if (!preview) return;
    if (isCreating) model.addProfile(effectiveName, candidate);
    else if (active) model.updateProfile(active.id, effectiveName, candidate);
    onClose();
  };
  const remove = () => {
    if (active) { model.deleteProfile(active.id); onClose(); }
  };

  return (
    <div className="sheet-mask" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="btn ghost" style={{ border: 'none', padding: 4, color: 'var(--sub)' }} onClick={onClose}>取消</button>
          <div className="sheet-title">{isCreating ? '新建档案' : '编辑档案'}</div>
          <button className="btn ghost" style={{ border: 'none', padding: 4, color: 'var(--cinnabar)', fontWeight: 600 }} disabled={!preview} onClick={save}>保存</button>
        </div>
        <div className="sheet-body">
          <div className="form-group">
            <input className="input full" placeholder="名字（如：我、妈妈、小满）" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="form-group-footer">{isCreating ? '留空会按出生日期自动命名（如「5月22日」），之后可以再改。' : '只改名字不会影响排盘结果。'}</div>
          </div>

          <div className="form-group">
            <div className="form-group-title">出生信息</div>
            <div className="segmented">
              <button className={calendarMode === 'solar' ? 'on' : ''} onClick={() => setCalendarMode('solar')}>公历</button>
              <button className={calendarMode === 'lunar' ? 'on' : ''} onClick={() => setCalendarMode('lunar')}>农历</button>
            </div>
            {calendarMode === 'solar' ? (
              <>
                <div className="field-row">
                  <span className="field-label">日期</span>
                  <input className="input" type="date" min="1901-01-01" max="2099-12-31"
                    value={`${year}-${pad2(month)}-${pad2(day)}`}
                    onChange={(e) => { const v = e.target.value; if (v) setSolarDate(Number(v.slice(0, 4)), Number(v.slice(5, 7)), Number(v.slice(8, 10))); }} />
                </div>
                <div className="field-row">
                  <span className="field-label">时刻</span>
                  <input className="input" type="time"
                    value={`${pad2(hour)}:${pad2(minute)}`}
                    onChange={(e) => { const v = e.target.value; if (!v) return; setHour(Number(v.slice(0, 2))); setMinute(Number(v.slice(3, 5))); }} />
                </div>
              </>
            ) : (
              <>
                <div className="triple">
                  <select className="select" value={lunar.year} onChange={(e) => applyLunar(Number(e.target.value), lunar.month, lunar.day, lunar.isLeapMonth)}>
                    {lunarYears.map((y) => <option key={y} value={y}>{y} 年</option>)}
                  </select>
                  <select className="select" value={`${lunar.month}-${lunar.isLeapMonth ? 1 : 0}`}
                    onChange={(e) => { const [m, l] = e.target.value.split('-').map(Number); applyLunar(lunar.year, m, lunar.day, l === 1); }}>
                    {lunarMonths.map((o) => {
                      let n = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'][o.month - 1];
                      if (o.isLeap) n = '闰' + n;
                      return <option key={`${o.month}-${o.isLeap}`} value={`${o.month}-${o.isLeap ? 1 : 0}`}>{n}</option>;
                    })}
                  </select>
                  <select className="select" value={lunar.day} onChange={(e) => applyLunar(lunar.year, lunar.month, Number(e.target.value), lunar.isLeapMonth)}>
                    {Array.from({ length: lunarMaxDay }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>{lunarDay(d)}</option>
                    ))}
                  </select>
                </div>
                <div className="field-row">
                  <span className="field-label">时刻</span>
                  <input className="input" type="time"
                    value={`${pad2(hour)}:${pad2(minute)}`}
                    onChange={(e) => { const v = e.target.value; if (!v) return; setHour(Number(v.slice(0, 2))); setMinute(Number(v.slice(3, 5))); }} />
                </div>
                <div className="form-group-footer">对应公历 {year} 年 {month} 月 {day} 日 · {lunarZodiac(lunar.year)}年　{lunarMonthName(lunar)}{lunarDay(lunar.day)}</div>
              </>
            )}
            <div className="field-row">
              <span className="field-label">性别</span>
              <div className="segmented" style={{ width: 150 }}>
                {(['男', '女'] as Gender[]).map((g) => (
                  <button key={g} className={gender === g ? 'on' : ''} onClick={() => setGender(g)}>{g}</button>
                ))}
              </div>
            </div>
            <div className="form-group-footer">按北京时间的钟表时间填写，夏令时会在下方自动处理。</div>
          </div>

          <div className="form-group">
            <div className="form-group-title">出生地</div>
            <select className="select full" value={placeIndex}
              onChange={(e) => setPlaceIndex(Number(e.target.value))}>
              <option value={-1}>不修正（按北京时间）</option>
              {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}（{p.longitude}°E）</option>)}
            </select>
            <div className="form-group-footer">经度每差 1°，真太阳时差 4 分钟。乌鲁木齐与北京时间相差近 2 小时，会直接改变时柱。</div>
          </div>

          <div className="form-group">
            <div className="form-group-title">排盘口径</div>
            <div className="field-row">
              <span>按真太阳时排盘</span>
              <label className="switch"><input type="checkbox" checked={usesTrueSolar} disabled={place === null} onChange={(e) => setUsesTrueSolar(e.target.checked)} /><span /></label>
            </div>
            <div className="field-row">
              <span>自动扣减 1986–1991 年夏令时</span>
              <label className="switch"><input type="checkbox" checked={adjustsDST} onChange={(e) => setAdjustsDST(e.target.checked)} /><span /></label>
            </div>
            <div className="field-row">
              <span>23:00 起算子时换日</span>
              <label className="switch"><input type="checkbox" checked={ziNewDay} onChange={(e) => setZiNewDay(e.target.checked)} /><span /></label>
            </div>
            <div className="form-group-footer">流派不同结论会差一柱。若你习惯用某位老师的排法，可以在这里对齐。</div>
          </div>

          <div className="form-group">
            <div className="form-group-title">排盘预览</div>
            {preview ? (
              <>
                <div className="preview-pillars">
                  {preview.pillars.map((p) => (
                    <div key={p.position}>
                      <div className="caption muted">{p.position[0]}</div>
                      <div className="gz">{gzHanzi(p.gz)}</div>
                    </div>
                  ))}
                </div>
                <div className="preview-meta">
                  <span>农历</span>
                  <span>{preview.lunar.year} 年 {lunarMonthName(preview.lunar)}{lunarDay(preview.lunar.day)}</span>
                </div>
                {preview.trueSolarOffsetMinutes !== 0 && (
                  <div className="preview-meta">
                    <span>真太阳时</span>
                    <span>{dateTime(preview.effectiveDate)}（{preview.trueSolarOffsetMinutes >= 0 ? '+' : ''}{Math.round(preview.trueSolarOffsetMinutes)} 分）</span>
                  </div>
                )}
              </>
            ) : <div className="muted">该日期超出可计算范围（1900–2100）</div>}
          </div>

          {!isCreating && active && (
            <button className="btn danger block" onClick={() => {
              if (window.confirm(`删除「${active.name.trim() || '未命名'}」？这份档案的生辰会一并删除，无法恢复。`)) remove();
            }}>删除这份档案</button>
          )}
        </div>
      </div>
    </div>
  );
}

function lunarDay(d: number): string {
  if (d === 10) return '初十';
  if (d === 20) return '二十';
  if (d === 30) return '三十';
  return ['初', '十', '廿', '三'][Math.floor(d / 10)] + ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九'][d % 10];
}

void dayOrdinal; void lunarDateFromOrdinal; void lunarNewYearOrdinal;
