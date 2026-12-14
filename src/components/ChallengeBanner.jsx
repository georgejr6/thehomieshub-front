import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Music2, X } from 'lucide-react';
import { getCurrentChallenge, timeLeft } from '@/lib/ugc';

const DISMISS_KEY = 'hh_challenge_banner_dismissed';
// Feed-type pages only; the challenge page itself never shows it.
const SHOW_ON = ['/browse', '/reels', '/explore', '/library'];

// One successful fetch per page load, shared by every mount. A failed fetch
// is retried on a later mount once 60 s have passed (never cached for good).
const RETRY_MS = 60 * 1000;
let cached = null;
let failedAt = 0;
const loadOnce = () => {
  if (cached) return cached;
  if (failedAt && Date.now() - failedAt < RETRY_MS) return Promise.resolve(null);
  cached = getCurrentChallenge()
    .then((r) => (r.ended ? null : r.challenge))
    .catch(() => { cached = null; failedAt = Date.now(); return null; });
  return cached;
};

/**
 * Slim "This week's sound challenge" strip (same pattern as
 * ConnectMembershipBanner). Hidden when there's no running challenge or
 * after it's dismissed for the session (per challenge).
 */
const ChallengeBanner = () => {
  const location = useLocation();
  const visiblePath = SHOW_ON.includes(location.pathname);
  const [challenge, setChallenge] = useState(null);
  const [dismissedId, setDismissedId] = useState(() => {
    try { return sessionStorage.getItem(DISMISS_KEY); } catch { return null; }
  });

  useEffect(() => {
    if (!visiblePath) return undefined;
    let alive = true;
    loadOnce().then((c) => { if (alive) setChallenge(c); });
    return () => { alive = false; };
  }, [visiblePath]);

  if (!visiblePath || !challenge || dismissedId === String(challenge._id)) return null;
  const t = timeLeft(challenge.endsAt);
  if (!t || t.ended) return null;

  const dismiss = () => {
    try { sessionStorage.setItem(DISMISS_KEY, String(challenge._id)); } catch { /* private mode */ }
    setDismissedId(String(challenge._id));
  };
  const left = t.days ? `${t.days}d left` : t.hours ? `${t.hours}h left` : `${t.minutes}m left`;

  return (
    <div className="w-full bg-primary/10 border-b border-primary/20 text-foreground">
      <div className="flex items-center gap-3 px-4 py-2 max-w-5xl mx-auto">
        <Music2 className="h-4 w-4 text-primary shrink-0" />
        <Link to="/challenge" className="block text-xs sm:text-sm flex-1 min-w-0 truncate hover:underline">
          <span className="font-semibold">Sound challenge:</span>{' '}
          <span className="text-muted-foreground">make a clip with "{challenge.songTitle || challenge.title}" · {left}</span>
        </Link>
        <Link
          to="/challenge"
          className="h-7 px-3 text-xs shrink-0 rounded-md bg-primary text-primary-foreground font-semibold inline-flex items-center"
        >
          Join
        </Link>
        <button onClick={dismiss} aria-label="Dismiss" className="shrink-0 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export default ChallengeBanner;
