import { useEffect, useState } from 'react';

// The Homies Hub podcast in the app. Episodes come from /podcast/episodes.json,
// written by homies-podcast/publish.py together with the public RSS feed, so a
// new episode shows up here with no app change.
//
// Free for everyone (owner 2026-12-25): signed-out listeners get GUEST_SEC of
// actual listening (all episodes and feed cards together, kept in localStorage),
// then it pauses and asks them to sign in. Any account = everything, in full.
export const GUEST_SEC = 180;
export const PODCAST_PATH = '/podcast';
export const SPOTIFY_URL = 'https://open.spotify.com/show/4r9QwzW92pfdTXed3DjZAX';
const HEARD_KEY = 'hh_pod_guest_sec';
const POS_KEY = 'hh_pod_pos';

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export const isPodcast = (track) => track?.type === 'podcast';
export const episodePath = (slug) => `${PODCAST_PATH}/${encodeURIComponent(slug)}`;

/** Episode -> track for the shared player (MediaContext). */
export const toTrack = (ep) => ({
  id: `podcast-${ep.slug}`, slug: ep.slug, type: 'podcast', mediaKind: 'podcast',
  title: ep.title, artist: 'The Homies Hub', cover: ep.cover, audioUrl: ep.audio,
  durationSecs: ep.duration, duration: fmtLength(ep.duration), description: ep.summary,
});

/** 6814 -> "1:53:34", 75 -> "1:15" */
export function fmtClock(s) {
  const t = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** 6814 -> "1 hr 54 min" */
export function fmtLength(s) {
  const min = Math.round((s || 0) / 60);
  const h = Math.floor(min / 60);
  if (!h) return `${min} min`;
  return min % 60 ? `${h} hr ${min % 60} min` : `${h} hr`;
}

/** Chapter playing at `t` (index), -1 when there are none. */
export function chapterAt(chapters, t) {
  let i = -1;
  (chapters || []).forEach((c, k) => { if (c.t <= t + 0.5) i = k; });
  return i;
}

// ---- signed-out listening allowance ----
let heardMem = 0; // also holds the count when localStorage is blocked
export const guestHeard = () => Math.max(heardMem, Number(read(HEARD_KEY)) || 0);
// A stored session counts as signed in while /auth/me is still loading (a rejected one is cleared).
export const isGuest = (user) => !user && !read('access_token');
export const guestDone = () => guestHeard() >= GUEST_SEC;
export function addGuestHeard(sec) {
  heardMem = guestHeard() + sec;
  write(HEARD_KEY, heardMem.toFixed(1));
  return heardMem >= GUEST_SEC;
}
export const resetGuestHeardForTests = () => { heardMem = 0; };

/** Seconds really played between two timeupdates (0 for a seek or a jump back). */
export const playedDelta = (prev, now) => { const d = now - prev; return d > 0 && d < 2 ? d : 0; };

export const askToSignIn = (track, noCount = true) => window.dispatchEvent(new CustomEvent('hh:signup-prompt', {
  detail: { kind: 'podcast', title: track.title, cover: track.cover, redirect: `${episodePath(track.slug)}?resume=1`, noCount },
}));

// ---- where you left off, per episode ----
function readPos() { try { return JSON.parse(read(POS_KEY) || '{}') || {}; } catch { return {}; } }
export const savedPosition = (slug) => Number(readPos()[slug]) || 0;
export function savePosition(slug, sec) {
  if (!slug) return;
  const all = readPos();
  delete all[slug]; // re-insert: newest last
  if (sec > 5) all[slug] = Math.floor(sec);
  Object.keys(all).slice(0, -100).forEach((k) => delete all[k]);
  write(POS_KEY, JSON.stringify(all));
}

// ---- episode list (fetched once, shared) ----
const NONE = []; // stable reference: the feed memoizes on it
let cache = null;
let pending = null;
export function loadPodcast() {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = fetch('/podcast/episodes.json')
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d) => {
        if (!Array.isArray(d?.episodes)) throw new Error('bad episode list');
        cache = { show: d.show || {}, episodes: d.episodes.filter((e) => e?.slug && e?.audio) };
        return cache;
      })
      .finally(() => { pending = null; });
  }
  return pending;
}

/** { show, episodes, loading, error, retry } */
export function usePodcast(enabled = true) {
  const [st, setSt] = useState(() => ({ data: cache, error: false }));
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let on = true;
    loadPodcast().then((data) => on && setSt({ data, error: false })).catch(() => on && setSt({ data: null, error: true }));
    return () => { on = false; };
  }, [enabled, n]);
  return {
    show: st.data?.show || {}, episodes: st.data?.episodes || NONE,
    loading: enabled && !st.data && !st.error, error: st.error,
    retry: () => { setSt({ data: null, error: false }); setN((v) => v + 1); },
  };
}

/** Only https links from the episode notes are rendered. */
export const safeLink = (u) => (/^https:\/\//i.test(u || '') ? u : null);
