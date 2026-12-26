import React, { useMemo, useState } from 'react';
import { GAN_HANZI, ZHI_HANZI, gzGan, gzHanzi, gzZhi, type WuXing } from '../core/types';
import {
  jianChuMeaning, jianChuName, layerFocus, layerFocusTitle, layerHiddenFocus, reportConversions,
  reportCycleInvolvedHits, reportCycleInvolvedStemHits, reportDampenedMap, reportNatalInternalHits,
  type DayReport, type ElementSupply, type LayerTenGod,
} from '../core/score';
import { relationInsightText, relationIsHarmonious, stemInsightText, summarizeRelations, type RelationHit, type StemHit } from '../core/relations';
import { tenGodCategory, tenGodHint } from '../core/chart';
import { termName } from '../core/calendar';
import { countdown, fullDay, weekday } from '../format';
import { el, elStrong } from './common';

function SupplyInline({ s }: { s: ElementSupply }) {
  return (
    <div className="supply">
      <div className={s.isExcess ? 'exc' : 'ok'} style={{ fontSize: 12 }}>{s.element}{s.label}</div>
      <div><span className="num">{s.total.toFixed(1)}</span><span className="base"> / {s.natal.toFixed(1)}</span></div>
    </div>
  );
}

export function DayReportSections({ report, referenceDate, isToday, hourPillar }: {
  report: DayReport; referenceDate: number; isToday: boolean; hourPillar?: number | null;
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showRelationDetail, setShowRelationDetail] = useState(false);
  const [selectedLayer, setSelectedLayer] = useState<string>('流日');
  const day = report.ganzhi;
  const dayGan = gzGan(day.day), dayZhi = gzZhi(day.day);

  const vs = report.ganzhi;
  const termLine = vs.termToday !== null
    ? <span style={{ fontSize: 11, color: 'var(--cinnabar)' }}>{isToday ? '今日' : '当日'}交节 · {termName(vs.termToday)}</span>
    : vs.nextTerm
      ? <span className="faint" style={{ fontSize: 11 }}>距{termName(vs.nextTerm.term)} {countdown(vs.nextTerm.date, referenceDate)}</span>
      : null;

  const active = report.layers.find((l) => l.layer === selectedLayer) ?? report.layers.find((l) => l.layer === '流日') ?? report.layers[0];

  const base = useMemo(() => reportNatalInternalHits(report), [report]);
  const today = useMemo(() => reportCycleInvolvedHits(report), [report]);
  const todayStem = useMemo(() => reportCycleInvolvedStemHits(report), [report]);
  const conv = useMemo(() => reportConversions(report), [report]);
  const dampened = useMemo(() => reportDampenedMap(report), [report]);
  const totalRelations = base.length + today.length + todayStem.length;

  return (
    <div className="stack">
      {/* ① 主卡 */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="caption muted">{fullDay(day.date)}</span>
          <span className="caption muted">{weekday(day.date)}</span>
          <span className="grow" />
          <span className="tag">{day.lunar ? `${day.lunar.isLeapMonth ? '闰' : ''}` : ''}{lunarLabel(day)}</span>
        </div>
        <div className="micro muted" style={{ display: 'flex', gap: 8, marginTop: 2 }}>
          <span>{gzHanzi(vs.year)}年</span><span>{gzHanzi(vs.month)}月</span>
        </div>
        <div className="hero-day" style={{ marginTop: 10 }}>
          <span className={`gz-char ${elStrong(elementOfGan(dayGan))}`}>{GAN_HANZI[dayGan]}</span>
          <span className={`gz-char ${elStrong(elementOfZhi(dayZhi))}`}>{ZHI_HANZI[dayZhi]}</span>
          <span className="unit">日</span>
        </div>
        {hourPillar != null && <div className="caption muted" style={{ marginTop: 2 }}>{gzHanzi(hourPillar)}时</div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <span className="tag gray">纳音 {naYinOf(day.day)}</span>
          <span className="grow" />
          {termLine}
        </div>
      </div>

      {/* ② 为什么是这一天 */}
      {report.scoreBreakdown && (() => {
        const b = report.scoreBreakdown;
        const share = (v: number): string | null => (Math.abs(b.total) > 0.5 ? `${Math.round((v / b.total) * 100)}%` : null);
        const row = (name: string, value: number) => (
          <div className="breakdown-row" key={name}>
            <span className="muted">{name}</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <span className={value >= 0 ? 'bd-pos mono' : 'bd-neg mono'}>{value >= 0 ? '+' : ''}{value.toFixed(1)}</span>
              <span className="faint mono" style={{ width: 40, textAlign: 'right' }}>{share(value) ?? ''}</span>
            </span>
          </div>
        );
        return (
          <div className="card">
            <button className="collapse-head" onClick={() => setShowBreakdown((v) => !v)}>
              <span style={{ fontSize: 16, fontWeight: 500 }}>为什么是这一天</span>
              <span className="chev">{showBreakdown ? '▴' : '▾'}</span>
            </button>
            {showBreakdown && (
              <div style={{ marginTop: 8 }}>
                {row('平衡分', b.balanceComponent)}
                {row('冲合加权', b.relationComponent)}
                {row('建除', b.jianChuComponent)}
                {Math.abs(b.hiddenComponent) >= 0.1 && row('藏干暗项', b.hiddenComponent)}
                {b.topRelations.length > 0 && (
                  <>
                    <hr className="divider" />
                    <div className="micro faint" style={{ marginBottom: 4 }}>主要作用</div>
                    {b.topRelations.map((it) => (
                      <div className="expl-box" key={it.id}>
                        <div className="row between">
                          <span className="micro" style={{ fontWeight: 500, color: it.isHelpful ? 'var(--tone-great)' : 'var(--tone-clash)' }}>{it.summary}</span>
                          <span className="micro faint mono">{it.contribution >= 0 ? '+' : ''}{it.contribution.toFixed(1)}</span>
                        </div>
                        {it.meaning && <div className="micro muted" style={{ lineHeight: 1.55 }}>{it.meaning}</div>}
                      </div>
                    ))}
                  </>
                )}
                <div className="micro faint" style={{ marginTop: 6 }}>以上是分数的构成，不是对事情的预判。</div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ③ 基调 */}
      <div className="card tone-card">
        <div className={`tone-bar bg-tone-${report.tone}`} />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span className={`tone-name tone-${report.tone}`}>{report.tone}</span>
          <span className="tone-label">{isToday ? '今日基调' : '当日基调'}</span>
        </div>
        <p style={{ margin: '6px 0 0', lineHeight: 1.7 }}>{report.headline}</p>
      </div>

      {/* ④ 十神 */}
      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <span className="card-title">十神</span>
          <div className="seg">
            {report.layers.map((l) => (
              <button key={l.layer} className={active && active.layer === l.layer ? 'on' : ''} onClick={() => setSelectedLayer(l.layer)}>{l.layer}</button>
            ))}
          </div>
        </div>
        {active ? <LayerSection item={active} /> : <div className="muted">未录入生辰，无法判十神。</div>}
      </div>

      {/* ⑤ 今日格局 */}
      {totalRelations > 0 && (
        <div className="card">
          <button className="collapse-head" onClick={() => setShowRelationDetail((v) => !v)}>
            <span style={{ display: 'flex', alignItems: 'center' }}>
              <span className="card-title">今日格局</span>
              <span className="count-pill">{totalRelations} 条</span>
            </span>
            <span className="chev">{showRelationDetail ? '▴' : '▾'}</span>
          </button>
          {showRelationDetail && (
            <div style={{ marginTop: 12 }}>
              {base.length > 0 && (
                <RelationSection index="①" title="我的底子" subtitle="原局内部的关系，每天都一样，是底色"
                  hits={base} stemHits={[]} dayMaster={report.chart?.dayMaster} dampened={dampened} />
              )}
              {(today.length > 0 || todayStem.length > 0) && (
                <>
                  {base.length > 0 && <hr className="divider" />}
                  <RelationSection index="②" title="今天加进来的" subtitle="运限 8 字与原局、以及它们彼此之间的作用"
                    hits={today} stemHits={todayStem} dayMaster={report.chart?.dayMaster} dampened={dampened} />
                </>
              )}
              {conv && (conv.branches.length > 0 || conv.stems.length > 0) && (
                <>
                  <hr className="divider" />
                  <div>
                    <div className="row between">
                      <span className="caption muted">③　由此产生的变化</span>
                      <span className="mono">{conv.branches.length + conv.stems.length} 字</span>
                    </div>
                    <p className="footnote" style={{ margin: '6px 0' }}>合化不是叠加，是改性质 —— 被合住的字不再发原本的力，而是并入新的一行。</p>
                    <div className="conv-row">
                      <span className="conv-label">被合住</span>
                      <div className="conv-chars">
                        {[...conv.branches.map((b) => ({ ch: ZHI_HANZI[b], e: elementOfZhi(b) })), ...conv.stems.map((s) => ({ ch: GAN_HANZI[s], e: elementOfGan(s) }))]
                          .map((x, i) => <span key={i} className={el(x.e)}>{x.ch}</span>)}
                      </div>
                    </div>
                    <div className="conv-row">
                      <span className="conv-label">转为</span>
                      <div className="conv-chars">
                        {conv.into.map((e) => <span key={e} className={el(e)}>{e}</span>)}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ⑥ 建除 / 空亡 */}
      <div className="card">
        <div className="row between top">
          <span className="minor-title">建除十二神</span>
          <span className="caption muted" style={{ textAlign: 'right', maxWidth: 190, lineHeight: 1.5 }}>{jianChuMeaning(report.jianChu)}</span>
        </div>
        <div className="big-jc">{jianChuName(report.jianChu)}</div>
        <hr className="divider" />
        <div className="row between">
          <span className="row" style={{ gap: 8 }}>
            <span className="minor-title" style={{ fontSize: 16 }}>旬空</span>
            <span style={{ fontWeight: 500 }}>{ZHI_HANZI[report.voidBranches[0]]}{ZHI_HANZI[report.voidBranches[1]]}</span>
          </span>
          {vs.nextTerm && <span className="muted" style={{ fontSize: 13 }}>{termName(vs.nextTerm.term)} · {countdown(vs.nextTerm.date, referenceDate)}</span>}
        </div>
      </div>
    </div>
  );
}

function lunarLabel(day: { lunar: { month: number; day: number; isLeapMonth: boolean } }): string {
  const mn = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'][day.lunar.month - 1];
  const d = day.lunar.day;
  let dn: string;
  if (d === 10) dn = '初十';
  else if (d === 20) dn = '二十';
  else if (d === 30) dn = '三十';
  else dn = ['初', '十', '廿', '三'][Math.floor(d / 10)] + ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九'][d % 10];
  return (day.lunar.isLeapMonth ? '闰' : '') + mn + dn;
}

const GAN_EL: WuXing[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
const ZHI_EL: WuXing[] = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
const elementOfGan = (g: number): WuXing => GAN_EL[g];
const elementOfZhi = (z: number): WuXing => ZHI_EL[z];
function naYinOf(gz: number): string {
  const table = ['海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
    '泉中水', '屋上土', '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木', '壁上土', '金箔金',
    '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'];
  return table[Math.floor(gz / 2)];
}

function LayerSection({ item }: { item: LayerTenGod }) {
  const gan = gzGan(item.gz), zhi = gzZhi(item.gz);
  const gandEl = GAN_EL[gan];
  const hidden = item.hidden;
  const zhiDisplayEl = hidden.length > 0 ? GAN_EL[hidden[0].gan] : ZHI_EL[zhi];
  const hint = tenGodHint(item.stemTenGod, item.stemSupply.isExcess ? 'excess' : item.stemSupply.gap > 2 || item.stemSupply.label === '偏少' || item.stemSupply.label === '极缺' ? 'deficient' : 'balanced');
  const hf = layerHiddenFocus(item);
  return (
    <div>
      <div className="row top between">
        <div className="row" style={{ alignItems: 'baseline', gap: 6 }}>
          <span className={`big-god ${el(gandEl)}`}>{GAN_HANZI[gan]}</span>
          <span className={`big-god ${el(gandEl)}`} style={{ opacity: 0.88 }}>{item.stemTenGod}</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className={`god-cat ${el(gandEl)}`}>{tenGodCategory(item.stemTenGod)}</div>
          <SupplyInline s={item.stemSupply} />
        </div>
      </div>
      <p className="muted" style={{ margin: '8px 0', lineHeight: 1.7 }}>{hint}</p>
      <div className="focus-box">
        <div className="fl">💡 {layerFocusTitle(item.layer, item.isToday)}</div>
        <p>{layerFocus(item)}</p>
        {hf && <p className="muted" style={{ marginTop: 6 }}>{hf}</p>}
      </div>
      <p style={{ lineHeight: 1.7, margin: '8px 0' }}>
        {item.layer}{gzHanzi(item.gz)} · 天干{GAN_HANZI[gan]}（{gandEl}）为你{item.stemTenGod}。十六字合计{gandEl} {item.stemSupply.total.toFixed(1)}（原局 {item.stemSupply.natal.toFixed(1)}，本层 +{item.stemSupply.today.toFixed(2)}），{item.stemSupply.label}。
      </p>
      {hidden.length > 0 && (
        <>
          <hr className="divider" />
          <div className="row between top" style={{ marginBottom: 4 }}>
            <div className="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span className={`big-god ${el(zhiDisplayEl)}`}>{ZHI_HANZI[zhi]}</span>
              <span className="muted">地支</span>
            </div>
            <span style={{ fontWeight: 500 }}>藏 {hidden.length} 字</span>
          </div>
          {hidden.map((h, i) => {
            const e = GAN_EL[h.gan];
            const hh = tenGodHint(h.tenGod, h.supply.isExcess ? 'excess' : h.supply.label === '偏少' || h.supply.label === '极缺' ? 'deficient' : 'balanced');
            return (
              <div className="hidden-row" key={i}>
                <span className={`hidden-char ${el(e)}`}>{GAN_HANZI[h.gan]}</span>
                <div className="grow">
                  <div className="row" style={{ gap: 4 }}>
                    <span className={el(e)} style={{ fontWeight: 500 }}>{h.tenGod}</span>
                    <span className="tag gray" style={{ fontSize: 10, padding: '0 5px' }}>{h.position}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 14, lineHeight: 1.65, marginTop: 2 }}>{hh}</div>
                </div>
                <SupplyInline s={h.supply} />
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

function stripped(text: string, relation: string): string {
  return text.split(' ' + relation).join('').split(relation).join('').trim();
}

function RelationSection({ index, title, subtitle, hits, stemHits, dayMaster, dampened }: {
  index: string; title: string; subtitle: string; hits: RelationHit[]; stemHits: StemHit[];
  dayMaster?: number; dampened: Record<string, string>;
}) {
  const summary = summarizeRelations(hits, stemHits);
  const hidden = Math.max(hits.length - 8, 0) + Math.max(stemHits.length - 4, 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="rel-sec-title">
        <span className="row" style={{ alignItems: 'baseline', gap: 6 }}>
          <span className="caption muted">{index}</span>
          <span style={{ fontWeight: 500 }}>{title}</span>
        </span>
        <span className="mono caption">{hits.length + stemHits.length} 条</span>
      </div>
      <div className="caption muted">{subtitle}</div>
      {(hits.length > 0 || stemHits.length > 0) && <div className="rel-summary">{summary.headline}</div>}
      {hits.slice(0, 8).map((hit) => (
        <div className="rel-row" key={hit.id}>
          <div className="rel-row-head">
            <span className={`rel-name ${relationIsHarmonious(hit.relation) ? 'pos' : 'neg'}`}>{hit.relation}</span>
            <span className="rel-detail">{stripped(hit.displayText, hit.relation)}</span>
            {dampened[hit.id] && <span className="dampen-pill">力道减半</span>}
          </div>
          {dayMaster !== undefined && <div className="rel-insight">{relationInsightText(hit, dayMaster)}</div>}
        </div>
      ))}
      {stemHits.slice(0, 4).map((hit) => (
        <div className="rel-row" key={hit.id}>
          <div className="rel-row-head">
            <span className={`rel-name ${hit.relation === '天干五合' ? 'pos' : 'neg'}`}>{hit.relation}</span>
            <span className="rel-detail">{stripped(hit.displayText, hit.relation)}</span>
          </div>
          {dayMaster !== undefined && <div className="rel-insight">{stemInsightText(hit, dayMaster)}</div>}
        </div>
      ))}
      {hidden > 0 && <div className="muted">另有 {hidden} 条未列出</div>}
    </div>
  );
}

