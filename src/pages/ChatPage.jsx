import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { Hash, Megaphone, Menu, Users, X, Loader2, CornerDownRight, Globe, Trophy, MessageCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/hooks/useChat';
import ChannelSidebar from '@/components/chat/ChannelSidebar';
import MessageList from '@/components/chat/MessageList';
import Composer from '@/components/chat/Composer';
import DropZone from '@/components/chat/DropZone';
import MemberList from '@/components/chat/MemberList';
import MemberSearch from '@/components/chat/MemberSearch';
import ChatSettings from '@/components/chat/ChatSettings';
import ClaimNameBar from '@/components/chat/ClaimNameBar';
import PointsPill from '@/components/chat/perks/PointsPill';
import PerksSheet, { takePendingPerk } from '@/components/chat/perks/PerksSheet';
import ShoutoutTicker from '@/components/chat/perks/ShoutoutTicker';
import SponsorStrip from '@/components/ads/SponsorStrip';
import Celebration from '@/components/chat/perks/Celebration';
import Leaderboard from '@/components/chat/perks/Leaderboard';
import SendMoneySheet from '@/components/chat/SendMoneySheet';
import NowPlayingPill from '@/components/chat/NowPlayingPill';
import SendAsPushDialog from '@/components/chat/SendAsPushDialog';
import { canPushCampaigns } from '@/lib/pushCampaigns';
import Header from '@/components/Header';
import ChatAppRail, { readRailOpen, saveRailOpen } from '@/components/ChatAppRail';
import api from '@/api/homieshub';
import { cn } from '@/lib/utils';
import { UserMenuHost } from '@/components/chat/ContextMenu';

// Homies Chat — the Discord-style community chat, built into the app.
// Full-screen layout (server header, channel sidebar, messages, member
// list), backed by /api/chat + the /ws/chat realtime gateway.
export default function ChatPage({ onLoginRequest }) {
  const { user, loading } = useAuth();
  const { channelId, messageId } = useParams();
  const navigate = useNavigate();
  const { state, actions } = useChat({ enabled: !!user, activeChannelId: channelId });
  const [drawer, setDrawer] = useState(false);
  // Opts the chat (and its portals) out of the site's phone tap-target CSS (index.css).
  // Signed-in only: signed-out visitors get the site's sign-in dialog, which keeps the site sizing.
  useEffect(() => {
    if (!user) return undefined;
    document.body.classList.add('hh-chat-open');
    return () => document.body.classList.remove('hh-chat-open');
  }, [user]);
  // Phones: the on-screen keyboard only shrinks the *visible* viewport, so a
  // plain fixed/inset-0 chat slid under it (header pushed off, the page behind
  // scrolling instead of the messages). Pin the chat to the visible area.
  const rootRef = useRef(null);
  const chatReady = !loading && !!user;
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    let frame = 0;
    const apply = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = rootRef.current;
        if (!el) return;
        el.style.top = ''; el.style.height = ''; el.style.bottom = '';
        // Its normal top: 0 on phones, below the app header (md:top-14) on wider screens.
        const top = parseFloat(getComputedStyle(el).top) || 0;
        el.style.top = `${Math.round(top + vv.offsetTop)}px`;
        el.style.height = `${Math.max(0, Math.round(vv.height - top))}px`;
        el.style.bottom = 'auto';
      });
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    window.addEventListener('resize', apply);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      window.removeEventListener('resize', apply);
    };
  }, [chatReady, state.status]);
  // App menu in the server rail: collapsed icons ↔ expanded with names (remembered).
  const [railOpen, setRailOpen] = useState(readRailOpen);
  const toggleRail = () => setRailOpen((v) => { saveRailOpen(!v); return !v; });
  // Names only fit on wide screens (rail 220 + channels 240 + members 240 + messages);
  // below xl the rail stays icons-only.
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const on = (e) => setWide(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const railExpanded = railOpen && wide;
  const [showMembers, setShowMembers] = useState(true);
  const [replyTo, setReplyTo] = useState(null);
  const composerRef = useRef(null);
  const [toast, setToast] = useState(null);
  const [editRequest, setEditRequest] = useState(null);
  const [newSince, setNewSince] = useState({}); // channelId -> lastReadId when opened
  const [perks, setPerks] = useState({ open: false, initial: null });
  const [sendMoney, setSendMoney] = useState(false);
  const [pushFrom, setPushFrom] = useState(null); // message → "Send as push" (admins)
  const [params, setParams] = useSearchParams();
  const openPerks = useCallback((initial) => setPerks({ open: true, initial: initial || null }), []);
  const closePerks = useCallback(() => setPerks((p) => ({ ...p, open: false })), []);
  // Leaderboard: probed once on sign-in; the trophy only shows if the API
  // answers (older backends 404 → stays hidden).
  const [board, setBoard] = useState({ available: false, initial: null, open: false });
  const closeBoard = useCallback(() => setBoard((b) => ({ ...b, open: false })), []);

  const channel = state.channels.find((c) => c.id === channelId);

  // No channel in the URL (or one you can't see): go to the default/first visible one.
  useEffect(() => {
    if (!state.channels.length || channel) return;
    const def = state.channels.find((c) => c.id === state.server?.defaultChannelId) || state.channels.find((c) => c.can?.send) || state.channels[0];
    if (def) navigate(`/chat/${def.id}`, { replace: true });
  }, [state.channels, channel, state.server, navigate]);

  // /chat/<channel>/<message> (push + share links, backend chatUrl): once the
  // channel's messages are in, bring that message into view, then drop it
  // from the URL so later renders don't keep jumping back to it.
  const loadedList = state.messages[channelId]?.list;
  useEffect(() => {
    if (!messageId || !channelId) return undefined;
    const done = () => navigate(`/chat/${channelId}`, { replace: true });
    if (document.getElementById(`msg-${messageId}`)) {
      const t = setTimeout(() => { document.getElementById(`msg-${messageId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); done(); }, 300);
      return () => clearTimeout(t);
    }
    // Not loaded (older than the first page, deleted, can't see it): just the channel.
    const t = setTimeout(done, loadedList ? 4000 : 10000);
    return () => clearTimeout(t);
  }, [messageId, channelId, loadedList, navigate]);

  // Remember where "NEW" starts at the moment a channel is opened.
  useEffect(() => {
    if (!channel || newSince[channel.id] !== undefined) return;
    setNewSince((s) => ({ ...s, [channel.id]: channel.unread ? channel.lastReadId : null }));
  }, [channel?.id]); // eslint-disable-line

  useEffect(() => { setReplyTo(null); }, [channelId]);
  // Homies Points: balance once signed in, pinned shoutouts per channel.
  useEffect(() => { if (user) actions.loadWallet().catch(() => {}); }, [user]); // eslint-disable-line
  useEffect(() => { if (user && channelId) actions.loadShoutouts(channelId).catch(() => {}); }, [user, channelId]); // eslint-disable-line
  useEffect(() => {
    if (!user) return undefined;
    let live = true;
    actions.leaderboard('week')
      .then((r) => { if (live && r) setBoard((b) => ({ ...b, available: true, initial: r })); })
      .catch(() => {});
    return () => { live = false; };
  }, [user]); // eslint-disable-line

  // Back from Stripe Checkout (?points=success|cancel): refresh the balance
  // (the webhook can land a moment later) and reopen whatever they were doing.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('points');
    if (!user || !result) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    const pending = takePendingPerk();
    if (result === 'success') {
      setToast('Payment received — adding your points…');
      let n = 0;
      const tick = setInterval(() => { actions.loadWallet().catch(() => {}); if (++n >= 6) clearInterval(tick); }, 1500);
      if (pending) setTimeout(() => openPerks({ tab: pending.resume || pending.tab, gift: pending.gift, shoutout: pending.shoutout, resume: pending.resume }), 1800);
    } else {
      setToast('Checkout canceled — nothing was charged.');
      if (pending) openPerks({ tab: pending.tab, gift: pending.gift, shoutout: pending.shoutout, need: pending.need, resume: pending.resume });
    }
  }, [user]); // eslint-disable-line

  // Someone gifted you membership: banner + confetti.
  const noticeBurst = useMemo(() => (state.notice ? { id: `notice-${state.notice.at}`, kind: 'gift' } : null), [state.notice]);
  useEffect(() => {
    if (!state.notice) return undefined;
    const t = setTimeout(() => actions.clearNotice(), 9000);
    return () => clearTimeout(t);
  }, [state.notice]); // eslint-disable-line
  useEffect(() => {
    if (!state.error) return undefined;
    setToast(state.error);
    actions.clearError();
    return undefined;
  }, [state.error]); // eslint-disable-line
  // Back from Stripe Checkout after "Send money": ?paid=<session id> | cancel.
  useEffect(() => {
    const paid = params.get('paid');
    if (!paid || !user) return;
    const clear = () => { params.delete('paid'); setParams(params, { replace: true }); };
    if (paid === 'cancel') { setToast('Payment cancelled — nothing was charged.'); clear(); return; }
    api.post('/livechat/pay/confirm', { sessionId: paid })
      .then(({ data }) => setToast(data?.result?.status === 'succeeded' ? 'Thank you! Your tip was sent to The Homies 💛' : 'Payment received — it’ll show up in a moment.'))
      .catch(() => setToast('Payment received — it’ll show up in a moment.'))
      .finally(clear);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const open = useCallback((id) => navigate(`/chat/${id}`), [navigate]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Clicking a desktop notification: jump to that channel/message, or a DM.
  useEffect(() => {
    const on = (e) => {
      const { path, channelId: cid, messageId } = e.detail || {};
      if (path) navigate(path);
      else if (cid) {
        open(cid);
        if (messageId) setTimeout(() => document.getElementById(`msg-${messageId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 900);
      }
    };
    window.addEventListener('hh:chat-navigate', on);
    return () => window.removeEventListener('hh:chat-navigate', on);
  }, [navigate, open]);
  // Polls/events use the app's post endpoints, which need a paid membership (or admin).
  const canCreatePosts = !!(user?.isAdmin || ['homie', 'nomad'].includes(state.me?.tier));
  // "Send as push" on a message: the owner accounts only — the backend's
  // /admin/push/campaigns + /from-chat routes are requireOwnerAdmin, so other
  // admins and moderators would only get a 403 (lib/pushCampaigns canPushCampaigns).
  const canSendPush = canPushCampaigns(user);
  const toggleDiscoverable = async (value) => {
    try {
      await actions.setChatDiscoverable(value);
      setToast(value ? 'Discoverable posts on — good posts in public channels can be found in The Homies.' : 'Discoverable posts off — your chat posts stay in chat unless you make one public.');
    } catch (err) {
      setToast(err.response?.data?.message || "Couldn't change that setting.");
    }
  };
  const deleteHistory = async (channelId, name) => {
    const where = channelId ? `in #${name}` : 'across the whole chat';
    if (!window.confirm(`Delete ALL of your messages ${where}? This can't be undone.`)) return;
    try {
      const r = await actions.deleteMyHistory(channelId);
      setToast(`Deleted ${r.deleted} message${r.deleted === 1 ? '' : 's'}.`);
    } catch (err) {
      setToast(err.response?.data?.message || "Couldn't delete your messages.");
    }
  };
  const unreadTotal = useMemo(() => state.channels.reduce((n, c) => n + (c.mentions || 0), 0), [state.channels]);

  const ctx = useMemo(() => ({
    users: state.users,
    roles: state.roles,
    channels: state.channels,
    meId: state.me?.id,
    openChannel: open,
    editRequest,
    clearEditRequest: () => setEditRequest(null),
  }), [state.users, state.roles, state.channels, state.me?.id, open, editRequest]);

  const editLast = () => {
    const list = state.messages[channelId]?.list || [];
    const mine = [...list].reverse().find((m) => m.author?.id === state.me?.id && !m.pending && !m.source && !m.special);
    if (mine) setEditRequest(mine.id);
  };

  if (loading) return <div className="flex h-screen items-center justify-center bg-[#313338]"><Loader2 className="h-8 w-8 animate-spin text-[#949BA4]" /></div>;

  if (!user) return <SignedOutChat onLoginRequest={onLoginRequest} />;

  // CHAT_REQUIRE_GATE: non-members must finish the /join gate (same as the Discord).
  if (state.status === 'gate_required') {
    const needsJoin = !user?.gate?.admittedAt;
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[#313338] px-6 text-center text-[#DBDEE1]">
        <Helmet><title>Chat · The Homies</title></Helmet>
        <h1 className="text-2xl font-bold text-white">{needsJoin ? 'Finish joining The Homies' : 'Verify your location'}</h1>
        <p className="max-w-md text-[#B5BAC1]">{needsJoin
          ? "The chat opens once you've gone through the join steps — same as getting into the Discord. Or become a member and skip straight in."
          : 'One last step: verify your location to open the chat. Members skip this.'}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button onClick={() => navigate('/join')} className="rounded bg-[#5865F2] px-6 py-2.5 font-medium text-white hover:bg-[#4752C4]">{needsJoin ? 'Continue joining' : 'Verify location'}</button>
          <button onClick={() => navigate('/memberships')} className="rounded bg-[#D2B069] px-6 py-2.5 font-bold text-black hover:bg-[#C09B53]">Become a member</button>
        </div>
      </div>
    );
  }

  if (state.status === 'banned' || state.status === 'chat_banned' || state.status === 'account_banned') {
    return <div className="flex h-screen items-center justify-center bg-[#313338] text-[#DBDEE1]">You've been banned from this chat.</div>;
  }

  // Right-clicks nothing in the chat handles: no browser page menu (Back /
  // Reload / Save as…), like Discord. Text fields, links, images and selected
  // text keep the browser menu so copy / paste / open-link / save-image work.
  const suppressBrowserMenu = (e) => {
    if (e.defaultPrevented) return;
    const t = e.target;
    if (t.closest?.('input, textarea, [contenteditable="true"], a[href], img, video')) return;
    if (String(window.getSelection?.() || '').trim()) return;
    e.preventDefault();
  };

  const ChannelIcon = channel?.type === 'announcement' ? Megaphone : channel?.type === 'thread' ? CornerDownRight : Hash;

  return (
    <div ref={rootRef} onContextMenu={suppressBrowserMenu} className="fixed inset-0 flex bg-[#313338] font-sans text-[#DBDEE1] md:top-14">
      <UserMenuHost me={state.me} onOpenSettings={() => { setDrawer(false); setSettingsOpen(true); }} onToast={setToast} />
      <Helmet><title>{channel ? `#${channel.name}` : 'Chat'} · The Homies</title></Helmet>
      {/* The app's top bar (search, notifications, account) on tablet/desktop — chat sits under it. */}
      <div className="hidden md:block"><Header onLoginClick={onLoginRequest} onLoginRequest={onLoginRequest} onMenuClick={() => {}} isMobile={false} /></div>

      {/* Server rail — the Homies server, then the app's menu (expandable) */}
      <div className={cn('hidden shrink-0 flex-col items-center gap-2 overflow-hidden bg-[#1E1F22] py-3 transition-[width] duration-300 ease-out md:flex', railExpanded ? 'w-[220px]' : 'w-[72px]')}>
        <div className="relative">
          <span className="absolute -left-3 top-1/2 h-10 w-1 -translate-y-1/2 rounded-r bg-white" />
          {state.server?.iconUrl ? (
            <img src={state.server.iconUrl} alt="The Homies" className="h-12 w-12 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f47fff] text-lg font-bold text-white">TH</div>
          )}
          {unreadTotal > 0 && <span className="absolute -bottom-1 -right-1 rounded-full border-4 border-[#1E1F22] bg-[#F23F43] px-1 text-[11px] font-bold text-white">{unreadTotal}</span>}
        </div>
        <div className="mx-auto h-0.5 w-8 shrink-0 rounded bg-[#35363C]" />
        <ChatAppRail expanded={railExpanded} onToggle={toggleRail} compact={!wide} />
      </div>

      {/* Channel sidebar: static on desktop, drawer on mobile */}
      <div className="hidden md:flex"><ChannelSidebar state={state} actions={actions} onToast={setToast} activeChannelId={channelId} onOpen={open} onDeleteHistory={deleteHistory} onToggleDiscoverable={toggleDiscoverable} onOpenSettings={() => { setDrawer(false); setSettingsOpen(true); }} /></div>
      {drawer && (
        <div className="chat-fade-in fixed inset-0 z-40 flex md:hidden">
          <div className="chat-slide-right flex h-full">
            <div className="flex w-[72px] shrink-0 flex-col bg-[#1E1F22] py-3">
              <ChatAppRail compact onNavigate={() => setDrawer(false)} />
            </div>
            <ChannelSidebar state={state} actions={actions} onToast={setToast} activeChannelId={channelId} onOpen={open} onClose={() => setDrawer(false)} onDeleteHistory={deleteHistory} onToggleDiscoverable={toggleDiscoverable} onOpenSettings={() => { setDrawer(false); setSettingsOpen(true); }} />
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setDrawer(false)} />
        </div>
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-[#1F2023] px-4 shadow-sm">
          <button onClick={() => setDrawer(true)} aria-label="Open channels" className="-ml-2 mr-0 rounded p-2 text-[#B5BAC1] active:bg-white/10 md:hidden"><Menu className="h-6 w-6" /></button>
          {channel && <ChannelIcon className="h-6 w-6 shrink-0 text-[#80848E]" />}
          <span key={channel?.id} className="chat-fade-in truncate font-semibold text-white">{channel?.name}</span>
          {channel?.discoverable && (
            <span title="Good posts here can become discoverable Homies posts (you control yours from the ⋯ menu)" className="chat-fade-in ml-1 hidden items-center gap-1 rounded-full bg-[#23A55A]/15 px-2 py-0.5 text-[11px] font-semibold text-[#23A55A] sm:flex">
              <Globe className="h-3 w-3" /> Discoverable
            </span>
          )}
          {channel?.topic && <><div className="mx-2 hidden h-6 w-px bg-[#3F4147] sm:block" /><span className="hidden truncate text-sm text-[#B5BAC1] sm:block">{channel.topic}</span></>}
          <div className="ml-auto flex items-center gap-3">
            <NowPlayingPill variant="header" />
            {state.status !== 'connected' && state.status !== 'idle' && (
              <span className="chat-fade-in flex items-center gap-1 text-xs text-[#F0B232]"><Loader2 className="h-3 w-3 animate-spin" /> {state.status === 'connecting' ? 'Connecting' : 'Reconnecting'}</span>
            )}
            {board.available && (
              <button type="button" onClick={() => setBoard((b) => ({ ...b, open: true }))} title="Leaderboard" aria-label="Leaderboard"
                className="chat-pop rounded-full p-1 text-[#D2B069] transition-colors hover:bg-[#D2B069]/15 active:scale-95">
                <Trophy className="h-5 w-5" />
              </button>
            )}
            <MemberSearch staff={!!state.me?.isStaff} />
            <PointsPill wallet={state.wallet} onClick={() => openPerks({ tab: 'points' })} />
            <button onClick={() => setShowMembers((s) => !s)} title="Member list" className={cn('hidden lg:block', showMembers ? 'text-white' : 'text-[#B5BAC1] hover:text-[#DBDEE1]')}><Users className="h-6 w-6" /></button>
          </div>
        </div>

        {/* Below 2xl the header has no room, so the now-playing controls get a slim row under it. */}
        <NowPlayingPill variant="bar" />
        <ClaimNameBar me={state.me} onSaved={(name) => { setToast(`You're now @${name} — everyone sees your new name.`); actions.reload(); }} />
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {channel ? (
              <DropZone
                className="flex min-h-0 flex-1 flex-col"
                enabled={!!(channel.can?.attach && channel.can?.send) && !(state.me?.mutedUntil && new Date(state.me.mutedUntil) > new Date())}
                label={`Drop to upload to ${channel.type === 'thread' ? '' : '#'}${channel.name}`}
                disabledLabel="You can't upload files here"
                onFiles={(files) => composerRef.current?.addFiles(files)}
                onRejected={(msg) => setToast(msg || 'You can\'t upload files here right now.')}
              >
                <SponsorStrip spot="chat" />
                <ShoutoutTicker
                  shoutouts={state.shoutouts[channel.id]}
                  onExpire={() => actions.expireShoutouts(channel.id)}
                  onJump={(id) => document.getElementById(`msg-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })}
                />
                <div className="relative flex min-h-0 flex-1 flex-col">
                <Celebration celebration={state.celebration} onDone={actions.clearCelebration} />
                <MessageList
                  channel={channel}
                  data={state.messages[channel.id]}
                  state={state}
                  ctx={ctx}
                  actions={actions}
                  onReply={setReplyTo}
                  onError={setToast}
                  newSinceId={newSince[channel.id]}
                  onSendAsPush={canSendPush ? setPushFrom : undefined}
                />
                </div>
                {channel.liveChat && (
                  <div className="shrink-0 truncate px-4 pb-1 text-xs text-[#949BA4]" title="Stream chat">
                    {channel.liveChat.live && channel.liveChat.relaying
                      ? `🔴 Live now. What you send here shows in the YouTube${channel.liveChat.platforms?.includes('kick') ? ' and Kick' : ''} chat.`
                      : 'The stream chat. It stays open after the stream. While Mwosa is live, messages here also show in the YouTube chat.'}
                  </div>
                )}
                <Composer
                  ref={composerRef}
                  channel={channel}
                  state={state}
                  actions={actions}
                  replyTo={replyTo}
                  clearReply={() => setReplyTo(null)}
                  onError={setToast}
                  onEditLast={editLast}
                  canCreatePosts={canCreatePosts}
                  onOpenPerks={openPerks}
                  onSendMoney={() => setSendMoney(true)}
                />
              </DropZone>
            ) : (
              <div className="flex flex-1 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#949BA4]" /></div>
            )}
          </div>
          {showMembers && <MemberList state={state} />}
        </div>
      </div>

      <ChatSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} state={state} actions={actions} onToast={setToast}
        onToggleDiscoverable={toggleDiscoverable} onDeleteHistory={deleteHistory} activeChannel={channel ? { id: channel.id, name: channel.name } : null} />
      {board.available && <Leaderboard open={board.open} onClose={closeBoard} actions={actions} meId={state.me?.id} initial={board.initial} />}
      {pushFrom && <SendAsPushDialog message={pushFrom} onClose={() => setPushFrom(null)} onDone={setToast} />}
      <SendMoneySheet open={sendMoney} channel={channel} onClose={() => setSendMoney(false)} onDone={setToast} onPoints={() => openPerks({ tab: 'shoutout' })} />
      <PerksSheet open={perks.open} initial={perks.initial} onClose={closePerks} state={state} actions={actions} channel={channel} onToast={setToast} />

      {state.notice?.kind === 'gifted' && (
        <div className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <Celebration fall celebration={noticeBurst} onDone={() => {}} />
          <button type="button" onClick={actions.clearNotice} className="chat-pop chat-glow flex max-w-md items-center gap-3 rounded-2xl border border-[#D2B069]/50 bg-gradient-to-br from-[#3a2e12] to-[#1f1b12] px-4 py-3 text-left shadow-2xl" style={{ '--glow': 'rgba(210,176,105, 0.5)' }}>
            <span className="chat-gift-bounce text-3xl">🎁</span>
            <span>
              <span className="block font-bold text-white">@{state.notice.from} gifted you {state.notice.planLabel}!</span>
              <span className="block text-sm text-[#C9B27A]">Full access until {new Date(state.notice.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}. Say thanks 👇</span>
            </span>
          </button>
        </div>
      )}

      {toast && (
        <div key={toast} className="chat-fade-up fixed bottom-24 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg bg-[#111214] px-4 py-3 text-sm text-white shadow-2xl">
          {toast}
          <button onClick={() => setToast(null)} aria-label="Dismiss" className="-m-2 p-2 text-[#B5BAC1] hover:text-white"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}

// Signed-out /chat: a blurred glimpse of the chat behind a sign-in card. The
// sign-in modal opens by itself once per visit; the buttons reopen it (the
// App remembers /chat/... so login lands right back here).
const PREVIEW = [
  { n: 'Mwosa', c: '#D2B069', t: 'Who’s pulling up this weekend? 🔥' },
  { n: 'Homie', c: '#5865F2', t: 'Just landed, drop the spot' },
  { n: 'Nomad', c: '#3BA55C', t: 'Clip from last night is crazy 😂' },
  { n: 'Homie', c: '#EB459E', t: 'Say less, I’m in' },
];
const AUTO_OPENED_KEY = 'hh_chat_auth_auto_opened';
function SignedOutChat({ onLoginRequest }) {
  const timer = React.useRef(null);
  useEffect(() => {
    try { if (sessionStorage.getItem(AUTO_OPENED_KEY)) return undefined; sessionStorage.setItem(AUTO_OPENED_KEY, '1'); } catch { /* private mode */ }
    // `auto`: App leaves an already-open modal (e.g. ?openAuth=1&tab=signup) alone.
    timer.current = setTimeout(() => onLoginRequest?.('signin', { auto: true }), 600);
    return () => clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = (tab) => { clearTimeout(timer.current); onLoginRequest?.(tab); };
  return (
    <div className="relative flex h-[100dvh] items-center justify-center overflow-hidden bg-[#313338] px-5 text-[#DBDEE1]">
      <Helmet><title>Chat · The Homies</title></Helmet>
      <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-end gap-4 p-6 opacity-60 blur-[6px]">
        {[...PREVIEW, ...PREVIEW].map((m, i) => (
          <div key={i} className="flex items-start gap-3">
            <div className="h-10 w-10 shrink-0 rounded-full" style={{ background: m.c }} />
            <div><div className="font-semibold" style={{ color: m.c }}>{m.n}</div><div className="text-[15px]">{m.t}</div></div>
          </div>
        ))}
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-[#1E1F22] via-[#1E1F22]/70 to-transparent" />
      <div className="chat-pop relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#2B2D31]/95 p-6 text-center shadow-2xl backdrop-blur">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5865F2] text-white"><MessageCircle className="h-7 w-7" /></div>
        <h1 className="text-2xl font-bold text-white">The Homies Chat</h1>
        <p className="mt-2 text-sm text-[#B5BAC1]">The community lives right here now. Sign in to jump into the conversation, or make a free account in a few seconds.</p>
        <button onClick={() => ask('signin')} className="mt-5 w-full rounded-lg bg-[#5865F2] py-2.5 font-semibold text-white transition-colors hover:bg-[#4752C4]">Sign in</button>
        <button onClick={() => ask('signup')} className="mt-2 w-full rounded-lg bg-white/10 py-2.5 font-semibold text-white transition-colors hover:bg-white/15">Create a free account</button>
        <p className="mt-3 text-xs text-[#949BA4]">Same login as thehomies.app — Discord, Google or email.</p>
      </div>
    </div>
  );
}
