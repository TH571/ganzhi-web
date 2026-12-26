import React, { useMemo, useState } from 'react';
import type { GanzhiModel } from '../model';
import { addDays, bjParts, dateBJ, ganzhiDay, hourGanzhi, noonOf, startOfDay, termName } from '../core/calendar';
import { gzGan, gzHanzi } from '../core/types';
import { DayReportSections } from './DayReportSections';
import { TopBar } from './common';
import { monthDay, monthDayCN, pad2, weekday } from '../format';

export function TodayView({ model, onOpenDay, onOpenSetup, onOpenProfiles, onOpenAuth, onToggleTheme }: {
  model: GanzhiModel;
  onOpenDay: (noon: number) => void;
  onOpenSetup: (mode: 'new' | 'edit') => void;
  onOpenProfiles: () => void;
  onOpenAuth: () => void;
  onToggleTheme: () => void;
}) {
  const [dayOffset, setDayOffset] = useState(0);
  const [showPicker, setShowPicker] = useState(false);
  const todayStart = startOfDay(model.now);
  const viewingDate = addDays(todayStart, dayOffset);
  const isViewingToday = dayOffset === 0;
  const viewingNoon = noonOf(viewingDate);
  const report = model.reportFor(viewingNoon);

  const hourPillar = useMemo(() => {
    if (!isViewingToday || !model.todayReport) return null;
    const p = bjParts(model.now);
    return hourGanzhi(p.hour, p.minute, gzGan(model.todayReport.ganzhi.day));
  }, [isViewingToday, model.now, model.todayReport]);

  const weekAhead = useMemo(() => {
    const out: { date: number; noon: number; report: NonNullable<ReturnType<GanzhiModel['reportFor']>> }[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = addDays(todayStart, i);
      const n = noonOf(d);
      const rep = model.reportFor(n);
      if (rep) out.push({ date: d, noon: n, report: rep });
    }
    return out;
  }, [model, todayStart]);

  const goToDate = (ms: number) => {
    const target = startOfDay(ms);
    setDayOffset(Math.round((target - todayStart) / 86400000));
  };

  return (
    <div className="page">
      <TopBar
        title={isViewingToday ? '今日' : monthDayCN(viewingDate)}
        left={(
          <>
            <button className="icon-btn accent" onClick={onToggleTheme} aria-label="切换深浅色">◐</button>
          </>
        )}
        right={(
          <button className={model.activeProfile ? 'avatar' : 'icon-btn accent'} onClick={() => {
            if (!model.birth) onOpenSetup('new'); else onOpenProfiles();
          }} aria-label={model.activeProfile ? `当前档案：${model.activeProfile.name}` : '录入生辰'}>
            {model.activeProfile ? model.activeProfile.name.trim().charAt(0).toUpperCase() || '?' : '＋'}
          </button>
        )}
      />

      <div className="stack">
        <div
          className="datebar"
          onTouchStart={(e) => { (e.currentTarget as HTMLDivElement).dataset.tx = String(e.touches[0].clientX); }}
          onTouchEnd={(e) => {
            const tx = Number((e.currentTarget as HTMLDivElement).dataset.tx || 0);
            const dx = e.changedTouches[0].clientX - tx;
            if (dx < -40) setDayOffset((v) => v + 1);
            else if (dx > 40) setDayOffset((v) => v - 1);
          }}
        >
          <button onClick={() => setDayOffset((v) => v - 1)} aria-label="前一天">‹</button>
          <button className="datebar-center" onClick={() => setShowPicker(true)}>
            <div className="datebar-main">
              <span>{monthDay(viewingDate)}</span>
              {isViewingToday && <span className="today-pill">今天</span>}
            </div>
            <div className="datebar-sub">
              {report ? `${gzHanzi(report.ganzhi.day)}日 · ${lunarText(report.ganzhi.lunar)}` : ' '}
            </div>
          </button>
          <button onClick={() => setDayOffset((v) => v + 1)} aria-label="后一天">›</button>
        </div>

        {!model.birth ? (
          <div className="card">
            <div className="empty">
              <div className="big">☯</div>
              <h3>先录入生辰，才有今日的报告</h3>
              <p>只需要一次。登录账号后档案会自动保存，换设备或清缓存也不用重新录入。</p>
              <button className="btn primary" onClick={() => onOpenSetup('new')}>录入生辰</button>
              {!model.auth.email && (
                <button className="btn ghost" style={{ border: 'none', color: 'var(--cinnabar)' }} onClick={onOpenAuth}>已有账号？登录恢复档案</button>
              )}
            </div>
          </div>
        ) : report ? (
          <>
            <DayReportSections report={report} referenceDate={isViewingToday ? model.now : viewingNoon} isToday={isViewingToday} hourPillar={hourPillar} />
            <div className="card">
              <div className="card-header">
                <span className="card-title">未来七日</span>
                <span className="card-trailing">点开看当日详情</span>
              </div>
              {weekAhead.map((item) => (
                <button className="week-row" key={item.noon} onClick={() => onOpenDay(item.noon)}>
                  <span className="week-bar bg-tone-" style={{ background: `var(--tone-${toneKey(item.report.tone)})` }} />
                  <span>
                    <div className="week-date mono">{monthDay(item.date)}</div>
                    <div className="week-wd">{weekday(item.date)}</div>
                  </span>
                  <span className="week-gz">{gzHanzi(item.report.ganzhi.day)}</span>
                  <span className="caption tone-var" style={{ color: `var(--tone-${toneKey(item.report.tone)})` }}>{item.report.tone}</span>
                  <span className="week-jc">{['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'][item.report.jianChu]}</span>
                  <span className="chev">›</span>
                </button>
              ))}
              <div className="micro muted" style={{ marginTop: 4 }}>干支 · 基调 · 建除十二神</div>
            </div>
          </>
        ) : (
          <div className="card"><div className="empty"><h3>该日期超出可计算范围（1900–2100）</h3></div></div>
        )}
        <div className="disclaimer">依据节气与干支历推算，仅供参考与文化研究之用。</div>
      </div>

      {showPicker && (
        <div className="sheet-mask" onClick={() => setShowPicker(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <button className="icon-btn" onClick={() => setShowPicker(false)}>✕</button>
              <div className="sheet-title">选择日期</div>
              <button className="btn ghost" style={{ border: 'none', padding: 6, color: 'var(--cinnabar)' }} onClick={() => setShowPicker(false)}>完成</button>
            </div>
            <div className="sheet-body">
              <input
                className="input full" type="date" style={{ fontSize: 18, padding: '12px 14px' }}
                min="1901-01-01" max="2099-12-31"
                value={dateToInputValue(viewingDate)}
                onChange={(e) => { const v = e.target.value; if (v) goToDate(dateBJ(Number(v.slice(0, 4)), Number(v.slice(5, 7)), Number(v.slice(8, 10)))); }}
              />
              <button className="btn" onClick={() => { setDayOffset(0); setShowPicker(false); }}>回到今天</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function dateToInputValue(ms: number): string {
  const p = bjParts(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}
function toneKey(t: string): string {
  return ({ 大顺: 'great', 顺势: 'smooth', 平稳: 'steady', 起伏: 'tense', 收敛: 'clash' } as Record<string, string>)[t] ?? 'steady';
}
function lunarText(l: { month: number; day: number; isLeapMonth: boolean }): string {
  const mn = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'][l.month - 1];
  const d = l.day;
  const dn = d === 10 ? '初十' : d === 20 ? '二十' : d === 30 ? '三十' : ['初', '十', '廿', '三'][Math.floor(d / 10)] + ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九'][d % 10];
  return (l.isLeapMonth ? '闰' : '') + mn + dn;
}
void ganzhiDay; void termName;
