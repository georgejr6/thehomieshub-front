import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';

// One sponsor at a time: the banner across the site and the spot at the top of Homies Chat.
// Ads, switches and counts live on sponsors.thehomies.app (same admin as the feed ads).
const SITE = 'https://sponsors.thehomies.app';
const TURN = 60 * 1000; // several sponsors take turns, a minute each
// Pages where a banner would sit on top of something more important, or that already sell the ads.
const QUIET = ['/ads', '/sponsor', '/admin', '/pay', '/payx', '/donate', '/memberships', '/subscriptions', '/checkout', '/billing', '/consultation', '/appeal', '/login', '/reset-password', '/onboarding', '/live-stream', '/privacy', '/terms', '/child-safety'];

export const bannerAllowed = (path) => path !== '/' && !QUIET.some((p) => path === p || path.startsWith(`${p}/`));
export const pickAd = (ads, now) => (ads?.length ? ads[Math.floor(now / TURN) % ads.length] : null);

const loads = {}; // one request per spot per page load
const load = (spot) => (loads[spot] ||= fetch(`${SITE}/api/spot/${spot}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => d.ads || []).catch(() => { delete loads[spot]; return []; }));

export default function SponsorStrip({ spot, className = '' }) {
  const key = `hh_sponsor_${spot}_closed`;
  const [ads, setAds] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [closed, setClosed] = useState(() => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } });
  const box = useRef(null);
  const ad = closed ? null : pickAd(ads, now);
  useEffect(() => {
    if (closed) return undefined;
    let alive = true;
    load(spot).then((a) => { if (alive) setAds(a); });
    return () => { alive = false; };
  }, [spot, closed]);
  useEffect(() => {
    if (closed || ads.length < 2) return undefined;
    const t = setInterval(() => { if (!document.hidden) setNow(Date.now()); }, TURN);
    return () => clearInterval(t);
  }, [ads.length, closed]);
  // Counted once it has really been on screen for a second.
  useEffect(() => {
    if (!ad || !box.current || typeof IntersectionObserver === 'undefined') return undefined;
    let t;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e.isIntersecting && !document.hidden) t = setTimeout(() => { io.disconnect(); fetch(`${SITE}/f/${ad.id}/seen?s=${spot}`, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {}); }, 1000);
    }, { threshold: 0.5 });
    io.observe(box.current);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [ad?.id, spot]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ad) return null;
  const close = () => { try { sessionStorage.setItem(key, '1'); } catch { /* private mode */ } setClosed(true); };
  return (
    <aside ref={box} aria-label="Sponsor" className={`flex w-full shrink-0 items-center border-b border-[#D2B069]/40 bg-[#0c0b0a] text-white ${className}`}>
      <a href={ad.link} target="_blank" rel="noopener sponsored" className="mx-auto flex min-h-[56px] min-w-0 flex-1 items-center gap-3 px-3 py-1.5 md:max-w-5xl">
        {ad.logo
          ? <img src={ad.logo} alt="" width="40" height="40" className="h-10 w-10 shrink-0 rounded-md bg-white object-contain" />
          : <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#D2B069] text-lg font-black text-[#D2B069]">{ad.brand[0]?.toUpperCase()}</span>}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm"><span className="text-white/60">Sponsored · </span><span className="font-bold text-white">{ad.brand}</span></span>
          {ad.line && <span className="block truncate text-sm text-white/75">{ad.line}</span>}
        </span>
        <span className="shrink-0 rounded-md bg-[#D2B069] px-3 py-1.5 text-sm font-bold text-black">Visit</span>
      </a>
      <button type="button" onClick={close} aria-label="Hide this ad" className="flex h-11 w-11 shrink-0 items-center justify-center text-white/60 hover:text-white"><X className="h-4 w-4" /></button>
    </aside>
  );
}

/** Site-wide banner; knows which pages to stay off. */
export function SponsorBanner() {
  const { pathname } = useLocation();
  return bannerAllowed(pathname) ? <SponsorStrip spot="banner" /> : null;
}
