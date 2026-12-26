import React from 'react';
import type { GanzhiModel } from '../model';

export function ProfileSwitcher({ model, onClose, onNew, onEdit }: {
  model: GanzhiModel; onClose: () => void; onNew: () => void; onEdit: () => void;
}) {
  return (
    <div className="sheet-mask" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="icon-btn" onClick={onClose}>✕</button>
          <div className="sheet-title">档案</div>
          <button className="btn ghost" style={{ border: 'none', padding: 4, color: 'var(--cinnabar)' }} onClick={onClose}>完成</button>
        </div>
        <div className="sheet-body">
          <div className="form-group" style={{ padding: '4px 14px' }}>
            {model.profiles.map((p) => {
              const isActive = p.id === model.activeID;
              return (
                <div className={`profile-row ${isActive ? 'active' : ''}`} key={p.id}>
                  <button className="profile-row" style={{ padding: 0, flex: 1 }} onClick={() => { model.switchTo(p.id); onClose(); }}>
                    <span className="avatar">{p.name.trim().charAt(0).toUpperCase() || '?'}</span>
                    <span className="grow">
                      <div className="profile-name">{p.name.trim() || '未命名'}</div>
                      <div className="profile-sub">{p.birth.year}/{p.birth.month}/{p.birth.day} {String(p.birth.hour).padStart(2, '0')}:{String(p.birth.minute).padStart(2, '0')} · {p.birth.gender}</div>
                    </span>
                    {isActive && <span className="check">✓</span>}
                  </button>
                  <div className="row-actions">
                    {isActive && <button className="mini-btn" onClick={onEdit}>编辑</button>}
                    {model.profiles.length > 1 && (
                      <button className="mini-btn danger" onClick={() => {
                        if (window.confirm(`删除「${p.name.trim() || '未命名'}」？这份档案的生辰会一并删除，无法恢复。`)) model.deleteProfile(p.id);
                      }}>删除</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="form-group-footer" style={{ padding: '0 4px' }}>切换档案后，今日、四柱、择日三页都会按这个人的生辰重算。</div>
          <button className="btn block" onClick={onNew}>＋ 新建档案</button>
        </div>
      </div>
    </div>
  );
}
