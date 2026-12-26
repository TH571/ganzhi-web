import React, { useEffect, useState } from 'react';
import { useGanzhiModel } from '../model';
import { addDays, bjParts, noonOf } from '../core/calendar';
import { DayReportSections } from './DayReportSections';
import { TodayView } from './TodayView';
import { ChartView } from './ChartView';
import { PickDayView } from './PickDayView';
import { SetupSheet } from './SetupSheet';
import { ProfileSwitcher } from './ProfileSwitcher';
import { AuthSheet } from './AuthSheet';
import { LuckPhasePage, MonthTrendPage } from './PushPages';
import { TopBar } from './common';
import { monthDay, weekday } from '../format';

type Page = { type: 'day'; noon: number } | { type: 'luck'; index: number } | { type: 'month'; year: number };
type SheetState = { type: 'setup'; mode: 'new' | 'edit' } | { type: 'profiles' } | { type: 'auth'; from?: 'profiles' } | null;

function DayDetailPage({ model, initialNoon, onBack }: { model: ReturnType<typeof useGanzhiModel>; initialNoon: number; onBack: () => void }) {
  const [noon, setNoon] = useState(initialNoon);
  const report = model.reportFor(noon);
  const isToday = bjParts(noon).year === bjParts(model.now).year && dayKey(noon) === dayKey(model.now);
  const title = report ? `${isToday ? '今天 · ' : ''}${monthDay(noon)} ${weekday(noon)}` : '超出范围';
  return (
    <div className="page">
      <TopBar
        title={title}
        left={<button className="icon-btn accent" onClick={onBack}>‹</button>}
        right={(
          <span className="row" style={{ gap: 2 }}>
            <button className="icon-btn accent" onClick={() => setNoon(addDays(noon, -1))} aria-label="前一天">‹</button>
            <button className="icon-btn accent" onClick={() => setNoon(addDays(noon, 1))} aria-label="后一天">›</button>
          </span>
        )}
      />
      <div className="stack">
        {report ? (
          <DayReportSections report={report} referenceDate={noon} isToday={isToday} />
        ) : (
          <div className="card"><div className="empty"><h3>该日期超出可计算范围（1900–2100）</h3></div></div>
        )}
        <div className="disclaimer">依据节气与干支历推算，仅供参考与文化研究之用。</div>
      </div>
    </div>
  );
}

function dayKey(ms: number): string {
  const p = bjParts(ms);
  return `${p.year}-${p.month}-${p.day}`;
}

export function App() {
  const model = useGanzhiModel();
  const [tab, setTab] = useState<0 | 1 | 2>(() => {
    const h = typeof location !== 'undefined' ? location.hash : '';
    if (h.startsWith('#chart')) return 1;
    if (h.startsWith('#pick')) return 2;
    return 0;
  });
  const [pages, setPages] = useState<Page[]>([]);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>(() => {
    try { return (localStorage.getItem('ganzhi.theme') as 'auto' | 'light' | 'dark') || 'auto'; } catch { return 'auto'; }
  });

  useEffect(() => {
    document.title = (tab === 1 ? '四柱' : tab === 2 ? '择日' : '今日') + ' · 干支';
    const h = tab === 1 ? '#chart' : tab === 2 ? '#pick' : '';
    if (typeof history !== 'undefined' && location.hash !== h) {
      history.replaceState(null, '', h || location.pathname + location.search);
    }
  }, [tab]);

  useEffect(() => {
    const onHash = () => {
      const h = location.hash;
      setTab(h.startsWith('#chart') ? 1 : h.startsWith('#pick') ? 2 : 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    try { localStorage.setItem('ganzhi.theme', theme); } catch { /* ignore */ }
  }, [theme]);

  const toggleTheme = () => {
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme((cur) => {
      if (cur === 'auto') return prefersDark ? 'light' : 'dark';
      return cur === 'dark' ? 'light' : 'dark';
    });
  };

  const push = (p: Page) => setPages((s) => [...s, p]);
  const pop = () => setPages((s) => s.slice(0, -1));
  const top = pages[pages.length - 1] ?? null;

  const openSetup = (mode: 'new' | 'edit') => setSheet({ type: 'setup', mode });
  const openDay = (noon: number) => push({ type: 'day', noon: noonOf(noon) });

  let content: React.ReactNode;
  if (top) {
    if (top.type === 'day') {
      content = <DayDetailPage model={model} initialNoon={top.noon} onBack={pop} />;
    } else if (top.type === 'luck' && model.chart) {
      content = (
        <LuckPhasePage model={model} pillarIndex={top.index} chart={model.chart} onBack={pop}
          onOpenMonth={(year) => push({ type: 'month', year })} />
      );
    } else if (top.type === 'month' && model.chart) {
      content = <MonthTrendPage model={model} year={top.year} chart={model.chart} onBack={pop} />;
    } else {
      content = null;
    }
  } else if (tab === 0) {
    content = <TodayView model={model} onOpenDay={openDay} onOpenSetup={openSetup} onOpenProfiles={() => setSheet({ type: 'profiles' })} onOpenAuth={() => setSheet({ type: 'auth' })} onToggleTheme={toggleTheme} />;
  } else if (tab === 1) {
    content = (
      <ChartView model={model}
        onOpenLuck={(index) => push({ type: 'luck', index })}
        onOpenMonth={(year) => push({ type: 'month', year })}
        onEdit={() => openSetup(model.activeProfile ? 'edit' : 'new')}
        onToggleTheme={toggleTheme} />
    );
  } else {
    content = <PickDayView model={model} onOpenDay={openDay} onOpenSetup={() => openSetup('new')} onToggleTheme={toggleTheme} />;
  }

  return (
    <div className="app">
      {content}
      {!top && (
        <nav className="tabbar">
          <button className={tab === 0 ? 'on' : ''} onClick={() => setTab(0)}><span className="tico">☀</span>今日</button>
          <button className={tab === 1 ? 'on' : ''} onClick={() => setTab(1)}><span className="tico">▦</span>四柱</button>
          <button className={tab === 2 ? 'on' : ''} onClick={() => setTab(2)}><span className="tico">▤</span>择日</button>
        </nav>
      )}
      {sheet?.type === 'setup' && (
        <SetupSheet model={model} mode={sheet.mode} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'profiles' && (
        <ProfileSwitcher
          model={model}
          onClose={() => setSheet(null)}
          onNew={() => setSheet({ type: 'setup', mode: 'new' })}
          onEdit={() => setSheet({ type: 'setup', mode: 'edit' })}
          onOpenAuth={() => setSheet({ type: 'auth', from: 'profiles' })}
        />
      )}
      {sheet?.type === 'auth' && (
        <AuthSheet model={model} onClose={() => setSheet(sheet.from === 'profiles' ? { type: 'profiles' } : null)} />
      )}
    </div>
  );
}
