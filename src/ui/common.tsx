import React from 'react';
import type { WuXing } from '../core/types';

export const el = (e: WuXing): string => `el-${e}`;
export const elStrong = (e: WuXing): string => `el-strong-${e}`;
export const bgEl = (e: WuXing): string => `bg-el-${e}`;

export function CardHeader({ title, trailing }: { title: string; trailing?: React.ReactNode }) {
  return (
    <div className="card-header">
      <span className="card-title">{title}</span>
      {trailing !== undefined && <span className="card-trailing">{trailing}</span>}
    </div>
  );
}

export function TopBar({ title, left, right, center }: { title?: string; left?: React.ReactNode; right?: React.ReactNode; center?: React.ReactNode }) {
  return (
    <div className="topbar">
      <div className="topbar-side">{left}</div>
      {center ?? <div className="topbar-title">{title}</div>}
      <div className="topbar-side right">{right}</div>
    </div>
  );
}

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="sheet-mask" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="icon-btn" onClick={onClose} aria-label="关闭">✕</button>
          <div className="sheet-title">{title}</div>
          <span style={{ width: 36 }} />
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-actions">{footer}</div>}
      </div>
    </div>
  );
}
