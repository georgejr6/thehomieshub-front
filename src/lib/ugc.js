// Short clips from any signed-in account (UGC), the weekly sound challenge and
// the admin clip review queue. Backend: homieshub-backend /api/mux/ugc-eligibility,
// /api/mux/uploads, /api/challenges, /api/admin/ugc-review.
import api from '@/api/homieshub';
import { apiErrorCode } from '@/lib/apiErrors';

export const CLIP_MAX_SECONDS = 60;
export const DAILY_CLIP_LIMIT = 3;

// Responses come wrapped ({status, message, result}); accept a bare body too.
export const unwrap = (resp) => {
  const d = resp?.data;
  if (d && typeof d === 'object' && d.result !== undefined && d.result !== null) return d.result;
  return d ?? null;
};

export async function getUgcEligibility() {
  const r = unwrap(await api.get('/mux/ugc-eligibility'));
  if (!r || typeof r !== 'object') return null;
  return {
    allowed: !!r.allowed,
    reason: r.reason || null,
    daysLeft: Number.isFinite(Number(r.daysLeft)) ? Number(r.daysLeft) : null,
    remainingToday: Number.isFinite(Number(r.remainingToday)) ? Number(r.remainingToday) : null,
    maxSeconds: Number(r.maxSeconds) > 0 ? Number(r.maxSeconds) : CLIP_MAX_SECONDS,
  };
}

export async function getCurrentChallenge() {
  const r = unwrap(await api.get('/challenges/current'));
  return {
    challenge: r?.challenge || null,
    entries: Array.isArray(r?.entries) ? r.entries : [],
  };
}

export async function createClipUpload(body) {
  const r = unwrap(await api.post('/mux/uploads', body));
  const upload = r?.upload;
  if (!upload?.id || !upload?.url) throw new Error('Upload session not created');
  return upload;
}

export async function getUploadStatus(id) {
  const r = unwrap(await api.get(`/mux/uploads/${encodeURIComponent(id)}`));
  const upload = r?.upload || r || {};
  const review = upload.review || r?.review || null;
  return {
    status: upload.status || null,
    contentId: upload.contentId || null,
    contentType: upload.contentType || null,
    reviewStatus: review?.status || null,
    rejectedReason: review?.rejectedReason || upload.rejectedReason || r?.rejectedReason || null,
  };
}

export async function listClipReview(status = 'pending') {
  const r = unwrap(await api.get('/admin/ugc-review', { params: { status } }));
  if (Array.isArray(r)) return r;
  if (Array.isArray(r?.clips)) return r.clips;
  if (Array.isArray(r?.items)) return r.items;
  return [];
}

export async function decideClip(id, action) {
  return unwrap(await api.post(`/admin/ugc-review/${encodeURIComponent(id)}`, { action }));
}

export async function pickChallengeWinner(challengeId, reelId) {
  return unwrap(await api.post(`/admin/challenges/${encodeURIComponent(challengeId)}/winner`, { reelId }));
}

// ── Messages ───────────────────────────────────────────────────────────────

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Friendly line for a "not allowed" eligibility answer or an upload error code. */
export function ugcBlockMessage(reason, { daysLeft, maxSeconds = CLIP_MAX_SECONDS } = {}) {
  switch (reason) {
    case 'ugc_verify_email':
      return 'Verify your email to post clips.';
    case 'ugc_account_too_new':
      return Number(daysLeft) > 0
        ? `New accounts can post clips after a few days. You can post clips in ${plural(Number(daysLeft), 'day')}.`
        : 'New accounts can post clips after a few days. Check back soon.';
    case 'ugc_daily_limit':
      return `${DAILY_CLIP_LIMIT}/${DAILY_CLIP_LIMIT} clips today. Try again tomorrow.`;
    case 'ugc_disabled':
      return 'Clip posting is paused right now. Check back soon.';
    case 'ugc_members_only_video':
      return `Long videos are for members. Free accounts can post clips up to ${maxSeconds} seconds.`;
    case 'too_long':
      return `That clip is longer than ${maxSeconds} seconds, so it wasn't posted. Trim it and try again.`;
    default:
      return null;
  }
}

export function uploadErrorMessage(err) {
  const code = apiErrorCode(err);
  return ugcBlockMessage(code, { daysLeft: err?.response?.data?.daysLeft ?? err?.response?.data?.result?.daysLeft })
    || err?.response?.data?.message
    || err?.message
    || 'Upload failed';
}

/**
 * What to tell the uploader after the file is in.
 * kind: 'processing' | 'review' | 'approved' | 'rejected' | 'error'
 */
export function clipResultState({ status, reviewStatus, rejectedReason, contentId } = {}, { reviewed = true } = {}) {
  if (status === 'errored' || status === 'cancelled') return { kind: 'error', done: true };
  if (reviewStatus === 'rejected') return { kind: 'rejected', done: true, reason: rejectedReason || null };
  if (reviewStatus === 'approved') {
    const live = status === 'ready' || !!contentId;
    return { kind: live ? 'approved' : 'processing', done: live };
  }
  if (reviewStatus === 'pending' || reviewStatus === 'flagged') return { kind: 'review', done: status === 'ready' };
  // No review info (members, or an older backend).
  if (status === 'ready') return { kind: reviewed ? 'review' : 'approved', done: true };
  return { kind: 'processing', done: false };
}

/** Reads a video file's duration (seconds) in the browser. null when it can't. */
export function readVideoDuration(file, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !file) { resolve(null); return; }
    let url = null;
    let settled = false;
    const video = document.createElement('video');
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      try { video.load(); } catch { /* ignore */ }
      if (url) URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      const d = video.duration;
      if (Number.isFinite(d) && d > 0) { finish(d); return; }
      // Some WebM/MediaRecorder files report Infinity until you seek to the end.
      video.ontimeupdate = () => {
        video.ontimeupdate = null;
        const d2 = video.duration;
        finish(Number.isFinite(d2) && d2 > 0 ? d2 : null);
      };
      try { video.currentTime = 1e7; } catch { finish(null); }
    };
    video.onerror = () => finish(null);
    try {
      url = URL.createObjectURL(file);
      video.src = url;
    } catch {
      finish(null);
    }
  });
}

/** Tolerance for container rounding (a 60.0 s export often reads 60.04). */
export const isTooLong = (seconds, max = CLIP_MAX_SECONDS) => Number.isFinite(seconds) && seconds > max + 0.5;

export function timeLeft(endsAt, now = Date.now()) {
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(end)) return null;
  const ms = Math.max(0, end - now);
  const s = Math.floor(ms / 1000);
  return {
    ended: ms <= 0,
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}

export const muxThumb = (playbackId, width = 360) =>
  playbackId ? `https://image.mux.com/${encodeURIComponent(playbackId)}/thumbnail.jpg?time=1&width=${width}` : null;

/** Only http(s) links, and relative app paths, are ever rendered as links. */
export function safeHref(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\')) return raw;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch { return null; }
}
