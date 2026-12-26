import React from 'react';
import type { GanzhiModel } from '../model';
import { bjParts } from '../core/calendar';

function syncText(auth: GanzhiModel['auth']): string {
  if (auth.syncing) return '同步中…';
  if (auth.error) return auth.error;
  if (auth.lastSyncAt) {
    const p = bjParts(auth.lastSyncAt);
    return `已同步 · ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  }
  return '已登录';
}

export function ProfileSwitcher({ model, onClose, onNew, onEdit, onOpenAuth }: {
  model: GanzhiModel; onClose: () => void; onNew: () => void; onEdit: () => void; onOpenAuth: () => void;
}) {
  const auth = model.auth;
  const logout = async () => {
    if (!window.confirm('退出登录后，本机将不再显示该账号的档案（云端仍保留，重新登录即可恢复）。确定退出？')) return;
    await model.logout();
  };
  return (
    <div className="sheet-mask" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="icon-btn" onClick={onClose}>✕</button>
          <div className="sheet-title">档案</div>
          <button className="btn ghost" style={{ border: 'none', padding: 4, color: 'var(--cinnabar)' }} onClick={onClose}>完成</button>
        </div>
        <div className="sheet-body">
          {/* 账号与云同步 */}
          <div className="form-group account-card">
            {auth.email ? (
              <>
                <div className="row between">
                  <div className="grow">
                    <div className="account-label">已登录</div>
                    <div className="account-email">{auth.email}</div>
                    <div className={`account-status ${auth.error ? 'err' : auth.syncing ? '' : 'ok'}`}>{syncText(auth)}</div>
                  </div>
                  <button className="mini-btn" onClick={() => { void logout(); }}>退出登录</button>
                </div>
                <div className="form-group-footer">档案保存在账号中，其他设备登录同一账号会自动恢复。</div>
              </>
            ) : (
              <>
                <div className="row between">
                  <div className="grow">
                    <div style={{ fontWeight: 500 }}>登录账号，档案云端保存</div>
                    <div className="form-group-footer" style={{ marginTop: 2 }}>换设备或清浏览器缓存后，登录就能自动恢复，不用重新录入。</div>
                  </div>
                </div>
                {auth.error && <div className="auth-error" role="alert">{auth.error}</div>}
                <button className="btn primary block" onClick={onOpenAuth}>登录 / 注册</button>
              </>
            )}
          </div>

          <div className="form-group" style={{ padding: '4px 14px' }}>
            {model.profiles.length === 0 && (
              <div className="form-group-footer" style={{ padding: '10px 0' }}>还没有档案。{auth.email ? '点下方「新建档案」录入生辰，会自动保存到账号。' : ''}</div>
            )}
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
