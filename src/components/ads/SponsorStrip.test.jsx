import { describe, expect, it } from 'vitest';
import { bannerAllowed, pickAd } from './SponsorStrip';

describe('sponsor strip', () => {
  it('stays off money, sign-in and ad pages', () => {
    for (const p of ['/', '/ads', '/admin/ads', '/pay/x', '/billing', '/donate', '/payx', '/memberships', '/live-stream/1']) expect(bannerAllowed(p)).toBe(false);
    for (const p of ['/browse', '/explore', '/adsense', '/library']) expect(bannerAllowed(p)).toBe(true);
  });
  it('gives every sponsor a turn', () => {
    const ads = [{ id: 1 }, { id: 2 }];
    expect([0, 60e3, 120e3].map((t) => pickAd(ads, t).id)).toEqual([1, 2, 1]);
    expect(pickAd([], 0)).toBe(null);
  });
});
