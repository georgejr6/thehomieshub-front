import React from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Mic, Pause, Play, Rss } from 'lucide-react';
import { useMedia } from '@/contexts/MediaContext';
import { episodePath, fmtClock, fmtLength, isPodcast, savedPosition, SPOTIFY_URL, toTrack, usePodcast } from '@/lib/podcast';

const dateLabel = (d) => {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export function useEpisodePlayer() {
  const { currentTrack, isPlaying, isLoading, togglePlay, playMedia, hasEnteredMediaMode } = useMedia();
  const isCurrent = (ep) => hasEnteredMediaMode && isPodcast(currentTrack) && currentTrack.slug === ep?.slug;
  return {
    isCurrent,
    playingNow: (ep) => isCurrent(ep) && isPlaying,
    loadingNow: (ep) => isCurrent(ep) && isLoading,
    toggle: (ep) => (isCurrent(ep) ? togglePlay() : playMedia(toTrack(ep), { startAt: savedPosition(ep.slug) })),
    playAt: (ep, t) => playMedia(toTrack(ep), { startAt: t }),
  };
}

// The show: cover, what it is, every episode. Used by /podcast and by the
// Podcast tab in Media Mode.
export default function PodcastShow() {
  const { show, episodes, loading, error, retry } = usePodcast();
  const player = useEpisodePlayer();

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#F0B94D]" /></div>;
  if (error || !episodes.length) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <Mic className="h-12 w-12 text-zinc-600" />
        <p className="text-zinc-300">{error ? "The podcast didn't load." : 'The first episode is on the way.'}</p>
        {error && <button type="button" onClick={retry} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black">Try again</button>}
      </div>
    );
  }
  const latest = episodes[0];

  return (
    <div className="mx-auto max-w-5xl px-5 pb-40 pt-6 md:pt-10">
      <div className="flex flex-col items-center gap-7 text-center sm:flex-row sm:items-end sm:text-left">
        <img src={show.cover} alt="The Homies Hub podcast cover" className="h-56 w-56 shrink-0 rounded-2xl object-cover shadow-2xl ring-1 ring-white/10 sm:h-64 sm:w-64" />
        <div className="min-w-0">
          <p className="mb-2 flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#F0B94D] sm:justify-start"><Mic className="h-3.5 w-3.5" /> Podcast</p>
          <h1 className="text-4xl font-black leading-none text-white sm:text-6xl">{show.title}</h1>
          <p className="mt-3 font-semibold text-white/80">{show.subtitle}</p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">{(show.description || '').replace(`${show.subtitle}. `, '')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <button type="button" onClick={() => player.toggle(latest)} className="flex items-center gap-2 rounded-full bg-[#F0B94D] px-6 py-3 font-bold text-black active:scale-95">
              {player.playingNow(latest) ? <Pause className="h-5 w-5 fill-black" /> : <Play className="h-5 w-5 fill-black" />}
              {player.playingNow(latest) ? 'Pause' : 'Play latest'}
            </button>
            <a href={SPOTIFY_URL} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full bg-[#1DB954] px-4 py-3 text-sm font-bold text-black hover:brightness-110">Listen on Spotify</a>
            <a href="/podcast/feed.xml" target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/20"><Rss className="h-4 w-4" /> RSS</a>
          </div>
        </div>
      </div>

      <h2 className="mb-2 mt-12 text-xl font-bold text-white">Episodes</h2>
      <ul className="divide-y divide-white/10">
        {episodes.map((ep) => {
          const at = savedPosition(ep.slug);
          const playing = player.playingNow(ep);
          return (
            <li key={ep.slug} className="flex gap-4 py-5">
              <Link to={episodePath(ep.slug)} className="shrink-0"><img src={ep.cover} alt="" loading="lazy" className="h-24 w-24 rounded-xl object-cover sm:h-32 sm:w-32" /></Link>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-zinc-500">Episode {ep.number} · {dateLabel(ep.date)}</p>
                <Link to={episodePath(ep.slug)} className="mt-0.5 block text-lg font-bold leading-snug text-white hover:text-[#F0B94D]">{ep.title}</Link>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{ep.summary}</p>
                <div className="mt-3 flex items-center gap-3 text-xs text-zinc-400">
                  <button type="button" onClick={() => player.toggle(ep)} aria-label={`${playing ? 'Pause' : 'Play'} ${ep.title}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black active:scale-95">
                    {playing ? <Pause className="h-4 w-4 fill-black" /> : <Play className="ml-0.5 h-4 w-4 fill-black" />}
                  </button>
                  {fmtLength(ep.duration)}{at > 0 && !player.isCurrent(ep) ? ` · Resume at ${fmtClock(at)}` : ''}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
