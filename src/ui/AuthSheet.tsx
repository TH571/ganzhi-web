import React, { useState } from 'react';
import type { GanzhiModel } from '../model';
import { apiErrorMessage } from '../sync';

export function AuthSheet({ model, onClose }: { model: GanzhiModel; onClose: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const mail = email.trim();
    if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { setError('请输入有效的邮箱地址'); return; }
    if (mode === 'register' && password.length < 6) { setError('密码至少 6 位'); return; }
    if (!password) { setError('请输入密码'); return; }
    setBusy(true); setError(null);
    try {
      if (mode === 'login') await model.login(mail, password);
      else await model.register(mail, password);
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="sheet-mask" onClick={() => { if (!busy) onClose(); }}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="icon-btn" onClick={onClose} disabled={busy}>✕</button>
          <div className="sheet-title">{mode === 'login' ? '登录账号' : '注册账号'}</div>
          <span style={{ width: 36 }} />
        </div>
        <form className="sheet-body" onSubmit={submit}>
          <div className="form-group-footer" style={{ fontSize: 13, lineHeight: 1.65 }}>
            登录后，档案会保存到你的账号里。换设备、清浏览器缓存后再次登录即可自动恢复，不用重新录入。
          </div>
          <div className="segmented">
            <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setError(null); }}>登录</button>
            <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setError(null); }}>注册</button>
          </div>
          <div className="form-group">
            <div className="field-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
              <span className="field-label">邮箱</span>
              <input className="input full" type="email" inputMode="email" autoComplete="email" placeholder="name@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
            </div>
            <div className="field-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
              <span className="field-label">密码</span>
              <div className="row" style={{ gap: 8 }}>
                <input className="input grow" type={showPw ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'register' ? '至少 6 位' : '输入密码'}
                  value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
                <button type="button" className="btn ghost" style={{ padding: '8px 10px', fontSize: 13 }} onClick={() => setShowPw((v) => !v)}>{showPw ? '隐藏' : '显示'}</button>
              </div>
            </div>
          </div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button type="submit" className="btn primary block" disabled={busy}>
            {busy ? (mode === 'login' ? '登录中…' : '注册中…') : (mode === 'login' ? '登录' : '注册并保存档案')}
          </button>
          <div className="form-group-footer">
            {mode === 'login' ? '还没有账号？切换到「注册」，用邮箱创建一个，本机已有的档案会自动合并进去。' : '注册即创建账号；本机已有的档案会自动上传，其他地方登录同一个账号就能看到。'}
          </div>
        </form>
      </div>
    </div>
  );
}
