import { describe, it, expect } from 'vitest';
import { clipResultState, isTooLong, safeHref, timeLeft, ugcBlockMessage, uploadErrorMessage, unwrap } from './ugc';

describe('ugc helpers', () => {
  it('unwraps the API envelope and bare bodies', () => {
    expect(unwrap({ data: { status: true, result: { allowed: true } } })).toEqual({ allowed: true });
    expect(unwrap({ data: { allowed: false } })).toEqual({ allowed: false });
  });

  it('allows a little container rounding over 60 s', () => {
    expect(isTooLong(60.04)).toBe(false);
    expect(isTooLong(61)).toBe(true);
    expect(isTooLong(null)).toBe(false);
    expect(isTooLong(90, 120)).toBe(false);
  });

  it('explains every block reason', () => {
    expect(ugcBlockMessage('ugc_account_too_new', { daysLeft: 2 })).toMatch(/in 2 days/);
    expect(ugcBlockMessage('ugc_account_too_new', { daysLeft: 1 })).toMatch(/in 1 day\./);
    expect(ugcBlockMessage('ugc_daily_limit')).toMatch(/Try again tomorrow/);
    expect(ugcBlockMessage('ugc_daily_limit', { serverMessage: '5/5 clips today.' })).toBe('5/5 clips today.');
    expect(ugcBlockMessage('too_large')).toMatch(/300 MB/);
    expect(ugcBlockMessage('ugc_verify_email')).toMatch(/Verify your email/);
    expect(ugcBlockMessage('ugc_members_only_video')).toMatch(/members/);
    expect(ugcBlockMessage('too_long')).toMatch(/longer than 60 seconds/);
    expect(ugcBlockMessage('something_else')).toBeNull();
  });

  it('maps upload errors to friendly text', () => {
    const err = { response: { data: { error: { code: 'ugc_daily_limit' } } } };
    expect(uploadErrorMessage(err)).toMatch(/Try again tomorrow/);
    const tooNew = { response: { data: { message: 'x', error: { code: 'ugc_account_too_new', daysLeft: 3 } } } };
    expect(uploadErrorMessage(tooNew)).toMatch(/in 3 days/);
    expect(uploadErrorMessage({ message: 'boom' })).toBe('boom');
  });

  it('turns upload status + review into what the uploader sees', () => {
    expect(clipResultState({ status: 'rejected', rejectedReason: 'too_long' })).toEqual({ kind: 'rejected', done: true, reason: 'too_long' });
    expect(clipResultState({ status: 'ready', reviewStatus: 'rejected' })).toEqual({ kind: 'rejected', done: true, reason: null });
    expect(clipResultState({ status: 'asset_created', reviewStatus: 'pending' })).toEqual({ kind: 'review', done: false });
    expect(clipResultState({ status: 'ready', reviewStatus: 'flagged', contentId: 'r1' })).toEqual({ kind: 'review', done: true });
    expect(clipResultState({ status: 'ready', reviewStatus: 'approved', contentId: 'r1' })).toEqual({ kind: 'approved', done: true });
    expect(clipResultState({ status: 'ready', reviewStatus: 'approved' })).toEqual({ kind: 'processing', done: false });
    expect(clipResultState({ status: 'errored' }).kind).toBe('error');
    // Reviewed upload that's "ready" but has no verdict / no saved clip yet: keep polling.
    expect(clipResultState({ status: 'ready' }, { reviewed: true })).toEqual({ kind: 'processing', done: false });
    expect(clipResultState({ status: 'ready' }, { reviewed: false })).toEqual({ kind: 'approved', done: true });
    expect(clipResultState({ status: 'created' })).toEqual({ kind: 'processing', done: false });
  });

  it('counts down to the end', () => {
    const now = Date.UTC(2026, 0, 1);
    const t = timeLeft(new Date(now + 90061000).toISOString(), now);
    expect(t).toMatchObject({ ended: false, days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(timeLeft(new Date(now - 1).toISOString(), now).ended).toBe(true);
    expect(timeLeft('nope', now)).toBeNull();
  });

  it('only renders http(s) and app-relative links', () => {
    expect(safeHref('/music/mwosa/song')).toBe('/music/mwosa/song');
    expect(safeHref('https://thehomies.app/song/1')).toBe('https://thehomies.app/song/1');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('//evil.com')).toBeNull();
  });
});
