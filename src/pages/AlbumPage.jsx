import React, { useCallback, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { motion } from 'framer-motion';
import { Check, CreditCard, Disc3, Loader2, Music2, PartyPopper, Vote } from 'lucide-react';
import api from '@/api/homieshub';
import { useAuth } from '@/contexts/AuthContext';

const GOLD = '#E5A62E';
const money = (n) => `$${Number(n || 0).toLocaleString()}`;

// "The Album, Made in Public": the fund pays for recording; backers and members vote on the next city and on demos.
export default function AlbumPage() {
  const { user } = useAuth();
  const [fund, setFund] = useState(null);
  const [ballots, setBallots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [custom, setCustom] = useState('');
  const [thanks, setThanks] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => (
    Promise.all([api.get('/fund/album'), api.get('/fund/album/ballots')])
      .then(([f, b]) => { setFund(f.data); setBallots(b.data.ballots || []); })
      .catch(() => setError('Could not load. Try again in a minute.'))
      .finally(() => setLoading(false))
  ), []);

  useEffect(() => { load(); }, [load, user?.id]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('thanks') === '1') {
      setThanks(true);
      window.history.replaceState({}, '', '/album');
      setTimeout(load, 2500); // let the Stripe webhook land
    }
  }, [load]);

  const vote = async (ballotId, optionId) => {
    if (!user) { window.dispatchEvent(new Event('homies:open-auth')); return; }
    setBusy(`${ballotId}:${optionId}`);
    setError('');
    try {
      const { data } = await api.post(`/fund/album/ballots/${ballotId}/vote`, { optionId });
      setBallots(data.ballots || []);
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not save your vote.');
    } finally { setBusy(''); }
  };

  const give = async (body, key) => {
    setBusy(key);
    setError('');
    try {
      const { data } = await api.post('/fund/album/checkout', body);
      if (data?.url) window.location.href = data.url;
      else setBusy('');
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not open checkout.');
      setBusy('');
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-[#080808]"><Loader2 className="h-7 w-7 animate-spin" style={{ color: GOLD }} /></div>;
  }

  const raised = fund?.raised || 0;
  const goal = fund?.goal || 5000;
  const percent = fund?.percent ?? Math.min(100, Math.round((raised / goal) * 100));
  const customAmount = Number(custom);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#080808] text-white">
      <Helmet><title>The Album, Made in Public · The Homies</title></Helmet>

      {thanks && (
        <div className="flex items-center justify-center gap-2 py-3 text-sm font-bold text-black" style={{ background: GOLD }}>
          <PartyPopper className="h-4 w-4" /> Thank you. You are part of this album.
        </div>
      )}

      <section className="mx-auto flex max-w-2xl flex-col items-center px-5 pb-10 pt-20 text-center">
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 160 }} className="text-6xl">{fund?.coverEmoji || '🎙️'}</motion.div>
        <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{fund?.title}</h1>
        <p className="mt-4 max-w-xl text-lg text-white/60">{fund?.subtitle}</p>

        <div className="mt-8 w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <div className="flex items-end justify-between">
            <div className="text-4xl font-extrabold" style={{ color: GOLD }}>{money(raised)}</div>
            <div className="pb-1 text-sm text-white/50">of {money(goal)} for recording</div>
          </div>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full rounded-full" style={{ background: GOLD }} initial={{ width: 0 }} animate={{ width: `${percent}%` }} transition={{ duration: 1.2 }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-white/45"><span>{percent}% funded</span><span>{fund?.backersCount || 0} backers</span></div>
        </div>
      </section>

      {fund?.story && (
        <section className="mx-auto max-w-2xl px-5 pb-8">
          <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-base leading-relaxed text-white/70">{fund.story}</p>
        </section>
      )}

      {error && <p role="alert" className="mx-auto max-w-2xl px-5 pb-4 text-center text-sm text-red-400">{error}</p>}

      {/* VOTES */}
      <section className="mx-auto max-w-2xl space-y-6 px-5 py-6">
        {ballots.map((b) => (
          <div key={b.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <h2 className="flex items-center gap-2 text-xl font-bold">{b.id === 'demos' ? <Music2 className="h-5 w-5" style={{ color: GOLD }} /> : <Vote className="h-5 w-5" style={{ color: GOLD }} />}{b.title}</h2>
            {b.subtitle && <p className="mt-1 text-sm text-white/50">{b.subtitle}</p>}
            {b.options.length === 0 ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-white/45"><Disc3 className="h-4 w-4" />The first demos land here soon.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {b.options.map((o) => {
                  const pct = b.total ? Math.round((o.votes / b.total) * 100) : 0;
                  const mine = b.mine === o.id;
                  return (
                    <li key={o.id}>
                      <button
                        onClick={() => vote(b.id, o.id)}
                        disabled={!b.open || busy === `${b.id}:${o.id}`}
                        className="relative w-full overflow-hidden rounded-xl border px-4 py-3 text-left transition hover:bg-white/5"
                        style={{ borderColor: mine ? GOLD : 'rgba(255,255,255,0.12)' }}
                      >
                        <span className="absolute inset-y-0 left-0 opacity-20" style={{ width: `${pct}%`, background: GOLD }} aria-hidden />
                        <span className="relative flex items-center justify-between gap-3">
                          <span className="flex min-w-0 items-center gap-2 font-semibold">
                            {o.emoji && <span>{o.emoji}</span>}
                            <span className="truncate">{o.label}</span>
                            {mine && <Check className="h-4 w-4 shrink-0" style={{ color: GOLD }} />}
                          </span>
                          <span className="shrink-0 text-sm text-white/60">{o.votes} · {pct}%</span>
                        </span>
                        {o.note && <span className="relative mt-1 block text-xs text-white/45">{o.note}</span>}
                      </button>
                      {o.url && <a href={o.url} className="ml-1 mt-1 inline-block text-xs underline" style={{ color: GOLD }}>Listen</a>}
                    </li>
                  );
                })}
              </ul>
            )}
            {!user && b.options.length > 0 && <p className="mt-3 text-xs text-white/40">Sign in to vote. One vote each, you can change it any time.</p>}
          </div>
        ))}
      </section>

      {/* BACK THE ALBUM */}
      <section className="mx-auto max-w-2xl px-5 py-6">
        <h2 className="mb-4 text-xl font-bold">Back the album</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(fund?.tiers || []).map((t) => (
            <div key={t.id} className="rounded-2xl border p-5" style={{ borderColor: t.highlight ? GOLD : 'rgba(255,255,255,0.12)' }}>
              <div className="text-xs font-bold tracking-widest" style={{ color: GOLD }}>{t.name}</div>
              <div className="mt-1 text-3xl font-extrabold">{money(t.amount)}</div>
              <ul className="mt-3 space-y-1.5 text-sm text-white/70">
                {t.perks.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: GOLD }} />{p}</li>)}
              </ul>
              <button onClick={() => give({ tier: t.id }, `tier:${t.id}`)} disabled={!!busy}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-bold text-black disabled:opacity-60" style={{ background: GOLD }}>
                {busy === `tier:${t.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Give {money(t.amount)}
              </button>
            </div>
          ))}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (customAmount >= 1) give({ amount: customAmount }, 'custom'); }}>
          <input type="number" min="1" max="50000" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Any amount ($)"
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-transparent px-4 py-3 text-sm outline-none placeholder:text-white/30" />
          <button disabled={!!busy || !(customAmount >= 1)} className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold disabled:opacity-50">
            {busy === 'custom' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Give'}
          </button>
        </form>
        <p className="mt-3 text-center text-xs text-white/40">Card, Apple Pay, Google Pay and more, through Stripe. Money goes to making the album.</p>
      </section>

      <footer className="px-5 py-10 text-center text-sm text-white/40">The Homies</footer>
    </div>
  );
}
