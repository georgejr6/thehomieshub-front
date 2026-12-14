import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Film, Gift, Hash, Heart, Loader2, Music2, Play, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import ClipUploadModal from '@/components/ClipUploadModal';
import { getCurrentChallenge, muxThumb, safeHref, timeLeft } from '@/lib/ugc';

const useNow = (ms = 1000) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
};

const Countdown = ({ endsAt, now }) => {
  const t = timeLeft(endsAt, now);
  if (!t) return null;
  if (t.ended) return <span className="text-zinc-300">Entries closed</span>;
  const parts = [
    t.days ? [t.days, 'd'] : null,
    [t.hours, 'h'],
    [t.minutes, 'm'],
    t.days ? null : [t.seconds, 's'],
  ].filter(Boolean);
  return (
    <span className="flex items-baseline gap-2 font-mono tabular-nums" aria-label="Time left">
      {parts.map(([v, u]) => (
        <span key={u}><span className="text-white text-xl font-bold">{String(v).padStart(2, '0')}</span><span className="text-zinc-400 text-xs ml-0.5">{u}</span></span>
      ))}
    </span>
  );
};

const SongLink = ({ href, children }) => {
  const safe = safeHref(href);
  if (!safe) return null;
  if (safe.startsWith('/')) return <Link to={safe} className="underline underline-offset-2 hover:text-white">{children}</Link>;
  return <a href={safe} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">{children}</a>;
};

const entryThumb = (e) => e?.thumbnailUrl || muxThumb(e?.muxPlaybackId, 360);
const likesOf = (e) => Number(e?.stats?.likes ?? e?.stats?.likeCount ?? 0) || 0;

