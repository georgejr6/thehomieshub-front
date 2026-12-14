import React, { useCallback, useEffect, useState } from 'react';
import MuxPlayer from '@mux/mux-player-react';
import { Check, Film, Flag, Loader2, Play, RefreshCw, ShieldCheck, Trophy, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { GlassPanel, SectionTitle } from '@/components/admin/glass';
import { cn } from '@/lib/utils';
import { decideClip, getCurrentChallenge, listClipReview, muxThumb, pickChallengeWinner } from '@/lib/ugc';

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'flagged', label: 'Flagged' },
  { key: 'approved', label: 'Approved' },
];

const ago = (d) => {
  const t = d ? new Date(d) : null;
  return t && !Number.isNaN(t.getTime()) ? formatDistanceToNow(t, { addSuffix: true }) : null;
};

const flagLabel = (f) => {
  if (!f) return '';
  if (typeof f === 'string') return f.replace(/_/g, ' ');
  const name = (f.type || f.code || f.reason || 'flag').toString().replace(/_/g, ' ');
  const detail = f.detail || f.label || f.message;
  return detail ? `${name}: ${detail}` : name;
};

const ClipCard = ({ clip, busy, onDecide, approvedView }) => {
  const [playing, setPlaying] = useState(false);
  const thumb = clip.thumbnailUrl || muxThumb(clip.muxPlaybackId, 360);
  const uploader = clip.uploader || clip.creator || {};
  const joined = ago(uploader.joinedAt || uploader.createdAt);
  const challengeTitle = clip.challenge?.title || clip.challengeTitle || null;
  const flags = Array.isArray(clip.review?.flags) ? clip.review.flags : [];
  return (
    <GlassPanel className="overflow-hidden flex flex-col">
      <div className="relative aspect-[9/16] bg-black">
        {playing && clip.muxPlaybackId ? (
          <MuxPlayer
            playbackId={clip.muxPlaybackId}
            streamType="on-demand"
            autoPlay
            preload="auto"
            style={{ width: '100%', height: '100%' }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            disabled={!clip.muxPlaybackId}
            className="absolute inset-0 w-full h-full"
            aria-label={`Play ${clip.title || 'clip'}`}
          >
            {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Film className="w-8 h-8 text-zinc-600 mx-auto" />}
            {clip.muxPlaybackId && (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-12 h-12 rounded-full bg-black/60 flex items-center justify-center"><Play className="w-6 h-6 text-white" /></span>
              </span>
            )}
          </button>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col gap-2">
        <div>
          <p className="text-sm font-semibold text-white line-clamp-2">{clip.title || 'Untitled'}</p>
          {clip.caption && <p className="text-xs text-white/60 line-clamp-3 mt-0.5">{clip.caption}</p>}
        </div>
        <div className="text-xs text-white/60 space-y-0.5">
          <p className="truncate">
            @{uploader.username || 'unknown'}
            {ago(clip.createdAt) ? ` · posted ${ago(clip.createdAt)}` : ''}
          </p>
          {joined && <p>Account joined {joined}</p>}
          {challengeTitle && (
            <p className="flex items-center gap-1 text-primary/90 truncate"><Trophy className="w-3 h-3 shrink-0" /> {challengeTitle}</p>
          )}
        </div>
        {flags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {flags.map((f, i) => (
              <span key={i} className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-300 text-[10px] px-2 py-0.5">
                <Flag className="w-3 h-3" /> {flagLabel(f)}
              </span>
            ))}
          </div>
        )}
        {approvedView ? (
          <div className="mt-auto pt-1">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onDecide(clip, 'reject')} className="w-full border-red-500/40 text-red-300 hover:bg-red-500/10">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><X className="w-4 h-4 mr-1" /> Take down</>}
            </Button>
          </div>
        ) : (
          <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
            <Button size="sm" disabled={busy} onClick={() => onDecide(clip, 'approve')} className="bg-emerald-600 hover:bg-emerald-500 text-white">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4 mr-1" /> Approve</>}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onDecide(clip, 'reject')} className="border-red-500/40 text-red-300 hover:bg-red-500/10">
              <X className="w-4 h-4 mr-1" /> Reject
            </Button>
          </div>
        )}
      </div>
    </GlassPanel>
  );
};

