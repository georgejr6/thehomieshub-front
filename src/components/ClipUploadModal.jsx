import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/use-toast';
import {
  AlertCircle, CheckCircle2, Clock, Crown, Film, Hash, Loader2, Lock, Mail, Music2, ShieldCheck, UploadCloud, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import api from '@/api/homieshub';
import { useAuth } from '@/contexts/AuthContext';
import { apiErrorCode } from '@/lib/apiErrors';
import {
  CLIP_MAX_SECONDS, MAX_UPLOAD_BYTES, RULES_TEXT, clipResultState, createClipUpload, getUgcEligibility, getUploadStatus,
  isTooLong, readVideoDuration, ugcBlockMessage, uploadErrorMessage,
} from '@/lib/ugc';

const POLL_MS = 3000;
const POLL_MAX_MS = 4 * 60 * 1000;

const fmtDuration = (s) => {
  if (!Number.isFinite(s)) return '';
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m ? `${m}:${String(r).padStart(2, '0')}` : `${r} s`;
};

// ── Verify email inline (same endpoints as EmailVerifyGate) ────────────────
const VerifyEmailInline = ({ email, onVerified }) => {
  const { refreshMe } = useAuth();
  const { toast } = useToast();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      await api.post('/auth/verify-email/send', {});
      setSent(true);
      toast({ title: 'Code sent', description: email ? `Check ${email}` : 'Check your email.' });
    } catch (err) {
      const s = err?.response?.status;
      if (s === 429) setSent(true);
      toast({ title: s === 429 ? 'Code already sent' : 'Could not send the code', description: err?.response?.data?.message || 'Try again in a minute.', variant: s === 429 ? 'default' : 'destructive' });
    } finally { setBusy(false); }
  };

  const confirm = async () => {
    if (!/^\d{6}$/.test(code.trim())) { toast({ title: 'Enter the 6-digit code', variant: 'destructive' }); return; }
    setBusy(true);
    try {
      await api.post('/auth/verify-email/confirm', { code: code.trim() });
      toast({ title: 'Email verified' });
      await refreshMe?.();
      onVerified?.();
    } catch (err) {
      toast({ title: 'Invalid code', description: err?.response?.data?.message || 'Check the code and try again.', variant: 'destructive' });
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      {!sent ? (
        <Button onClick={send} disabled={busy} className="w-full h-11 bg-white text-black hover:bg-white/90 font-semibold">
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Mail className="h-4 w-4 mr-2" />}
          Email me a code
        </Button>
      ) : (
        <>
          <input
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="6-digit code"
            aria-label="Verification code"
            className="w-full h-11 rounded-lg bg-zinc-900 border border-zinc-700 px-4 text-center tracking-[0.4em] text-white placeholder:tracking-normal placeholder:text-zinc-600 outline-none focus:border-zinc-400"
          />
          <Button onClick={confirm} disabled={busy} className="w-full h-11 bg-white text-black hover:bg-white/90 font-semibold">
            {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Verify email
          </Button>
          <button type="button" onClick={send} disabled={busy} className="w-full text-xs text-zinc-500 hover:text-zinc-300 py-1">Resend code</button>
        </>
      )}
    </div>
  );
};

const BlockPanel = ({ eligibility, email, onRetry }) => {
  const reason = eligibility?.reason;
  const Icon = reason === 'ugc_verify_email' ? Mail : reason === 'ugc_daily_limit' || reason === 'ugc_account_too_new' ? Clock : AlertCircle;
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6 text-zinc-300" />
      </div>
      <p className="text-white font-semibold">
        {ugcBlockMessage(reason, { daysLeft: eligibility?.daysLeft, maxSeconds: eligibility?.maxSeconds, serverMessage: eligibility?.message })
          || eligibility?.message || "You can't post clips right now."}
      </p>
      {reason === 'ugc_verify_email' && <VerifyEmailInline email={email} onVerified={onRetry} />}
      {reason === 'ugc_daily_limit' && <p className="text-xs text-zinc-500">The count resets every day.</p>}
    </div>
  );
};

