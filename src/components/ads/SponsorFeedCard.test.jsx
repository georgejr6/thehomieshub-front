import { describe, expect, it } from 'vitest';
import { adAfter } from './SponsorFeedCard';

const run = (feed, posts, from) => Array.from({ length: posts + 1 }, (_, i) => adAfter(feed, i, from)?.id ?? '-').join('');
const ads = [{ id: 1 }, { id: 2 }];

describe('feed ad slots', () => {
  it('shows an ad after every N posts and takes turns', () => expect(run({ first: false, every: 3, ads }, 9)).toBe('---1--2--1'));
  it('can open with an ad', () => expect(run({ first: true, every: 3, ads }, 6)).toBe('1--2--1'));
  it('never inserts above a viewer who already scrolled', () => expect(run({ first: true, every: 3, ads }, 6, 4)).toBe('------1'));
  it('does nothing without ads', () => expect(adAfter(null, 0)).toBe(null));
});
