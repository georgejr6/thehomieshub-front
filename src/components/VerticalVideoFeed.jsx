import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import VerticalVideo from '@/components/VerticalVideo';
import MusicFeedCard from '@/components/music/MusicFeedCard';
import PodcastFeedCard from '@/components/podcast/PodcastFeedCard';
import { usePodcast } from '@/lib/podcast';
import SpacesFeedCards from '@/components/spaces/SpacesFeedCards';
import { useLiveSpacesFeed } from '@/hooks/useLiveSpacesNow';
import { useVideoPlaybackDisabled } from '@/lib/videoPlaybackStatus';
import { MerchReelCard, useMerchReelProducts, merchReelsLeft, FEED_EVERY } from '@/components/merch/MerchReel';
import SponsorFeedCard, { useFeedAds, adAfter } from '@/components/ads/SponsorFeedCard';

// How many posts from the end before we append more
const REFILL_THRESHOLD = 3;
// Podcast cards: newest episode first, one card per episode, this many posts apart
const PODCAST_EVERY = 15;

// Shuffle an array (Fisher-Yates)
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Wrap each post with a unique instance key.
// Start-time is now handled by VerticalVideo's session window system — no startFraction needed.
function wrapPosts(posts, loopIndex) {
  return posts.map(post => ({
    post,
    instanceKey: `${post.id}-loop${loopIndex}-${Math.random().toString(36).slice(2, 7)}`,
  }));
}

