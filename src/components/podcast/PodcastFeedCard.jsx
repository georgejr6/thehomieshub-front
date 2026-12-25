import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListMusic, Mic, Pause, Play, Share2, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useMedia } from '@/contexts/MediaContext';
import ShareDialog from '@/components/ShareDialog';
import WaveViz from '@/components/music/WaveViz';
import { addGuestHeard, askToSignIn, episodePath, fmtClock, fmtLength, guestDone, isGuest, playedDelta, savePosition, savedPosition, toTrack } from '@/lib/podcast';
import { cn } from '@/lib/utils';

// A podcast episode in the For You feed (VerticalVideoFeed, podcast prop).
// Scroll onto it and it plays; tap it to open the full episode at the same
// spot. Signed-out listening here counts toward the same allowance as the
// player (lib/podcast.js). Quiet while the main player is already playing.
export default function PodcastFeedCard({ episode, index, isVisible }) {
  const { user } = useAuth();
  const { playMedia, isPlaying: playerIsPlaying, togglePlay } = useMedia();
  const navigate = useNavigate();
  const audioRef = useRef(null);
  const lastT = useRef(0);
  const saved = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false); // paused by the viewer: stay paused
  const [started, setStarted] = useState(false);
  const [t, setT] = useState(() => savedPosition(episode.slug));
  const track = toTrack(episode);
  const blocked = () => isGuest(user) && guestDone();

  const start = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (isVisible) setStarted(true);
    if (isVisible && started && !playerIsPlaying && !paused && !blocked()) start();
    else { a.pause(); setPlaying(false); if (!isVisible) setPaused(false); }
  }, [isVisible, started, playerIsPlaying, paused, user, start]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMeta = () => {
    const a = audioRef.current;
    const at = savedPosition(episode.slug);
    if (at > 0 && at < episode.duration - 30) a.currentTime = at;
    lastT.current = a.currentTime;
  };
  const onTime = () => {
    const a = audioRef.current;
    if (!a) return;
    const d = playedDelta(lastT.current, a.currentTime);
    lastT.current = a.currentTime;
    setT(a.currentTime);
    if (!d) return;
    saved.current += d;
    if (saved.current >= 5) { saved.current = 0; savePosition(episode.slug, a.currentTime); }
    if (isGuest(user) && addGuestHeard(d)) {
      a.pause();
      setPaused(true);
      savePosition(episode.slug, a.currentTime);
      askToSignIn(track, false);
    }
  };

  const open = () => {
    const a = audioRef.current;
    const at = a?.readyState > 0 ? a.currentTime : savedPosition(episode.slug);
    a?.pause();
    setPaused(true);
    playMedia(track, { startAt: at });
    navigate(episodePath(episode.slug));
  };
  const toggle = (e) => {
    e.stopPropagation();
    if (playing) { setPaused(true); return; }
    if (blocked()) { askToSignIn(track); return; }
    if (playerIsPlaying) togglePlay(); // one audio at a time
    setPaused(false);
    start(); // inside the tap, so iOS allows it
  };

  const url = `${window.location.origin}${episodePath(episode.slug)}`;
  return (
    <div data-index={index} className="relative flex h-[100svh] w-full shrink-0 snap-start flex-col overflow-hidden bg-black">
      <img src={episode.cover} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/30 to-black/90" />
      <audio ref={audioRef} src={started ? episode.audio : undefined} preload={isVisible ? 'metadata' : 'none'} muted={muted}
        onLoadedMetadata={onMeta} onTimeUpdate={onTime} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />

      <div className="relative z-10 flex flex-1 cursor-pointer flex-col items-center justify-center px-6 pr-16 sm:pr-6" onClick={open}>
        <div className="mb-3 flex items-center gap-1.5 rounded-full bg-[#F0B94D] px-3 py-1 text-xs font-bold text-black"><Mic className="h-3.5 w-3.5" /> Podcast · {fmtLength(episode.duration)}</div>
        <div className={cn('relative aspect-square w-[min(72vw,340px,42svh)] overflow-hidden rounded-3xl shadow-2xl ring-1 ring-white/10 transition-transform duration-500', playing && 'scale-[1.02]')}>
          <img src={episode.cover} alt="" className="h-full w-full object-cover" />
        </div>
        <WaveViz playing={playing} active={isVisible} className="pointer-events-none mt-2 h-10 w-[min(72vw,340px)]" />
        <h2 className="mt-2 line-clamp-3 max-w-[80vw] text-center text-2xl font-extrabold text-white sm:max-w-xl">{episode.title}</h2>
        <p className="mt-1 line-clamp-2 max-w-md text-center text-sm text-white/70">{episode.summary}</p>
        <div className="mt-5 flex items-center gap-3">
          <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-lg active:scale-95">
            {playing ? <Pause className="h-6 w-6" fill="black" /> : <Play className="ml-0.5 h-6 w-6" fill="black" />}
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); open(); }} className="flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold text-white backdrop-blur hover:bg-white/25">
            <ListMusic className="h-4 w-4" /> Full episode
          </button>
        </div>
        <div className="mt-5 w-[min(72vw,340px)]">
          <div className="h-1 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#F0B94D]" style={{ width: `${Math.min(100, (t / (episode.duration || 1)) * 100)}%` }} /></div>
          <div className="mt-1 flex justify-between text-[11px] text-white/50"><span>{fmtClock(t)}</span><span>{fmtClock(episode.duration)}</span></div>
        </div>
      </div>

      <div className="absolute bottom-52 right-2 z-20 flex w-[60px] flex-col items-center gap-5 md:bottom-8">
        <ShareDialog postUrl={url} postTitle={episode.title} post={{ id: track.id, title: episode.title, thumbnail: episode.cover, backendType: 'podcast' }}>
          <button type="button" className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()} aria-label="Share">
            <Share2 className="h-9 w-9 fill-white/10 text-white drop-shadow-md" /><span className="text-xs font-semibold text-white drop-shadow-md">Share</span>
          </button>
        </ShareDialog>
        <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute' : 'Mute'} className="rounded-full bg-black/20 p-2 backdrop-blur-sm hover:bg-black/40">
          {muted ? <VolumeX className="h-5 w-5 text-white" /> : <Volume2 className="h-5 w-5 text-white" />}
        </button>
      </div>
    </div>
  );
}