const TypeOption = ({ active, locked, onClick, icon: Icon, title, sub }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(
      'block flex-1 min-w-0 rounded-xl border p-3 text-left transition-colors',
      active ? 'border-white bg-white text-black' : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500',
    )}
  >
    <span className="flex items-center gap-2 font-semibold text-sm">
      <Icon className="w-4 h-4 shrink-0" />
      <span className="truncate">{title}</span>
      {locked && <Lock className="w-3.5 h-3.5 shrink-0 ml-auto" aria-label="Members only" />}
    </span>
    <span className={cn('block text-xs mt-1', active ? 'text-black/70' : 'text-zinc-500')}>{sub}</span>
  </button>
);

/**
 * Upload a short clip (any signed-in account, with guardrails) or a long
 * video (members). `challenge` presets the weekly sound challenge entry.
 */
const ClipUploadModal = ({ isOpen, onOpenChange, challenge = null, onPosted }) => {
  const { user, isPremium } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isMember = !!(isPremium || user?.isAdmin);

  const [eligibility, setEligibility] = useState(null);
  const [eligLoading, setEligLoading] = useState(false);
  const [eligError, setEligError] = useState(false);

  // phase: pick | details | uploading | result
  const [phase, setPhase] = useState('pick');
  const [kind, setKind] = useState('reel');
  const [showUpsell, setShowUpsell] = useState(false);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [duration, setDuration] = useState(null);
  const [checking, setChecking] = useState(false);
  const [fileError, setFileError] = useState('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState([]);
  const [hashInput, setHashInput] = useState('');
  const [rules, setRules] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null); // { kind, contentId, reason }
  const fileRef = useRef(null);
  const pollRef = useRef(null);
  const aliveRef = useRef(true);
  // Bumped on reset/close: a poll loop (or upload) from an older generation stops.
  const genRef = useRef(0);
  const reviewedRef = useRef(true);
  const resetTimerRef = useRef(null);

  const maxSeconds = eligibility?.maxSeconds || CLIP_MAX_SECONDS;
  const challengeTag = (challenge?.hashtag || '').replace(/^#/, '').trim();

  const loadEligibility = useCallback(async () => {
    if (!user) return;
    setEligLoading(true); setEligError(false);
    try {
      const e = await getUgcEligibility(challenge?._id || null);
      if (aliveRef.current) setEligibility(e);
    } catch (err) {
      if (!aliveRef.current) return;
      // Members keep uploading even if the check is unavailable.
      if (isMember) setEligibility({ allowed: true, reason: null, remainingToday: null, maxSeconds: CLIP_MAX_SECONDS });
      else setEligError(true);
    } finally {
      if (aliveRef.current) setEligLoading(false);
    }
  }, [user, isMember, challenge?._id]);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; genRef.current += 1; clearTimeout(pollRef.current); clearTimeout(resetTimerRef.current); };
  }, []);


  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const resetAll = useCallback(() => {
    genRef.current += 1;
    clearTimeout(pollRef.current);
    setPhase('pick'); setKind('reel'); setShowUpsell(false);
    setFile(null); setPreviewUrl(null); setDuration(null); setFileError(''); setChecking(false);
    setTitle(''); setCaption(''); setHashtags(challengeTag ? [challengeTag] : []); setHashInput(''); setRules(false);
    setProgress(0); setResult(null); setEligibility(null); setEligError(false);
    if (fileRef.current) fileRef.current.value = '';
  }, [challengeTag]);

  // Closing stops any poll right away; the visible reset waits for the close
  // animation. Reopening (even within that window) starts from a clean state.
  useEffect(() => {
    clearTimeout(resetTimerRef.current);
    if (isOpen) {
      resetAll();
      loadEligibility();
      return undefined;
    }
    genRef.current += 1;
    clearTimeout(pollRef.current);
    resetTimerRef.current = setTimeout(resetAll, 300);
    return () => clearTimeout(resetTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const chooseVideo = () => {
    if (challenge) return;
    if (!isMember) { setShowUpsell(true); return; }
    setShowUpsell(false); setKind('video'); setFileError('');
  };
  const chooseClip = () => { setShowUpsell(false); setKind('reel'); };

  const pickFile = async (f) => {
    setFileError('');
    if (!f) return;
    if (!f.type?.startsWith('video/')) { setFileError('Pick a video file (MP4, MOV, WebM).'); return; }
    if (f.size > MAX_UPLOAD_BYTES) {
      setFileError(ugcBlockMessage('too_large'));
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    const gen = genRef.current;
    setChecking(true);
    const d = await readVideoDuration(f);
    if (!aliveRef.current || gen !== genRef.current) return;
    setChecking(false);
    if (kind === 'reel' && isTooLong(d, maxSeconds)) {
      setFileError(`This video is ${fmtDuration(d)} long. Clips can be up to ${maxSeconds} seconds — trim it and try again.`);
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setDuration(d);
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setTitle((t) => t || f.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80));
    setPhase('details');
  };

  const addTag = () => {
    const tag = hashInput.trim().replace(/^#/, '').replace(/\s+/g, '');
    if (tag && !hashtags.includes(tag) && hashtags.length < 10) setHashtags((h) => [...h, tag]);
    setHashInput('');
  };
  const onTagKey = (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') { e.preventDefault(); addTag(); }
    else if (e.key === 'Backspace' && !hashInput && hashtags.length) {
      setHashtags((h) => (h[h.length - 1] === challengeTag ? h : h.slice(0, -1)));
    }
  };

  const poll = useCallback((id, startedAt, gen) => {
    const stale = () => !aliveRef.current || gen !== genRef.current;
    const tick = async () => {
      if (stale()) return;
      try {
        const s = await getUploadStatus(id);
        if (stale()) return;
        const state = clipResultState(s, { reviewed: reviewedRef.current });
        setResult({ ...state, contentId: s.contentId });
        if (state.done) return;
      } catch { /* keep the last state; try again */ }
      if (stale()) return;
      if (Date.now() - startedAt > POLL_MAX_MS) {
        setResult((r) => ({ ...(r || {}), done: true, timedOut: true }));
        return;
      }
      pollRef.current = setTimeout(tick, POLL_MS);
    };
    tick();
  }, []);

  const handleUpload = async () => {
    if (!file) return;
    if (!title.trim()) { toast({ title: 'Add a title', variant: 'destructive' }); return; }
    if (!rules) { toast({ title: 'Please confirm the content rules', variant: 'destructive' }); return; }
    if (file.size > MAX_UPLOAD_BYTES) { toast({ title: 'File too large', description: ugcBlockMessage('too_large'), variant: 'destructive' }); return; }
    const gen = genRef.current;
    setPhase('uploading'); setProgress(0);
    try {
      const body = {
        contentType: kind,
        title: title.trim().slice(0, 120),
        caption: caption.trim(),
        description: caption.trim(),
        hashtags,
        rulesAccepted: true,
      };
      if (challenge?._id && kind === 'reel') body.challengeId = challenge._id;
      const upload = await createClipUpload(body);
      // The server says whether this upload goes through clip review
      // (free clips AND every challenge entry); older servers don't say.
      reviewedRef.current = typeof upload.ugc === 'boolean' ? upload.ugc : (!isMember || !!body.challengeId);
      setProgress(2);
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', upload.url, true);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.max(2, Math.round((e.loaded / e.total) * 100))); };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (HTTP ${xhr.status})`)));
        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.send(file);
      });
      if (!aliveRef.current || gen !== genRef.current) return;
      setProgress(100);
      setResult({ kind: 'processing', done: false });
      setPhase('result');
      onPosted?.(upload);
      poll(upload.id, Date.now(), gen);
    } catch (err) {
      if (!aliveRef.current || gen !== genRef.current) return;
      setPhase('details');
      const msg = uploadErrorMessage(err);
      toast({ title: "Couldn't post", description: msg, variant: 'destructive' });
      const code = apiErrorCode(err);
      if (typeof code === 'string' && code.startsWith('ugc_')) loadEligibility();
    }
  };

  const reset = () => {
    const keepKind = kind;
    resetAll();
    setKind(keepKind);
    loadEligibility();
  };

  const blocked = eligibility && !eligibility.allowed && !isMember;
  // Members always keep long video; their clip quota/limits still come from the server.
  const clipBlocked = eligibility && !eligibility.allowed && kind === 'reel';
  const remaining = eligibility?.remainingToday;

  const renderResult = () => {
    const k = result?.kind;
    const watchLink = result?.contentId ? `/watch/${result.contentId}` : null;
    if (k === 'rejected') {
      return (
        <div className="flex flex-col items-center text-center gap-4 py-8">
          <AlertCircle className="w-14 h-14 text-red-400" />
          <h2 className="text-xl font-bold text-white">Not posted</h2>
          <p className="text-zinc-400 max-w-sm">
            {ugcBlockMessage(result.reason, { maxSeconds }) || "This clip didn't pass the check, so it isn't public."}
          </p>
          <Button onClick={reset} className="bg-white text-black hover:bg-white/90 font-semibold">Try another clip</Button>
        </div>
      );
    }
    if (k === 'error') {
      return (
        <div className="flex flex-col items-center text-center gap-4 py-8">
          <AlertCircle className="w-14 h-14 text-red-400" />
          <h2 className="text-xl font-bold text-white">Processing failed</h2>
          <p className="text-zinc-400 max-w-sm">We couldn't process that file. Try exporting it again as MP4 and upload once more.</p>
          <Button onClick={reset} className="bg-white text-black hover:bg-white/90 font-semibold">Try again</Button>
        </div>
      );
    }
    if (k === 'approved') {
      return (
        <div className="flex flex-col items-center text-center gap-4 py-8">
          <CheckCircle2 className="w-14 h-14 text-green-500" />
          <h2 className="text-xl font-bold text-white">It's live</h2>
          <p className="text-zinc-400 max-w-sm">Your {kind === 'reel' ? 'clip' : 'video'} is up on The Homies.</p>
          <div className="flex flex-wrap gap-2 justify-center">
            {watchLink && (
              <Button asChild className="bg-white text-black hover:bg-white/90 font-semibold">
                <Link to={watchLink} state={{ username: user?.username }} onClick={() => onOpenChange(false)}>Watch it</Link>
              </Button>
            )}
            <Button variant="ghost" onClick={reset} className="text-zinc-300 hover:text-white hover:bg-white/10">Post another</Button>
          </div>
        </div>
      );
    }
    const inReview = k === 'review' || (reviewedRef.current && k === 'processing');
    return (
      <div className="flex flex-col items-center text-center gap-4 py-8">
        {inReview ? <ShieldCheck className="w-14 h-14 text-primary" /> : <Loader2 className="w-12 h-12 text-zinc-400 animate-spin" />}
        <h2 className="text-xl font-bold text-white">{inReview ? 'Posted' : 'Processing…'}</h2>
        <p className="text-zinc-400 max-w-sm">
          {inReview
            ? "It'll appear once it passes a quick check."
            : 'Your video is processing. It usually takes a minute or two.'}
        </p>
        {!result?.done && inReview && (
          <p className="text-xs text-zinc-500 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Processing…</p>
        )}
        <div className="flex flex-wrap gap-2 justify-center">
          <Button onClick={() => onOpenChange(false)} className="bg-white text-black hover:bg-white/90 font-semibold">Done</Button>
          <Button variant="ghost" onClick={reset} className="text-zinc-300 hover:text-white hover:bg-white/10">Post another</Button>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => { if (!o && phase === 'uploading') return; onOpenChange(o); }}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-lg max-h-[92dvh] overflow-y-auto bg-zinc-950 border-zinc-800 text-white p-0">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-zinc-800 text-left">
          <DialogTitle className="flex items-center gap-2 text-white text-lg">
            <Film className="w-5 h-5 text-zinc-400" />
            {challenge ? 'Make your clip' : 'Post a clip'}
          </DialogTitle>
          <DialogDescription className="text-zinc-500 text-xs">
            {challenge
              ? <>Sound challenge: <span className="text-zinc-300">{challenge.songTitle || challenge.title}</span></>
              : `Short clips up to ${maxSeconds} seconds.`}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4">
          {!user ? (
            <p className="text-zinc-400 text-sm">Sign in to post clips.</p>
          ) : eligLoading && !eligibility ? (
            <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 text-zinc-500 animate-spin" /></div>
          ) : eligError ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 text-center space-y-3">
              <p className="text-white font-semibold">Clip posting isn't available right now.</p>
              <Button variant="ghost" onClick={loadEligibility} className="text-zinc-300 hover:text-white hover:bg-white/10">Try again</Button>
            </div>
          ) : phase === 'result' ? (
            renderResult()
          ) : phase === 'uploading' ? (
            <div className="py-10 space-y-4">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-400">{progress < 2 ? 'Getting ready…' : progress < 100 ? 'Uploading…' : 'Finishing…'}</span>
                <span className="text-white font-medium">{progress}%</span>
              </div>
              <div className="w-full bg-zinc-800 rounded-full h-1.5" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-1.5 rounded-full bg-white transition-all duration-200" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-zinc-500">Keep this window open until the upload finishes.</p>
            </div>
          ) : (
            <>
              {/* Type */}
              {!challenge && (
                <div className="flex gap-2">
                  <TypeOption active={kind === 'reel' && !showUpsell} onClick={chooseClip} icon={Film} title={`Clip (up to ${maxSeconds} s)`} sub="Free for every account" />
                  <TypeOption active={kind === 'video' || showUpsell} locked={!isMember} onClick={chooseVideo} icon={Crown} title="Video" sub={isMember ? 'Any length' : 'Members only'} />
                </div>
              )}

              {showUpsell ? (
                <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 space-y-3">
                  <p className="font-semibold text-white flex items-center gap-2"><Lock className="w-4 h-4" /> Long videos and going live are for members</p>
                  <p className="text-sm text-zinc-300">Become a member to post full-length videos and go live. Clips up to {maxSeconds} seconds stay free.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => { onOpenChange(false); navigate('/memberships'); }} className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold">
                      See memberships
                    </Button>
                    <Button variant="ghost" onClick={chooseClip} className="text-zinc-300 hover:text-white hover:bg-white/10">Post a clip instead</Button>
                  </div>
                </div>
              ) : (blocked || clipBlocked) ? (
                <BlockPanel eligibility={eligibility} email={user?.email} onRetry={loadEligibility} />
              ) : phase === 'pick' ? (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0]); }}
                    disabled={checking}
                    className="w-full flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-700 hover:border-zinc-500 bg-zinc-900 py-10 px-4 transition-colors"
                  >
                    {checking ? <Loader2 className="w-10 h-10 text-zinc-500 animate-spin mb-3" /> : <UploadCloud className="w-10 h-10 text-zinc-500 mb-3" />}
                    <span className="text-white font-semibold">{checking ? 'Checking the video…' : kind === 'reel' ? 'Pick a clip' : 'Pick a video'}</span>
                    <span className="text-xs text-zinc-500 mt-1">
                      {kind === 'reel' ? `Up to ${maxSeconds} seconds · vertical 9:16 looks best` : 'MP4, MOV or WebM'}
                    </span>
                  </button>
                  <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
                  {fileError && (
                    <p role="alert" className="text-sm text-red-400 flex items-start gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{fileError}</p>
                  )}
                  {kind === 'reel' && !isMember && Number.isFinite(remaining) && (
                    <p className="text-xs text-zinc-500">{remaining} {remaining === 1 ? 'clip' : 'clips'} left today.</p>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    {previewUrl && <video src={previewUrl} muted playsInline className="w-14 h-20 rounded object-cover bg-black shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white truncate">{file?.name}</p>
                      <p className="text-xs text-zinc-500">{[fmtDuration(duration), file ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : ''].filter(Boolean).join(' · ')}</p>
                    </div>
                    <button type="button" onClick={reset} aria-label="Remove file" className="p-2 text-zinc-500 hover:text-zinc-300"><X className="w-4 h-4" /></button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="clip-title" className="text-sm text-zinc-300">Title <span className="text-red-500">*</span></Label>
                    <Input id="clip-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Give it a title" className="bg-zinc-900 border-zinc-700 text-white placeholder:text-zinc-600 h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="clip-caption" className="text-sm text-zinc-300">Caption</Label>
                    <textarea id="clip-caption" value={caption} maxLength={500} onChange={(e) => setCaption(e.target.value)} rows={2} placeholder="Say something about it" className="w-full rounded-md bg-zinc-900 border border-zinc-700 text-white placeholder:text-zinc-600 px-3 py-2.5 text-sm resize-none focus:outline-none focus:border-zinc-400" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="clip-tags" className="text-sm text-zinc-300">Hashtags</Label>
                    <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-700 rounded-md px-3 h-11 focus-within:border-zinc-400">
                      <Hash className="w-4 h-4 text-zinc-500 shrink-0" />
                      <input id="clip-tags" value={hashInput} onChange={(e) => setHashInput(e.target.value)} onKeyDown={onTagKey} onBlur={addTag} placeholder="Add tags" className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-600 outline-none" />
                    </div>
                    {hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {hashtags.map((t) => (
                          <span key={t} className="flex items-center gap-1 bg-zinc-800 text-zinc-300 text-xs px-2.5 py-1 rounded-full border border-zinc-700">
                            #{t}
                            {t !== challengeTag && (
                              <button type="button" aria-label={`Remove #${t}`} onClick={() => setHashtags((h) => h.filter((x) => x !== t))} className="min-h-0 min-w-0 hover:text-red-400"><X className="w-3 h-3" /></button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <label htmlFor="clip-rules" className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-900 p-3 cursor-pointer">
                    <Checkbox id="clip-rules" checked={rules} onCheckedChange={(v) => setRules(v === true)} className="mt-0.5 border-zinc-500" />
                    <span className="text-sm text-zinc-200 leading-snug">
                      <Music2 className="inline w-3.5 h-3.5 mr-1 -mt-0.5 text-zinc-400" />{RULES_TEXT}
                    </span>
                  </label>
                  <p className="text-xs text-zinc-500 flex items-start gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    {kind === 'reel' && (!isMember || challenge) ? 'Clips are checked before they go public.' : 'Uploads are checked for the rules above.'}
                  </p>
                </>
              )}
            </>
          )}
        </div>

        {phase === 'details' && !showUpsell && !(blocked || clipBlocked) && (
          <div className="flex justify-end gap-2 px-5 py-4 border-t border-zinc-800">
            <Button variant="ghost" onClick={() => onOpenChange(false)} className="text-zinc-400 hover:text-white hover:bg-white/10">Cancel</Button>
            <Button onClick={handleUpload} disabled={!title.trim() || !rules} className="bg-white text-black hover:bg-white/90 font-semibold px-6 disabled:opacity-40">
              {challenge ? 'Post entry' : 'Post'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ClipUploadModal;