// onNeedMore (optional, For You): async () => posts[] | null, the next ranked page. null/empty
// falls back to the old reshuffled loop of `posts`.
const VerticalVideoFeed = ({ posts, onLoginRequest, aspectRatio, onTopChange, initialIndex = 0, merch = false, spaces = false, podcast = false, sponsors = false, onNeedMore }) => {
  const playbackDisabled = useVideoPlaybackDisabled();
  const containerRef = useRef(null);
  const [visibleIndex, setVisibleIndex] = useState(initialIndex);
  const loopCountRef = useRef(0);

  // Internal expanded list: each entry is { post, instanceKey }
  const [items, setItems] = useState(() => wrapPosts(posts, 0));

  // Re-seed when the source posts list changes (e.g. initial load)
  useEffect(() => {
    loopCountRef.current = 0;
    setItems(wrapPosts(posts, 0));
  }, [posts]);

  // Merch reels (merch prop, For You only): a The Homies Shop card after every
  // FEED_EVERY posts, at most 2 per browser session. The slots are fixed
  // ahead of the viewer when the shop loads, so nothing above them shifts.
  const merchProducts = useMerchReelProducts(merch);
  const [merchSlots, setMerchSlots] = useState(null); // organic positions a merch card follows
  const [merchHidden, setMerchHidden] = useState(() => new Set());
  const visibleIndexRef = useRef(initialIndex);
  visibleIndexRef.current = visibleIndex;
  useEffect(() => {
    if (!merch || merchSlots || !merchProducts.length) return;
    const first = Math.max(FEED_EVERY, visibleIndexRef.current + 4);
    setMerchSlots(Array.from({ length: Math.min(merchReelsLeft(), merchProducts.length) }, (_, k) => first + k * FEED_EVERY));
  }, [merch, merchSlots, merchProducts]);
  // Spaces card (spaces prop, For You only): one card with live Spaces and recent replays.
  const spacesFeed = useLiveSpacesFeed(30000, spaces);
  const [spacesSlot, setSpacesSlot] = useState(null);
  useEffect(() => {
    if (!spaces || spacesSlot != null || !(spacesFeed.live.length || spacesFeed.replays.length)) return;
    setSpacesSlot(Math.max(3, visibleIndexRef.current + 3));
  }, [spaces, spacesSlot, spacesFeed]);
  // Podcast cards (podcast prop, For You only). First slot fixed ahead of the viewer.
  const { episodes } = usePodcast(podcast);
  const [podcastSlot, setPodcastSlot] = useState(null);
  useEffect(() => {
    if (!podcast || podcastSlot != null || !episodes.length) return;
    setPodcastSlot(Math.max(5, visibleIndexRef.current + 5));
  }, [podcast, podcastSlot, episodes]);
  // Sponsor ads (sponsors prop). Slots stay ahead of a viewer who already scrolled.
  const feedAds = useFeedAds(sponsors);
  const [adsFrom, setAdsFrom] = useState(null);
  useEffect(() => {
    if (!feedAds || adsFrom != null) return;
    const at = visibleIndexRef.current;
    setAdsFrom(at === 0 ? 0 : at + 2);
    if (at === 0 && feedAds.first) requestAnimationFrame(() => containerRef.current?.scrollTo({ top: 0, behavior: 'instant' }));
  }, [feedAds, adsFrom]);
  const displayItems = useMemo(() => {
    const ad = (count) => { const a = adsFrom == null ? null : adAfter(feedAds, count, adsFrom); return a ? [{ post: { type: 'sponsor', id: `sponsor-${a.id}`, ad: a }, instanceKey: `sponsor-${count}` }] : []; };
    if (adsFrom == null && !merchSlots && spacesSlot == null && podcastSlot == null) return items;
    const out = [...ad(0)];
    items.forEach((it, i) => {
      out.push(it, ...ad(i + 1));
      if (spacesSlot === i + 1) out.push({ post: { type: 'spaces', id: 'spaces-card' }, instanceKey: 'spaces-card' });
      const p = podcastSlot != null && i + 1 >= podcastSlot && (i + 1 - podcastSlot) % PODCAST_EVERY === 0 ? episodes[(i + 1 - podcastSlot) / PODCAST_EVERY] : null;
      if (p) out.push({ post: { type: 'podcast', id: `podcast-${p.slug}`, episode: p }, instanceKey: `podcast-${p.slug}` });
      const k = merchSlots ? merchSlots.indexOf(i + 1) : -1;
      const product = k >= 0 ? merchProducts[k] : null;
      if (product && !merchHidden.has(product.slug)) out.push({ post: { type: 'merch', id: `merch-${product.slug}`, product }, instanceKey: `merch-${k}-${product.slug}` });
    });
    return out;
  }, [items, merchSlots, merchProducts, merchHidden, spacesSlot, podcastSlot, episodes, feedAds, adsFrom]);
  const hideMerch = useCallback((slug) => setMerchHidden((prev) => new Set(prev).add(slug)), []);

  // Scroll to initialIndex once the feed container has mounted (it only
  // mounts after the playback check resolves).
  const didInitialScrollRef = useRef(false);
  useEffect(() => {
    if (didInitialScrollRef.current || !initialIndex || !containerRef.current) return;
    didInitialScrollRef.current = true;
    // Use instant scroll so there's no animation on first load
    containerRef.current.scrollTop = initialIndex * containerRef.current.clientHeight;
  }, [playbackDisabled, initialIndex, items.length]);

  // Append a shuffled loop when nearing the end
  const onNeedMoreRef = useRef(onNeedMore);
  onNeedMoreRef.current = onNeedMore;
  const loadingMoreRef = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const maybeRefill = useCallback((currentIndex, totalItems) => {
    if (totalItems - currentIndex <= REFILL_THRESHOLD && posts.length > 0) {
      if (onNeedMoreRef.current) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        Promise.resolve(onNeedMoreRef.current()).catch(() => null).then((more) => {
          if (more === false) return; // stale result (the viewer changed meanwhile): ignore it
          // Never append an item that is already in the feed.
          const have = new Set(itemsRef.current.map((it) => String(it.post.id)));
          const fresh = Array.isArray(more) ? more.filter((p) => !have.has(String(p.id)) && have.add(String(p.id))) : [];
          if (fresh.length) {
            // Ranked page: keep its order, drop a song in after every 6 videos.
            const songs = shuffle(posts.filter(p => p.type === 'music'));
            const mixed = [];
            fresh.forEach((v, i) => { mixed.push(v); if ((i + 1) % 6 === 0 && songs.length) mixed.push(songs.shift()); });
            loopCountRef.current += 1;
            setItems(prev => [...prev, ...wrapPosts(mixed, loopCountRef.current)]);
          } else {
            appendShuffledLoop();
          }
        }).finally(() => { loadingMoreRef.current = false; });
        return;
      }
      appendShuffledLoop();
    }
    function appendShuffledLoop() {
      loopCountRef.current += 1;
      // Reshuffle videos, keep songs spaced out (one after every 6 videos).
      const videos = shuffle(posts.filter(p => p.type !== 'music'));
      const songs = shuffle(posts.filter(p => p.type === 'music'));
      const mixed = [];
      videos.forEach((v, i) => { mixed.push(v); if ((i + 1) % 6 === 0 && songs.length) mixed.push(songs.shift()); });
      setItems(prev => [...prev, ...wrapPosts(mixed.length ? mixed : shuffle(posts), loopCountRef.current)]);
    }
  }, [posts]);

  // Latest callbacks in refs, so the observer isn't rebuilt mid-swipe when a
  // parent passes a new inline function (a fresh observer re-reports every card).
  const onTopChangeRef = useRef(onTopChange);
  onTopChangeRef.current = onTopChange;
  const maybeRefillRef = useRef(maybeRefill);
  maybeRefillRef.current = maybeRefill;

  // IntersectionObserver to track visible post
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          // isIntersecting is true for ANY partly visible card; only the
          // one that's at least 60% on screen is "the" visible card.
          if (entry.intersectionRatio >= 0.6) {
            const index = parseInt(entry.target.dataset.index, 10);
            setVisibleIndex(index);
            onTopChangeRef.current?.(index === 0);
            maybeRefillRef.current(index, container.children.length);
          }
        });
      },
      { threshold: 0.6 }
    );

    Array.from(container.children).forEach(child => observer.observe(child));
    return () => observer.disconnect();
    // playbackDisabled: the feed container only mounts once the playback check
    // resolves. Without it, posts that loaded first left the observer unattached
    // and visibleIndex stuck at 0 (first video kept playing while swiping).
  }, [displayItems, playbackDisabled]);

  // Blunt site-wide circuit breaker (2026-09-23) — when on, no VerticalVideo
  // (and therefore no <video>/<MuxPlayer>) ever mounts, for anyone, full
  // stop. Independent of Mux-level state, visibility, membership, or the
  // content-lockdown system. `playbackDisabled === null` means the check
  // hasn't resolved yet — render nothing rather than flash content first.
  if (playbackDisabled !== false) {
    return (
      <div className="h-[100svh] w-full flex items-center justify-center bg-black text-center px-6">
        {playbackDisabled && (
          <p className="text-white/40 text-sm">Video playback is temporarily unavailable.</p>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-[100svh] w-full overflow-y-scroll snap-y snap-mandatory bg-black [overflow-anchor:none] [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      style={{ scrollBehavior: 'smooth' }}
    >
      {displayItems.map(({ post, instanceKey }, index) => post.type === 'spaces' ? (
        <SpacesFeedCards key={instanceKey} live={spacesFeed.live} replays={spacesFeed.replays} index={index} />
      ) : post.type === 'sponsor' ? (
        <SponsorFeedCard key={instanceKey} ad={post.ad} index={index} isVisible={index === visibleIndex} />
      ) : post.type === 'podcast' ? (
        <PodcastFeedCard key={instanceKey} episode={post.episode} index={index} isVisible={index === visibleIndex} />
      ) : post.type === 'merch' ? (
        <MerchReelCard
          key={instanceKey}
          product={post.product}
          index={index}
          isVisible={index === visibleIndex}
          onHide={hideMerch}
        />
      ) : post.type === 'music' ? (
        <MusicFeedCard
          key={instanceKey}
          post={post}
          index={index}
          isVisible={index === visibleIndex}
          onLoginRequest={onLoginRequest}
        />
      ) : (
        <VerticalVideo
          key={instanceKey}
          post={post}
          index={index}
          isVisible={index === visibleIndex}
          onLoginRequest={onLoginRequest}
          aspectRatio={aspectRatio}
        />
      ))}
    </div>
  );
};

export default VerticalVideoFeed;
