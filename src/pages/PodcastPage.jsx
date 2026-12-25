import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowLeft, Loader2, Mic, Pause, Play, Share2 } from 'lucide-react';
import PodcastShow, { useEpisodePlayer } from '@/components/podcast/PodcastShow';
import { useMedia } from '@/contexts/MediaContext';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { chapterAt, episodePath, fmtClock, fmtLength, PODCAST_PATH, safeLink, savedPosition, SPOTIFY_URL, usePodcast } from '@/lib/podcast';
import { cn } from '@/lib/utils';

const SITE = 'https://www.thehomies.app';

const Shell = ({ children, to, label }) => (
  <div className="min-h-screen bg-[#141414] text-white">
    <div className="mx-auto max-w-5xl px-5 pt-5">
      <Link to={to} className="inline-flex items-center gap-1.5 text-sm text-gray-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> {label}</Link>
    </div>
    {children}
  </div>
);

function Episode({ ep }) {
  const player = useEpisodePlayer();
  const { audioRef, currentTrack } = useMedia();
  const { user } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const current = player.isCurrent(ep);
  const playing = player.playingNow(ep);
  const [chapter, setChapter] = useState(-1);
  const resumeAt = savedPosition(ep.slug);

  // Highlight the chapter being played (re-renders only when it changes).
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !current) { setChapter(-1); return undefined; }
    const on = () => setChapter(chapterAt(ep.chapters, a.currentTime));
    on();
    a.addEventListener('timeupdate', on);
    return () => a.removeEventListener('timeupdate', on);
  }, [audioRef, current, currentTrack?.id, ep]);

  // Back from signing in (?resume=1): carry on. If the sign-in didn't reload the
  // page the player still holds the episode and MediaContext resumes it itself.
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !user || new URLSearchParams(location.search).get('resume') !== '1') return;
    tried.current = true;
    if (!current || audioRef.current?.paused) player.playAt(ep, savedPosition(ep.slug));
    navigate(location.pathname, { replace: true });
  }, [user, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    const url = `${SITE}${episodePath(ep.slug)}`;
    if (navigator.share) { navigator.share({ title: ep.title, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(url); toast({ title: 'Link copied' }); } catch { toast({ title: url }); }
  };

  return (
    <div className="mx-auto max-w-5xl px-5 pb-40 pt-6">
      <Helmet>
        <title>{`${ep.title} | The Homies Hub Podcast`}</title>
        <meta name="description" content={ep.summary} />
        <link rel="canonical" href={`${SITE}${episodePath(ep.slug)}`} />
      </Helmet>
      <div className="flex flex-col items-center gap-7 text-center sm:flex-row sm:items-end sm:text-left">
        <img src={ep.cover} alt="" className="h-60 w-60 shrink-0 rounded-2xl object-cover shadow-2xl ring-1 ring-white/10 sm:h-72 sm:w-72" />
        <div className="min-w-0">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-[#F0B94D]">Episode {ep.number} · {fmtLength(ep.duration)}</p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">{ep.title}</h1>
          <p className="mt-3 text-zinc-300">{ep.summary}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <button type="button" onClick={() => player.toggle(ep)} className="flex items-center gap-2 rounded-full bg-[#F0B94D] px-6 py-3 font-bold text-black active:scale-95">
              {player.loadingNow(ep) && !playing ? <Loader2 className="h-5 w-5 animate-spin" /> : playing ? <Pause className="h-5 w-5 fill-black" /> : <Play className="h-5 w-5 fill-black" />}
              {playing ? 'Pause' : !current && resumeAt > 0 ? `Resume at ${fmtClock(resumeAt)}` : 'Play episode'}
            </button>
            <a href={SPOTIFY_URL} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full bg-[#1DB954] px-4 py-3 text-sm font-bold text-black hover:brightness-110">Listen on Spotify</a>
            <button type="button" onClick={share} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-3 text-sm font-semibold hover:bg-white/20"><Share2 className="h-4 w-4" /> Share</button>
          </div>
          {!user && <p className="mt-4 text-sm text-zinc-500">Free to listen. Sign in with a free account to hear the whole episode.</p>}
        </div>
      </div>

      <div className="mt-10 grid gap-10 md:grid-cols-2">
        {ep.chapters?.length > 0 && (
          <section>
            <h2 className="mb-2 text-lg font-bold">Chapters</h2>
            <ol>
              {ep.chapters.map((c, i) => (
                <li key={c.t}>
                  <button type="button" onClick={() => player.playAt(ep, c.t)} aria-current={i === chapter ? 'true' : undefined}
                    className={cn('flex w-full gap-4 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-white/5', i === chapter ? 'bg-white/10 font-semibold text-[#F0B94D]' : 'text-zinc-200')}>
                    <span className="w-14 shrink-0 tabular-nums text-zinc-500">{fmtClock(c.t)}</span>{c.title}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
        <section>
          <h2 className="mb-3 text-lg font-bold">About this episode</h2>
          <div className="space-y-3 text-sm leading-relaxed text-zinc-300">{(ep.notes || []).map((p) => <p key={p}>{p}</p>)}</div>
          <ul className="mt-5 space-y-2 text-sm">
            {(ep.links || []).filter((l) => safeLink(l.url)).map((l) => (
              <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer" className="font-semibold text-[#F0B94D] hover:underline">{l.title}</a></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

// /podcast = the show, /podcast/:slug = one episode. Public.
export default function PodcastPage() {
  const { slug } = useParams();
  const { episodes, loading, error, retry } = usePodcast(!!slug);

  if (!slug) {
    return (
      <Shell to="/" label="The Homies">
        <Helmet>
          <title>The Homies Hub Podcast | The Homies</title>
          <meta name="description" content="A show for the homies by the homies. Long, raw talks about living abroad, money, dating and culture. Free to listen." />
          <link rel="canonical" href={`${SITE}${PODCAST_PATH}`} />
        </Helmet>
        <PodcastShow />
      </Shell>
    );
  }
  const ep = episodes.find((e) => e.slug === slug);
  return (
    <Shell to={PODCAST_PATH} label="All episodes">
      {ep ? <Episode key={ep.slug} ep={ep} /> : (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
          {loading ? <Loader2 className="h-8 w-8 animate-spin text-[#F0B94D]" /> : (
            <>
              <Mic className="h-12 w-12 text-zinc-600" />
              <p className="text-zinc-300">{error ? "The episode didn't load." : "We couldn't find that episode."}</p>
              {error
                ? <button type="button" onClick={retry} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black">Try again</button>
                : <Link to={PODCAST_PATH} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black">All episodes</Link>}
            </>
          )}
        </div>
      )}
    </Shell>
  );
}
