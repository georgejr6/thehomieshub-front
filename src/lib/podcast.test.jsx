import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addGuestHeard, askToSignIn, chapterAt, fmtClock, fmtLength, GUEST_SEC, guestDone, playedDelta, resetGuestHeardForTests, safeLink, savedPosition, savePosition, toTrack } from './podcast';
import { songPath } from './nowPlaying';

const ep = { slug: '001-x', title: 'T', cover: '/c.jpg', audio: '/a.mp3', duration: 6814, summary: 's' };
beforeEach(() => { localStorage.clear(); resetGuestHeardForTests(); });

describe('podcast', () => {
  it('formats hours', () => {
    expect(fmtClock(6814)).toBe('1:53:34'); expect(fmtClock(75)).toBe('1:15');
    expect(fmtLength(6814)).toBe('1 hr 54 min'); expect(fmtLength(7200)).toBe('2 hr'); expect(fmtLength(600)).toBe('10 min');
  });
  it('lets a guest listen 2 to 5 minutes in total, and a refresh does not reset it', () => {
    expect(GUEST_SEC).toBeGreaterThanOrEqual(120); expect(GUEST_SEC).toBeLessThanOrEqual(300);
    expect(addGuestHeard(GUEST_SEC - 1)).toBe(false); expect(guestDone()).toBe(false);
    expect(addGuestHeard(1)).toBe(true);
    resetGuestHeardForTests(); // = page reload
    expect(guestDone()).toBe(true);
  });
  it('counts played time, not seeks', () => {
    expect(playedDelta(10, 10.25)).toBe(0.25); expect(playedDelta(10, 3000)).toBe(0); expect(playedDelta(10, 5)).toBe(0);
  });
  it('remembers the spot per episode', () => {
    savePosition('a', 181.7); savePosition('b', 60);
    expect(savedPosition('a')).toBe(181); savePosition('a', 0); expect(savedPosition('a')).toBe(0); expect(savedPosition('b')).toBe(60);
  });
  it('finds the current chapter', () => {
    const c = [{ t: 0 }, { t: 366 }, { t: 547 }];
    expect(chapterAt(c, 0)).toBe(0); expect(chapterAt(c, 400)).toBe(1); expect(chapterAt(c, 9999)).toBe(2); expect(chapterAt([], 5)).toBe(-1);
  });
  it('sign-in prompt returns to the episode', () => {
    const on = vi.fn(); window.addEventListener('hh:signup-prompt', on);
    askToSignIn(toTrack(ep));
    expect(on.mock.calls[0][0].detail).toMatchObject({ kind: 'podcast', redirect: '/podcast/001-x?resume=1' });
    window.removeEventListener('hh:signup-prompt', on);
  });
  it('now-playing links go to the episode page', () => expect(songPath(toTrack(ep))).toBe('/podcast/001-x'));
  it('only https links', () => { expect(safeLink('javascript:alert(1)')).toBeNull(); expect(safeLink('https://a.b')).toBe('https://a.b'); });
});
