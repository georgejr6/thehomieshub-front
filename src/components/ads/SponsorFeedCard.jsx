import React, { useEffect, useRef, useState } from 'react';

// Sponsor ads in the short video feed. The ads and how often they show are
// managed on ads.thehomies.app/admin or /admin/ads here; both edit the same thing.
const SITE = 'https://ads.thehomies.app';

export function useFeedAds(enabled) {
  const [feed, setFeed] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    fetch(`${SITE}/api/feed`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d?.on && d.ads?.length) setFeed(d); }).catch(() => {});
    return () => { alive = false; };
  }, [enabled]);
  return feed;
}

/** Which ad (if any) follows `count` organic posts. `from` keeps ads ahead of a viewer who already scrolled. */
export function adAfter(feed, count, from = 0) {
  if (!feed || count < from) return null;
  if (count === 0) return feed.first ? feed.ads[0] : null;
  if (count % feed.every) return null;
  return feed.ads[(count / feed.every - (feed.first ? 0 : 1)) % feed.ads.length];
}

/** Same snap + data-index contract as VerticalVideo. */
export default function SponsorFeedCard({ ad, index, isVisible }) {
  const video = useRef(null);
  const counted = useRef(false);
  useEffect(() => {
    if (!isVisible) { video.current?.pause(); return undefined; }
    video.current?.play().catch(() => {});
    if (counted.current) return undefined;
    const t = setTimeout(() => { counted.current = true; fetch(`${SITE}/f/${ad.id}/seen`, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {}); }, 1000);
    return () => clearTimeout(t);
  }, [isVisible, ad.id]);
  return (
    <div data-index={index} className="relative h-[100svh] w-full shrink-0 snap-start overflow-hidden bg-black">
      <a href={ad.link} target="_blank" rel="noopener sponsored" aria-label={`Sponsored: ${ad.brand}. Opens ${ad.host}`}
        className="relative mx-auto flex h-full w-full max-w-[560px] flex-col items-center justify-center px-6 pb-[calc(env(safe-area-inset-bottom)+10.5rem)] pt-5 text-center md:pb-24">
        {ad.media && (ad.video
          ? <video ref={video} src={ad.media} muted loop playsInline preload={isVisible ? 'auto' : 'metadata'} className="absolute inset-0 h-full w-full object-contain" />
          : <img src={ad.media} alt="" className="absolute inset-0 h-full w-full object-contain" />)}
        <span className="absolute left-5 top-5 z-10 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">Sponsored</span>
        {ad.media ? <span className="flex-1" /> : (
          ad.logo
            ? <img src={ad.logo} alt="" className="mb-6 h-36 w-36 rounded-2xl border border-[#ffc24a] bg-white object-contain" />
            : <span aria-hidden className="mb-6 flex h-36 w-36 items-center justify-center rounded-2xl border border-[#ffc24a] text-6xl font-black text-[#ffc24a]">{ad.brand[0]?.toUpperCase()}</span>
        )}
        <span className={`relative z-10 flex w-full flex-col items-center ${ad.media ? 'rounded-2xl bg-black/75 p-4' : ''}`}>
          <strong className="line-clamp-2 text-3xl font-black leading-tight text-white">{ad.brand}</strong>
          {ad.line && <span className="mt-2 line-clamp-2 text-base text-white/80">{ad.line}</span>}
          <span className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#ffc24a] px-6 font-bold text-black">Visit {ad.host}</span>
        </span>
      </a>
    </div>
  );
}