const EntryCard = ({ entry, winner }) => {
  const thumb = entryThumb(entry);
  const c = entry?.creator || {};
  return (
    <Link
      to={`/watch/${entry._id}`}
      state={{ username: c.username }}
      className="group block rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 hover:border-zinc-600 transition-colors"
    >
      <div className="relative aspect-[9/16] bg-zinc-800">
        {thumb ? (
          <img src={thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center"><Film className="w-8 h-8 text-zinc-600" /></div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
        <Play className="absolute top-2 right-2 w-4 h-4 text-white/80" />
        {winner && (
          <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5">
            <Trophy className="w-3 h-3" /> Winner
          </span>
        )}
        <div className="absolute bottom-2 left-2 right-2">
          {entry.title && <p className="text-white text-xs font-semibold line-clamp-2">{entry.title}</p>}
          <p className="text-white/80 text-[11px] flex items-center gap-1 mt-1"><Heart className="w-3 h-3" /> {likesOf(entry)}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 p-2">
        {c.avatar ? (
          <img src={c.avatar} alt="" className="w-6 h-6 rounded-full object-cover bg-zinc-800 shrink-0" />
        ) : (
          <span className="w-6 h-6 rounded-full bg-zinc-700 text-[10px] text-white flex items-center justify-center shrink-0">
            {(c.displayName || c.username || '?').slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="text-xs text-zinc-300 truncate">{c.displayName || c.username || 'Someone'}</span>
      </div>
    </Link>
  );
};

const ChallengePage = ({ onLoginRequest }) => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState({ loading: true, error: false, challenge: null, entries: [], ended: false });
  const now = useNow();
  const [uploadOpen, setUploadOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const { challenge, entries, ended } = await getCurrentChallenge();
      setState({ loading: false, error: false, challenge, entries, ended });
    } catch {
      setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const { challenge, entries } = state;
  // Ended by the server (recently finished challenge) or by the clock ticking past endsAt.
  const ended = !!challenge && (state.ended || !!timeLeft(challenge.endsAt, now)?.ended);

  // Back from sign-up with ?make=1: open the upload straight away.
  useEffect(() => {
    if (params.get('make') !== '1' || !user || !challenge || ended) return;
    setUploadOpen(true);
    params.delete('make');
    setParams(params, { replace: true });
  }, [params, user, challenge, ended, setParams]);

  const winnerId = useMemo(() => {
    const w = challenge?.winnerReel;
    if (!w) return null;
    return typeof w === 'string' ? w : w._id || null;
  }, [challenge]);
  const winner = useMemo(() => {
    if (!winnerId) return null;
    const fromList = entries.find((e) => e._id === winnerId);
    if (fromList) return fromList;
    return typeof challenge?.winnerReel === 'object' ? challenge.winnerReel : null;
  }, [winnerId, entries, challenge]);

  const makeClip = () => {
    if (ended) return;
    if (!user) {
      onLoginRequest?.({ tab: 'signup', redirect: '/challenge?make=1' });
      return;
    }
    setUploadOpen(true);
  };

  const tag = (challenge?.hashtag || '').replace(/^#/, '');

  return (
    <>
      <Helmet>
        <title>{challenge ? `${challenge.title} | The Homies Sound Challenge` : 'Sound Challenge | The Homies'}</title>
        <meta name="description" content="Make a clip with this week's Mwosa song and get featured on The Homies." />
      </Helmet>

      <div className="min-h-full bg-black text-white">
        <div className="max-w-5xl mx-auto px-4 py-5 sm:py-8 space-y-6">
          {state.loading ? (
            <div className="py-24 flex justify-center"><Loader2 className="w-7 h-7 text-zinc-500 animate-spin" /></div>
          ) : state.error && !challenge ? (
            <div className="py-20 text-center space-y-3">
              <p className="text-zinc-300">Couldn't load the challenge.</p>
              <Button variant="ghost" onClick={load} className="text-zinc-300 hover:text-white hover:bg-white/10">Try again</Button>
            </div>
          ) : !challenge ? (
            <div className="py-20 text-center space-y-4 max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-primary/15 flex items-center justify-center mx-auto"><Music2 className="w-7 h-7 text-primary" /></div>
              <h1 className="text-2xl font-extrabold">No sound challenge right now</h1>
              <p className="text-zinc-400">A new song drops every week. Check back soon, or post a clip in the meantime.</p>
              <div className="flex flex-wrap gap-2 justify-center">
                <Button asChild className="bg-white text-black hover:bg-white/90 font-semibold"><Link to="/browse">Browse clips</Link></Button>
              </div>
            </div>
          ) : (
            <>
              {/* Hero */}
              <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-primary/25 via-zinc-950 to-black p-5 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                  <Music2 className="w-4 h-4" /> {ended ? 'Challenge ended' : 'Weekly sound challenge'}
                </p>
                <h1 className="mt-2 text-2xl sm:text-4xl font-extrabold leading-tight">{challenge.title}</h1>

                <div className="mt-4 rounded-xl bg-black/40 border border-white/10 p-3 sm:p-4 space-y-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-primary/20 flex items-center justify-center shrink-0"><Music2 className="w-5 h-5 text-primary" /></div>
                    <div className="min-w-0">
                      <p className="font-bold truncate">{challenge.songTitle}</p>
                      {challenge.credit && <p className="text-xs text-zinc-400 truncate">{challenge.credit}</p>}
                    </div>
                  </div>
                  {safeHref(challenge.audioPreviewUrl) && (
                    <audio controls preload="none" src={safeHref(challenge.audioPreviewUrl)} className="w-full h-10" />
                  )}
                  {challenge.songUrl && (
                    <p className="text-xs text-zinc-400"><SongLink href={challenge.songUrl}>Play the full song</SongLink></p>
                  )}
                </div>

                {challenge.prompt && <p className="mt-4 text-zinc-200 whitespace-pre-line">{challenge.prompt}</p>}

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {challenge.prize && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                      <p className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1"><Gift className="w-3.5 h-3.5" /> Prize</p>
                      <p className="mt-1 text-sm font-semibold">{challenge.prize}</p>
                    </div>
                  )}
                  <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {ended ? 'Ended' : 'Ends in'}</p>
                    <div className="mt-1">{ended ? <span className="text-zinc-300">Entries closed</span> : <Countdown endsAt={challenge.endsAt} now={now} />}</div>
                  </div>
                  {tag && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                      <p className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1"><Hash className="w-3.5 h-3.5" /> Hashtag</p>
                      <p className="mt-1 text-sm font-semibold">#{tag}</p>
                    </div>
                  )}
                </div>

                {challenge.rules && (
                  <p className="mt-3 text-xs text-zinc-400 whitespace-pre-line">{challenge.rules}</p>
                )}

                {!ended && (
                  <div className="mt-5 flex flex-col sm:flex-row gap-2 sm:items-center">
                    <Button
                      size="lg"
                      onClick={makeClip}
                      className="h-12 px-6 font-bold bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                      <Film className="w-5 h-5 mr-2" /> Make your clip
                    </Button>
                    <p className="text-xs text-zinc-400">
                      {user ? 'Clips up to 60 seconds, made with this song.' : 'Free account. Clips up to 60 seconds, made with this song.'}
                    </p>
                  </div>
                )}
              </section>

              {winner && (
                <section className="rounded-2xl border border-primary/40 bg-primary/10 p-4 flex items-center gap-4">
                  <Trophy className="w-8 h-8 text-primary shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs uppercase tracking-wider text-primary font-semibold">Winner</p>
                    <p className="font-bold truncate">{winner.creator?.displayName || winner.creator?.username || winner.title || 'This week\'s winner'}</p>
                  </div>
                  {winner._id && (
                    <Button asChild size="sm" className="bg-white text-black hover:bg-white/90 shrink-0">
                      <Link to={`/watch/${winner._id}`} state={{ username: winner.creator?.username }}>Watch</Link>
                    </Button>
                  )}
                </section>
              )}

              {/* Entries */}
              <section className="space-y-3">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  Entries <span className="text-sm font-normal text-zinc-500">{entries.length}</span>
                </h2>
                {entries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-zinc-400">
                    No entries yet. {ended ? '' : 'Be the first.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {entries.map((e) => <EntryCard key={e._id} entry={e} winner={e._id === winnerId} />)}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {challenge && (
        <ClipUploadModal
          isOpen={uploadOpen}
          onOpenChange={setUploadOpen}
          challenge={challenge}
          onPosted={load}
        />
      )}
    </>
  );
};

export default ChallengePage;
