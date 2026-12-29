import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AtSign, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/api/homieshub';

// Everyone picks their own @name (owner decision 2026-12-29). While the
// account is still on an auto "homie123456" name (/auth/me mustPickUsername)
// this covers the site until they choose one, or connect Discord and take
// that name. /join and the sign-in pages finish first; legal pages stay readable.
const OPEN = /^\/(join|auth|login|terms|privacy|appeal|admin)(\/|$)/;

export default function PickUsernameGate() {
  const { user, refreshMe, logout } = useAuth();
  const { pathname } = useLocation();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (!user?.mustPickUsername || OPEN.test(pathname)) return null;

  const clean = value.trim().toLowerCase().replace(/^@/, '');
  const valid = /^[a-z0-9_.]{2,32}$/.test(clean);

  const save = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy('save');
    setErr('');
    try {
      const autoDisplay = !user.displayName || user.displayName === user.username;
      await api.patch('/profile/me', { username: clean, ...(autoDisplay ? { name: clean } : {}) });
      await refreshMe();
    } catch (x) {
      setErr(x.response?.status === 409 ? 'That name is taken. Try another.' : x.response?.data?.message || "Couldn't save that name. Try again.");
    }
    setBusy('');
  };

  const useDiscord = async () => {
    setBusy('discord');
    setErr('');
    try {
      const r = await api.post('/auth/discord/connect');
      window.location.href = r.data.result.url;
    } catch (x) {
      setErr(x.response?.data?.message || "Couldn't open Discord. Type a name instead.");
      setBusy('');
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pick-name-title" className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/90 p-4">
      <form onSubmit={save} className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-950 p-6 text-white">
        <h2 id="pick-name-title" className="text-xl font-bold">Pick your username</h2>
        <p className="mt-1 text-sm text-zinc-400">This is the name everyone sees. You can change it later in your profile.</p>
        <div className="mt-5 flex items-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 focus-within:border-white">
          <AtSign className="h-4 w-4 shrink-0 text-zinc-400" />
          <input autoFocus aria-label="Username" value={value} onChange={(e) => { setValue(e.target.value); setErr(''); }} maxLength={33} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="yourname" className="min-w-0 flex-1 bg-transparent px-2 py-3 text-base outline-none placeholder:text-zinc-600" />
        </div>
        {value && !valid && <p className="mt-2 text-xs text-amber-400">2–32 letters, numbers, _ or .</p>}
        {err && <p role="alert" className="mt-2 text-sm text-red-400">{err}</p>}
        <button type="submit" disabled={!valid || !!busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 font-semibold text-black disabled:opacity-50">
          {busy === 'save' && <Loader2 className="h-4 w-4 animate-spin" />} Continue
        </button>
        {!user.discordId && (
          <button type="button" onClick={useDiscord} disabled={!!busy} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] py-3 font-semibold text-white disabled:opacity-50">
            {busy === 'discord' && <Loader2 className="h-4 w-4 animate-spin" />} Use my Discord name
          </button>
        )}
        <button type="button" onClick={logout} className="mt-4 w-full text-center text-xs text-zinc-500 hover:text-zinc-300">Sign out</button>
      </form>
    </div>
  );
}