const WinnerPicker = () => {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try { setData(await getCurrentChallenge()); } catch { setData({ challenge: null, entries: [] }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data) return null;
  const { challenge, entries } = data;
  if (!challenge) return null;
  const winnerId = typeof challenge.winnerReel === 'string' ? challenge.winnerReel : challenge.winnerReel?._id;

  const pick = async (entry) => {
    setBusyId(entry._id);
    try {
      await pickChallengeWinner(challenge._id, entry._id);
      toast({ title: 'Winner picked', description: `@${entry.creator?.username || 'creator'}` });
      await load();
    } catch (err) {
      toast({ title: "Couldn't pick the winner", description: err?.response?.data?.message || err.message, variant: 'destructive' });
    } finally { setBusyId(null); }
  };

  return (
    <section className="space-y-3">
      <SectionTitle sub={`${challenge.title} · ${entries.length} entries`}>Sound challenge winner</SectionTitle>
      {entries.length === 0 ? (
        <p className="text-sm text-white/50">No entries yet.</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {entries.map((e) => {
            const thumb = e.thumbnailUrl || muxThumb(e.muxPlaybackId, 240);
            const isWinner = e._id === winnerId;
            return (
              <GlassPanel key={e._id} className={cn('overflow-hidden', isWinner && 'ring-2 ring-primary')}>
                <div className="aspect-[9/16] bg-black">{thumb && <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" />}</div>
                <div className="p-2 space-y-1.5">
                  <p className="text-[11px] text-white/70 truncate">@{e.creator?.username || 'unknown'} · {Number(e.stats?.likes || 0)} likes</p>
                  <Button size="sm" disabled={!!busyId || isWinner} onClick={() => pick(e)} className="w-full h-7 text-xs">
                    {busyId === e._id ? <Loader2 className="w-3 h-3 animate-spin" /> : isWinner ? <><Trophy className="w-3 h-3 mr-1" /> Winner</> : 'Pick winner'}
                  </Button>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </section>
  );
};

const AdminClipReview = () => {
  const { toast } = useToast();
  const [tab, setTab] = useState('pending');
  const [clips, setClips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (status) => {
    setLoading(true); setError('');
    try {
      setClips(await listClipReview(status));
    } catch (err) {
      setClips([]);
      setError(err?.response?.status === 404 ? 'Clip review is not available on the server yet.' : (err?.response?.data?.message || 'Could not load clips.'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(tab); }, [tab, load]);

  const decide = async (clip, action) => {
    if (tab === 'approved' && action === 'reject'
      && !window.confirm('Take this clip down? It stops being public right away.')) return;
    setBusyId(clip._id);
    try {
      await decideClip(clip._id, action);
      setClips((list) => list.filter((c) => c._id !== clip._id));
      toast({ title: action === 'approve' ? 'Approved, now public' : tab === 'approved' ? 'Taken down' : 'Rejected' });
    } catch (err) {
      toast({ title: 'Action failed', description: err?.response?.data?.message || err.message, variant: 'destructive' });
    } finally { setBusyId(null); }
  };

  return (
    <div className="p-4 sm:p-8 space-y-6 text-white">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2"><ShieldCheck className="w-7 h-7 text-primary" /> Clip review</h1>
          <p className="text-sm text-white/60 mt-1">Clips from free accounts and challenge entries wait here until they're approved. Flagged ones tripped an automatic check. Approved clips can be taken down.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load(tab)} disabled={loading} className="border-white/15">
          <RefreshCw className={cn('w-4 h-4 mr-1.5', loading && 'animate-spin')} /> Refresh
        </Button>
      </div>

      <div className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn('px-4 py-1.5 rounded-full text-sm font-medium border transition-colors',
              tab === t.key ? 'bg-white text-black border-white' : 'border-white/15 text-white/70 hover:text-white')}
          >
            {t.label}{tab === t.key && !loading ? ` (${clips.length})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-white/50" /></div>
      ) : error ? (
        <p className="text-sm text-red-300">{error}</p>
      ) : clips.length === 0 ? (
        <GlassPanel className="p-8 text-center text-white/60">Nothing {tab} right now.</GlassPanel>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {clips.map((c) => <ClipCard key={c._id} clip={c} busy={busyId === c._id} onDecide={decide} approvedView={tab === 'approved'} />)}
        </div>
      )}

      <WinnerPicker />
    </div>
  );
};

export default AdminClipReview;
