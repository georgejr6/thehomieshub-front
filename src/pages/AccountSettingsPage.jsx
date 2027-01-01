import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Bell, Shield, Wallet, User, Lock, AlertTriangle, LogOut, Trash2, FileText, Heart, Link2, Loader2, CheckCircle2, CreditCard, Mail, AlertCircle, Youtube } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import BundleSegment from '@/components/BundleSegment';
import api from '@/api/homieshub';
import BillingSection from '@/components/Billing/BillingSection';
import WalletConnectModal from '@/components/WalletConnectModal';

// Push (Homies app) categories shown as switches; missing = on.
const PUSH_TOGGLES = [
  { key: 'chatReplies', label: 'Chat replies' },
  { key: 'chatReactions', label: 'Chat reactions' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'dailyRecap', label: 'Daily points recap' },
];

const TABS = [
  { key: 'account',       label: 'Account',       icon: User },
  { key: 'notifications', label: 'Notifications',  icon: Bell },
  { key: 'privacy',       label: 'Privacy',        icon: Shield },
  { key: 'connections',   label: 'Connections',    icon: Link2 },
  { key: 'billing',       label: 'Billing',        icon: CreditCard },
];

const ytCount = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v) || n == null) return null;
  if (v < 1000) return String(v);
  if (v < 1e6) return `${(Math.floor(v / 100) / 10).toString().replace(/\.0$/, '')}K`;
  return `${(Math.floor(v / 1e5) / 10).toString().replace(/\.0$/, '')}M`;
};
const ytAgo = (d) => {
  const t = d ? new Date(d).getTime() : NaN;
  if (!Number.isFinite(t)) return null;
  const days = Math.max(0, Math.floor((Date.now() - t) / 864e5));
  if (days === 0) return 'posted today';
  if (days === 1) return 'posted yesterday';
  if (days < 60) return `posted ${days} days ago`;
  if (days < 365) return `posted ${Math.floor(days / 30)} months ago`;
  return `posted ${Math.floor(days / 365)}y ago`;
};
const ytAt = (h) => (h ? `${String(h).startsWith('@') ? '' : '@'}${h}` : '');

const AccountSettingsPage = ({ activeTab: routeTab }) => {
  const { user, refreshMe } = useAuth();
  const { walletMode, exitWalletMode, connectedWallet, linkedAddress, linkToAccount, disconnectWallet } = useWallet();
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Derive active tab from URL — ?tab=billing or ?billing=success both open Billing
  const initialTab = (() => {
    const t = searchParams.get('tab');
    if (t && TABS.find(tb => tb.key === t)) return t;
    if (searchParams.get('billing') === 'success') return 'billing';
    return TABS.find(tb => tb.key === routeTab) ? routeTab : 'account';
  })();
  const [activeTab, setActiveTab] = useState(initialTab);

  const switchTab = (key) => {
    setActiveTab(key);
    setSearchParams(key === 'account' ? {} : { tab: key }, { replace: true });
  };

  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  
  // Notification States — seeded from real user prefs
  const [notifications, setNotifications] = useState({
    likes:     user?.emailNotifications?.likes     ?? true,
    comments:  user?.emailNotifications?.comments  ?? true,
    followers: user?.emailNotifications?.followers ?? true,
    mentions:  user?.emailNotifications?.mentions  ?? true,
    dms:       user?.emailNotifications?.dms       ?? true,
    events:    user?.emailNotifications?.events    ?? false,
    wallet:    user?.emailNotifications?.wallet    ?? true,
    wagers:    user?.emailNotifications?.wagers    ?? true,
  });

  // Push categories — on unless turned off (unset = on, server default).
  const [pushPrefs, setPushPrefs] = useState(() => Object.fromEntries(
    PUSH_TOGGLES.map(({ key }) => [key, user?.pushNotifications?.[key] !== false])
  ));
  const handlePushToggle = async (key) => {
    const next = pushPrefs[key] !== true; // booleans only
    setPushPrefs(prev => ({ ...prev, [key]: next }));
    try {
      const { data } = await api.patch('/profile/me/notifications', { channel: 'push', [key]: next });
      // A server that doesn't store this key yet echoes it back unset (= on).
      const echoed = data?.result?.pushNotifications;
      if (echoed && (echoed[key] !== false) !== next) throw new Error('not saved');
      toast({ title: 'Settings Updated', description: `${PUSH_TOGGLES.find(t => t.key === key)?.label} push ${next ? 'enabled' : 'disabled'}.` });
      if (refreshMe) refreshMe();
    } catch {
      setPushPrefs(prev => ({ ...prev, [key]: !next }));
      toast({ title: 'Error', description: 'Failed to update notification preference.', variant: 'destructive' });
    }
  };

  // Promotional push is opt-in (server utils/marketingPush.js).
  const [marketingPush, setMarketingPush] = useState(user?.pushNotifications?.marketing === true && user?.marketing?.push !== false);
  const handleMarketingPushToggle = async () => {
    const next = !marketingPush;
    setMarketingPush(next);
    try {
      await api.patch('/profile/me/notifications', { channel: 'push', marketing: next });
      // Turning it on also lifts an earlier "unsubscribe from marketing push".
      if (next && user?.marketing?.push === false) await api.patch('/profile/me/notifications', { channel: 'marketing', push: true });
      toast({ title: 'Settings Updated', description: `Marketing & promotions push ${next ? 'enabled' : 'disabled'}.` });
      if (refreshMe) refreshMe();
    } catch {
      setMarketingPush(!next);
      toast({ title: 'Error', description: 'Failed to update notification preference.', variant: 'destructive' });
    }
  };

  // Privacy States
  const [privacy, setPrivacy] = useState({
    messaging: 'everyone',
    comments: 'everyone',
    nsfw: 'blur',
  });
  
  // Confirmation Dialog States
  const [isDeactivateOpen, setIsDeactivateOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Discord connect state
  const [discordLoading, setDiscordLoading] = useState(false);
  const [showDiscordOnProfile, setShowDiscordOnProfile] = useState(user?.showDiscordOnProfile ?? true);
  const [socials, setSocials] = useState(user?.socials || {});
  const [savingSocials, setSavingSocials] = useState(false);
  const setSocial = (k, v) => setSocials((s) => ({ ...s, [k]: v }));
  const handleSaveSocials = async () => {
    setSavingSocials(true);
    try {
      await api.patch('/user/socials', socials);
      toast({ title: 'Socials saved ✓', description: socials.public ? 'Your socials are now public on your profile.' : 'Saved (private).' });
      if (refreshMe) refreshMe();
    } catch {
      toast({ title: 'Error', description: 'Could not save your socials.', variant: 'destructive' });
    } finally { setSavingSocials(false); }
  };

  // Email verification state
  const [verifyStep, setVerifyStep] = useState('idle'); // 'idle' | 'sending' | 'code' | 'verifying' | 'done'
  const [verifyCode, setVerifyCode] = useState('');
  const [addEmailInput, setAddEmailInput] = useState('');
  const [addEmailLoading, setAddEmailLoading] = useState(false);

  const isDiscordOnly = user?.sub?.startsWith('discord:') && !user?.email;
  const isEmailVerified = user?.emailVerified;

  // YouTube link state (row hidden if the server says it isn't configured)
  const [ytLoading, setYtLoading] = useState(false);
  const [ytUnavailable, setYtUnavailable] = useState(false);
  const [ytConfirm, setYtConfirm] = useState(null); // channelId awaiting "Remove?" confirmation
  const [ytChannels, setYtChannels] = useState([]);
  const [ytSuggestion, setYtSuggestion] = useState(null);

  // Back from YouTube connect: ?youtube=pending&yt=<code> | no_channel | error.
  // The code is stashed so it survives a sign-in, then POSTed to finish linking.
  const ytCompleting = React.useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const yt = params.get('youtube');
    if (!yt) return;
    if (yt === 'pending' && params.get('yt')) {
      try { sessionStorage.setItem('hh_yt_pending', params.get('yt')); } catch { /* private mode */ }
    } else if (yt === 'no_channel') {
      toast({ title: 'No channel found', description: 'No YouTube channel on that Google account.', variant: 'destructive' });
    } else {
      toast({ title: 'YouTube', description: "Couldn't connect YouTube.", variant: 'destructive' });
    }
    params.delete('youtube');
    params.delete('yt');
    const qs = params.toString();
    navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true });
  }, []);

  useEffect(() => {
    let code = null;
    try { code = sessionStorage.getItem('hh_yt_pending'); } catch { /* ignore */ }
    if (!code || ytCompleting.current) return;
    if (!user) {
      toast({ title: 'Sign in to finish connecting YouTube', description: 'Sign in, then your YouTube link will complete.' });
      return;
    }
    ytCompleting.current = true;
    (async () => {
      try {
        await api.post('/auth/youtube/complete', { code });
        await refreshMe();
        toast({ title: 'YouTube connected', description: 'Your YouTube channel is now linked.' });
      } catch (err) {
        const st = err.response?.status;
        toast({
          title: st === 409 ? 'Already linked' : "Couldn't connect YouTube",
          description: err.response?.data?.message || (st === 400 ? 'That connection expired. Try again.' : st === 403 ? 'This YouTube connection was started from a different account.' : st === 409 ? 'That YouTube channel is already linked to another account.' : 'Something went wrong.'),
          variant: 'destructive',
        });
      } finally {
        try { sessionStorage.removeItem('hh_yt_pending'); } catch { /* ignore */ }
        ytCompleting.current = false;
      }
    })();
  }, [user?.id, user?._id]);

  const applyYtList = (d) => {
    setYtChannels(d?.channels || []);
    setYtSuggestion(d?.suggestion || null);
  };
  useEffect(() => {
    if (!user?.youtube?.channelId) { setYtChannels([]); setYtSuggestion(null); return; }
    let live = true;
    api.get('/auth/youtube/channels')
      .then(({ data }) => { if (live) applyYtList(data?.result); })
      .catch(() => { /* list is a nicety; the single-channel row below still works */ });
    return () => { live = false; };
  }, [user?.youtube?.channelId, user?.youtubeChannels?.length]);

  const handleMakePrimary = async (channelId) => {
    setYtLoading(true);
    try {
      const { data } = await api.post('/auth/youtube/primary', { channelId });
      applyYtList(data?.result);
      toast({ title: 'Main channel updated' });
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || "Couldn't update your main channel.", variant: 'destructive' });
      setYtLoading(false);
      return;
    }
    // The change is saved; a failed profile refresh must not look like a failure.
    try { await refreshMe(); } catch { /* next load picks it up */ }
    setYtLoading(false);
  };

  const handleConnectYouTube = async () => {
    setYtLoading(true);
    try {
      const { data } = await api.get('/auth/youtube/connect', { params: { return: '/settings?tab=connections' } });
      const url = data?.result?.url;
      if (!url) throw new Error('no url');
      window.location.assign(url);
    } catch (err) {
      if (err.response?.status === 503) setYtUnavailable(true);
      else toast({ title: 'Error', description: "Couldn't connect YouTube.", variant: 'destructive' });
      setYtLoading(false);
    }
  };

  const setYtPref = async (body, okMsg) => {
    setYtLoading(true);
    try {
      await api.patch('/auth/youtube', body);
      await refreshMe();
      if (okMsg) toast({ title: okMsg });
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || "Couldn't update YouTube.", variant: 'destructive' });
    } finally {
      setYtLoading(false);
    }
  };

  const handleRemoveChannel = async (channelId) => {
    setYtLoading(true);
    try {
      const { data } = await api.delete(`/auth/youtube/channels/${encodeURIComponent(channelId)}`);
      applyYtList(data?.result);
      toast({ title: 'Channel removed', description: 'That YouTube channel has been unlinked.' });
      setYtConfirm(null);
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to remove that channel.', variant: 'destructive' });
      setYtLoading(false);
      return;
    }
    try { await refreshMe(); } catch { /* next load picks it up */ }
    setYtLoading(false);
  };

  // Handle redirect back from Discord connect
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('discord') === 'connected') {
      refreshMe();
      toast({ title: 'Discord Connected!', description: 'Your Discord account is now linked.' });
      navigate('/settings', { replace: true });
    } else if (params.get('discord_error') === 'already_linked') {
      toast({ title: 'Already Linked', description: 'This Discord account is linked to another user.', variant: 'destructive' });
      navigate('/settings', { replace: true });
    }
  }, []);

  const handleNotificationToggle = async (key) => {
    const newVal = !notifications[key];
    setNotifications(prev => ({ ...prev, [key]: newVal }));
    try {
      await api.patch('/profile/me/notifications', { [key]: newVal });
      toast({
        title: "Settings Updated",
        description: `${key.charAt(0).toUpperCase() + key.slice(1)} notifications ${newVal ? 'enabled' : 'disabled'}.`,
      });
    } catch {
      setNotifications(prev => ({ ...prev, [key]: !newVal }));
      toast({ title: "Error", description: "Failed to update notification preference.", variant: "destructive" });
    }
  };

  const handlePrivacyChange = (key, value) => {
    setPrivacy(prev => ({ ...prev, [key]: value }));
    toast({
        title: "Privacy Updated",
        description: "Your privacy settings have been saved.",
    });
  };

  const handleSaveAccountInfo = async () => {
    try {
      const updates = {};
      if (email && email !== user?.email) updates.email = email;
      if (password) updates.password = password;
      if (Object.keys(updates).length === 0) return;
      await api.patch('/profile/me', updates);
      if (updates.password) setPassword('');
      await refreshMe();
      toast({ title: "Account Updated", description: "Your credentials have been updated." });
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || "Failed to update account.", variant: "destructive" });
    }
  };

  const handleSendVerification = async (targetEmail) => {
    setVerifyStep('sending');
    try {
      await api.post('/auth/verify-email/send', targetEmail ? { email: targetEmail } : {});
      setVerifyStep('code');
      toast({ title: 'Code sent!', description: `Check your email for a 6-digit verification code.` });
    } catch (err) {
      setVerifyStep('idle');
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to send code.', variant: 'destructive' });
    }
  };

  const handleConfirmVerification = async () => {
    if (!verifyCode.trim()) return;
    setVerifyStep('verifying');
    try {
      await api.post('/auth/verify-email/confirm', { code: verifyCode.trim() });
      setVerifyStep('done');
      await refreshMe();
      toast({ title: 'Email Verified!', description: 'Your email address is now confirmed.' });
    } catch (err) {
      setVerifyStep('code');
      toast({ title: 'Invalid code', description: err.response?.data?.message || 'Incorrect or expired code.', variant: 'destructive' });
    }
  };

  const handleAddEmail = async () => {
    if (!addEmailInput.trim()) return;
    setAddEmailLoading(true);
    try {
      await api.patch('/auth/add-email', { email: addEmailInput.trim() });
      await refreshMe();
      setAddEmailInput('');
      toast({ title: 'Email saved', description: 'Now send a verification code to confirm it.' });
      await handleSendVerification(addEmailInput.trim());
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to save email.', variant: 'destructive' });
    } finally {
      setAddEmailLoading(false);
    }
  };

  const shortAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-6)}` : '');

  // Unlink the saved wallet from the account (and end the session if it's the same one).
  const handleDisconnectWallet = async () => {
    setWalletBusy(true);
    try {
      if (connectedWallet?.address === linkedAddress) await disconnectWallet();
      const ok = await linkToAccount(null);
      toast(ok
        ? { title: 'Wallet unlinked', description: 'Your wallet is no longer linked to your Homies account.' }
        : { title: 'Could not unlink', description: 'Try again in a moment.', variant: 'destructive' });
    } finally { setWalletBusy(false); }
  };

  // Use the wallet that's connected right now as the account's wallet.
  const handleUseConnectedWallet = async () => {
    setWalletBusy(true);
    try {
      const ok = await linkToAccount(connectedWallet.address);
      toast(ok
        ? { title: 'Wallet linked', description: 'This wallet is now linked to your Homies account.' }
        : { title: 'Could not link', description: 'Try again in a moment.', variant: 'destructive' });
    } finally { setWalletBusy(false); }
  };

  const handleConnectDiscord = async () => {
    setDiscordLoading(true);
    try {
      const { data } = await api.post('/auth/discord/connect');
      window.location.href = data.result.url;
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to start Discord connection.', variant: 'destructive' });
      setDiscordLoading(false);
    }
  };

  const handleDisconnectDiscord = async () => {
    setDiscordLoading(true);
    try {
      await api.delete('/auth/discord/disconnect');
      await refreshMe();
      toast({ title: 'Discord Disconnected', description: 'Your Discord account has been unlinked.' });
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to disconnect Discord.', variant: 'destructive' });
    } finally {
      setDiscordLoading(false);
    }
  };

  const handleDiscordProfileToggle = async () => {
    const newVal = !showDiscordOnProfile;
    setShowDiscordOnProfile(newVal);
    try {
      await api.patch('/profile/me', { showDiscordOnProfile: newVal });
      toast({ title: 'Updated', description: newVal ? 'Discord username visible on profile.' : 'Discord username hidden from profile.' });
    } catch {
      setShowDiscordOnProfile(!newVal);
    }
  };

  const handleDeactivate = () => {
      setIsDeactivateOpen(false);
      toast({
          title: "Account Deactivated",
          description: "You have been logged out. We hope to see you again soon."
      });
      // Logic to logout would go here
  };

  const handleDelete = () => {
      setIsDeleteOpen(false);
      toast({
          title: "Account Deleted",
          description: "Your account and data have been permanently removed."
      });
      // Logic to delete and logout
  };

  return (
    <div className="container max-w-3xl mx-auto py-8 px-4 pb-24">
      <div className="flex flex-col space-y-2 mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Account Settings</h1>
        <p className="text-muted-foreground">Manage your account details, privacy, and preferences.</p>
      </div>

      {/* ── Tab navigation ── */}
      <div className="flex gap-1 overflow-x-auto no-scrollbar border-b border-border mb-8 pb-0">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => switchTab(key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors -mb-px ${
              activeTab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-8">

      {/* ── Account tab ── */}
      {activeTab === 'account' && <>

      {/* 1. Account Information */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-primary" />
            <CardTitle>Account Information</CardTitle>
          </div>
          <CardDescription>Update your login credentials.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email Address</Label>
            <div className="flex items-center gap-2">
              <Input
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="flex-1"
              />
              {user?.email && (
                isEmailVerified
                  ? <span className="flex items-center gap-1 text-xs text-green-500 whitespace-nowrap"><CheckCircle2 className="w-3.5 h-3.5" />Verified</span>
                  : <span className="flex items-center gap-1 text-xs text-yellow-500 whitespace-nowrap"><AlertCircle className="w-3.5 h-3.5" />Unverified</span>
              )}
            </div>
            {user?.email && !isEmailVerified && verifyStep === 'idle' && (
              <Button variant="link" size="sm" className="h-auto p-0 text-xs text-primary" onClick={() => handleSendVerification(null)}>
                Send verification code
              </Button>
            )}
            {verifyStep === 'sending' && <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />Sending code…</p>}
            {(verifyStep === 'code' || verifyStep === 'verifying') && (
              <div className="flex items-center gap-2">
                <Input
                  placeholder="6-digit code"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  maxLength={6}
                  className="w-36"
                />
                <Button size="sm" onClick={handleConfirmVerification} disabled={verifyStep === 'verifying' || verifyCode.length !== 6}>
                  {verifyStep === 'verifying' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Confirm'}
                </Button>
              </div>
            )}
            {verifyStep === 'done' && <p className="text-xs text-green-500 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Email verified!</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">New Password</Label>
            <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
            />
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={handleSaveAccountInfo}>Save Changes</Button>
        </CardFooter>
      </Card>

      {/* ── Notifications tab ── */}
      </> /* end account tab */}
      {activeTab === 'notifications' && <>

      {/* 2. Notification Settings */}
      <Card>
        <CardHeader>
           <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" />
            <CardTitle>Notifications</CardTitle>
          </div>
          <CardDescription>Manage what alerts you receive.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          {[
            { key: 'likes', label: 'Likes' },
            { key: 'comments', label: 'Comments' },
            { key: 'followers', label: 'New Followers' },
            { key: 'mentions', label: 'Mentions' },
            { key: 'dms', label: 'Direct Messages' },
            { key: 'events', label: 'Event Reminders' },
            { key: 'wallet', label: 'Wallet Activity' },
            { key: 'wagers', label: 'Wager Alerts' },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between space-x-2">
              <Label htmlFor={item.key} className="flex-1">{item.label}</Label>
              <Switch
                id={item.key}
                checked={notifications[item.key]}
                onCheckedChange={() => handleNotificationToggle(item.key)}
                className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
              />
            </div>
          ))}
          <div className="border-t pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push (Homies app)</p>
            {PUSH_TOGGLES.map((item) => (
              <div key={item.key} className="mb-4 flex items-center justify-between space-x-2">
                <Label htmlFor={`push-${item.key}`} className="flex-1">{item.label}</Label>
                <Switch
                  id={`push-${item.key}`}
                  checked={pushPrefs[item.key]}
                  onCheckedChange={() => handlePushToggle(item.key)}
                  className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                />
              </div>
            ))}
            <div className="flex items-center justify-between space-x-2">
              <Label htmlFor="marketing-push" className="flex-1">
                Marketing & promotions push
                <span className="block text-xs font-normal text-muted-foreground">Member news, perks and deals on your phone. Off unless you turn it on.</span>
              </Label>
              <Switch
                id="marketing-push"
                checked={marketingPush}
                onCheckedChange={handleMarketingPushToggle}
                className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Privacy tab ── */}
      </> /* end notifications tab */}
      {activeTab === 'privacy' && <>

      {/* 3. Privacy & Content Preferences */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            <CardTitle>Privacy & Content</CardTitle>
          </div>
          <CardDescription>Control who can interact with you and what you see.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
            <div className="space-y-2">
                <Label>Who can message you?</Label>
                <Select value={privacy.messaging} onValueChange={(val) => handlePrivacyChange('messaging', val)}>
                    <SelectTrigger>
                        <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="everyone">Everyone</SelectItem>
                        <SelectItem value="followers">Followers Only</SelectItem>
                        <SelectItem value="subscribers">Subscribers Only</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            
             <div className="space-y-2">
                <Label>Who can comment on your posts?</Label>
                <Select value={privacy.comments} onValueChange={(val) => handlePrivacyChange('comments', val)}>
                    <SelectTrigger>
                        <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="everyone">Everyone</SelectItem>
                        <SelectItem value="followers">Followers Only</SelectItem>
                        <SelectItem value="subscribers">Subscribers Only</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <Separator />

            <div className="space-y-2">
                <Label>NSFW Content Visibility</Label>
                 <Select value={privacy.nsfw} onValueChange={(val) => handlePrivacyChange('nsfw', val)}>
                    <SelectTrigger>
                        <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="show">Show</SelectItem>
                        <SelectItem value="blur">Blur (Click to view)</SelectItem>
                        <SelectItem value="hide">Hide completely</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </CardContent>
      </Card>

      </> /* end privacy tab */}

      {/* ── Account tab (continued) — Wallet + Danger Zone ── */}
      {activeTab === 'account' && <>

      {/* 4. Wallet Preferences */}
      <Card>
        <CardHeader>
           <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            <CardTitle>Wallet Preferences</CardTitle>
          </div>
          <CardDescription>Link your Algorand wallet (Pera) to your Homies account for crypto payments and payouts.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
            {linkedAddress ? (
              <div className="p-4 bg-muted/40 rounded-lg flex items-center justify-between overflow-hidden">
                <div className="flex flex-col overflow-hidden mr-4">
                    <span className="text-xs text-muted-foreground uppercase font-semibold">Linked wallet</span>
                    <span className="font-mono text-sm truncate" title={linkedAddress}>{shortAddr(linkedAddress)}</span>
                    {connectedWallet?.address === linkedAddress && (
                      <span className="mt-1 inline-flex items-center gap-1 text-xs text-green-500"><CheckCircle2 className="w-3 h-3" /> Connected on this device</span>
                    )}
                </div>
                <Button variant="outline" size="sm" onClick={handleDisconnectWallet} disabled={walletBusy}>
                  {walletBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Unlink'}
                </Button>
              </div>
            ) : (
              <div className="p-4 bg-muted/40 rounded-lg text-sm text-muted-foreground">No wallet linked yet.</div>
            )}

            {connectedWallet && connectedWallet.address !== linkedAddress ? (
              <Button className="w-full" onClick={handleUseConnectedWallet} disabled={walletBusy}>
                {walletBusy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                {linkedAddress ? 'Use' : 'Link'} connected wallet {shortAddr(connectedWallet.address)}{linkedAddress ? ' instead' : ''}
              </Button>
            ) : !connectedWallet && (
              <Button className="w-full" onClick={() => setWalletModalOpen(true)}>
                <Wallet className="w-4 h-4 mr-2" /> {linkedAddress ? 'Connect on this device' : 'Connect wallet'}
              </Button>
            )}
            <WalletConnectModal isOpen={walletModalOpen} onOpenChange={setWalletModalOpen} />
            
            <Link to="/wallet" className="block">
                <Button variant="secondary" className="w-full justify-between group">
                    <span>Enter Wallet Mode</span>
                    <Wallet className="w-4 h-4 ml-2 group-hover:text-primary transition-colors" />
                </Button>
            </Link>
        </CardContent>
      </Card>

      {/* ── Connections tab ── */}
      </> /* end account tab (wallet) */}
      {activeTab === 'connections' && <>

      {/* Social accounts */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-primary" />
            <CardTitle>Social Accounts</CardTitle>
          </div>
          <CardDescription>Connect your socials so the community can find you.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {['instagram', 'twitter', 'tiktok', 'youtube', 'website'].map((k) => (
            <div key={k} className="space-y-1">
              <Label className="capitalize text-xs text-muted-foreground">{k}</Label>
              <Input value={socials[k] || ''} onChange={(e) => setSocial(k, e.target.value)} placeholder={k === 'website' ? 'https://…' : `@your_${k}`} />
            </div>
          ))}
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
            <Switch checked={!!socials.public} onCheckedChange={(v) => setSocial('public', v)} />
            <div className="text-xs">
              <p className="font-semibold text-foreground">Make my socials public</p>
              <p className="text-amber-400/90 mt-0.5">⚠️ When on, <strong>anyone who views your profile can see and open these links.</strong> Leave off to keep them private.</p>
            </div>
          </div>
          <Button onClick={handleSaveSocials} disabled={savingSocials}>{savingSocials ? 'Saving…' : 'Save socials'}</Button>
        </CardContent>
      </Card>

      {/* 5. Legal & About (New Section) */}
       <Card>
        <CardHeader>
           <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            <CardTitle>Legal & About</CardTitle>
          </div>
          <CardDescription>Review our community rules and policies.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
            <Link to="/terms" className="flex items-center justify-between p-3 rounded-md hover:bg-muted transition-colors">
                <div className="flex items-center gap-3">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Terms of Service</span>
                </div>
            </Link>
             <Link to="/privacy" className="flex items-center justify-between p-3 rounded-md hover:bg-muted transition-colors">
                <div className="flex items-center gap-3">
                    <Shield className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Privacy Policy</span>
                </div>
            </Link>
             <Link to="/community-guidelines" className="flex items-center justify-between p-3 rounded-md hover:bg-muted transition-colors">
                <div className="flex items-center gap-3">
                    <Heart className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Community Guidelines</span>
                </div>
            </Link>
        </CardContent>
      </Card>

      {/* 5b. Connected Accounts */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-primary" />
            <CardTitle>Connected Accounts</CardTitle>
          </div>
          <CardDescription>Link your accounts so others can find you.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Discord logo */}
              <div className="w-9 h-9 rounded-lg bg-[#5865F2] flex items-center justify-center flex-shrink-0">
                <svg width="18" height="18" viewBox="0 0 127.14 96.36" fill="white">
                  <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z"/>
                </svg>
              </div>
              <div>
                <p className="font-medium text-sm">Discord</p>
                {user?.discordUsername ? (
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                    <span className="text-xs text-muted-foreground">@{user.discordUsername}</span>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Not connected</p>
                )}
              </div>
            </div>
            {user?.discordUsername ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDisconnectDiscord}
                disabled={discordLoading || user?.sub?.startsWith('discord:')}
                title={user?.sub?.startsWith('discord:') ? "This is your login method" : ""}
              >
                {discordLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Disconnect'}
              </Button>
            ) : (
              <Button
                size="sm"
                className="bg-[#5865F2] hover:bg-[#4752C4] text-white"
                onClick={handleConnectDiscord}
                disabled={discordLoading}
              >
                {discordLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
                Connect
              </Button>
            )}
          </div>

          {!ytUnavailable && (
            <>
              <Separator />
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-[#ff0033]">
                    <Youtube className="h-5 w-5 text-white" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">YouTube</p>
                    {user?.youtube?.channelId ? (
                      <p className="text-xs text-muted-foreground">
                        {(ytChannels.length || user?.youtubeChannels?.length || 1) > 1 ? `${ytChannels.length || user?.youtubeChannels?.length} channels connected` : '1 channel connected'}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Not connected</p>
                    )}
                  </div>
                </div>
                <Button size="sm" variant={user?.youtube?.channelId ? 'outline' : 'default'} className={user?.youtube?.channelId ? 'flex-shrink-0' : 'flex-shrink-0 bg-[#ff0033] text-white hover:bg-[#cc0029]'} onClick={handleConnectYouTube} disabled={ytLoading} aria-label={user?.youtube?.channelId ? 'Add another YouTube channel' : 'Connect YouTube'}>
                  {ytLoading ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
                  {user?.youtube?.channelId ? 'Add channel' : 'Connect YouTube'}
                </Button>
              </div>

              {user?.youtube?.channelId && ytSuggestion && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg sm:ml-12 border border-border bg-muted/40 p-3">
                  <p className="min-w-0 flex-1 text-xs text-foreground">{ytSuggestion.reason}</p>
                  <Button size="sm" disabled={ytLoading} onClick={() => handleMakePrimary(ytSuggestion.suggestedChannelId)} aria-label="Make suggested channel primary">Make primary</Button>
                </div>
              )}

              {user?.youtube?.channelId && (
                <ul className="space-y-3 sm:ml-12 sm:space-y-2">
                  {(ytChannels.length ? ytChannels : [{ ...user.youtube, primary: true }]).map((c) => {
                    const bits = [ytCount(c.subscriberCount) != null ? `${ytCount(c.subscriberCount)} subs` : null, ytAgo(c.lastUploadAt)].filter(Boolean);
                    return (
                      <li key={c.channelId} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          {c.thumbnail ? (
                            <img src={c.thumbnail} alt="" className="h-8 w-8 flex-shrink-0 rounded-lg object-cover" />
                          ) : (
                            <div className="h-8 w-8 flex-shrink-0 rounded-lg bg-muted" />
                          )}
                          <div className="min-w-0">
                            <p className="break-words text-sm sm:truncate">
                              {c.title}{c.handle ? ` · ${ytAt(c.handle)}` : ''}
                              {c.primary && <span className="ml-2 rounded bg-green-500/15 px-1.5 py-0.5 text-[10px] font-medium text-green-500">Primary</span>}
                            </p>
                            {bits.length > 0 && <p className="truncate text-xs text-muted-foreground">{bits.join(' · ')}</p>}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0 sm:flex-nowrap">
                          {!c.primary && ytChannels.length > 1 && (
                            <Button variant="ghost" size="sm" disabled={ytLoading} onClick={() => handleMakePrimary(c.channelId)}>Make primary</Button>
                          )}
                          {ytConfirm === c.channelId ? (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => setYtConfirm(null)} disabled={ytLoading}>Cancel</Button>
                              <Button variant="destructive" size="sm" onClick={() => handleRemoveChannel(c.channelId)} disabled={ytLoading} aria-label="Confirm remove YouTube channel">
                                {ytLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Remove?'}
                              </Button>
                            </>
                          ) : (
                            <Button variant="outline" size="sm" onClick={() => setYtConfirm(c.channelId)} aria-label={`Remove ${c.title}`}>Remove</Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                  <li className="text-xs text-muted-foreground">Google only lets us see the one channel you pick each time. Tap Add channel and choose a different one to link more.</li>
                </ul>
              )}

              {user?.youtube?.channelId && (
                <div className="space-y-3 sm:pl-12">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="yt-show" className="text-sm font-normal">Show my YouTube on my profile</Label>
                    <Switch id="yt-show" checked={!user.youtube.hidden} disabled={ytLoading} onCheckedChange={(on) => setYtPref({ hidden: !on })} />
                  </div>
                  <Button variant="outline" size="sm" disabled={ytLoading} onClick={() => setYtPref({ useYoutubeName: true }, 'Display name updated')}>Use my primary channel name as my display name</Button>
                  <p className="text-xs text-muted-foreground">Chatting in Mwosa's YouTube live earns points once your channel is connected.</p>
                </div>
              )}
              {!user?.youtube?.channelId && <p className="text-xs sm:pl-12 text-muted-foreground">Chatting in Mwosa's YouTube live earns points once your channel is connected.</p>}
            </>
          )}

          {user?.discordUsername && (
            <>
              <Separator />
              <div className="flex items-center justify-between">
                <Label htmlFor="discord-profile" className="flex-1 text-sm">Show Discord username on my profile</Label>
                <Switch
                  id="discord-profile"
                  checked={showDiscordOnProfile}
                  onCheckedChange={handleDiscordProfileToggle}
                  className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* 5c. Add email — shown for Discord-only accounts */}
      {isDiscordOnly && (
        <Card className="border-yellow-500/20">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-yellow-500" />
              <CardTitle>Add an Email Address</CardTitle>
            </div>
            <CardDescription>
              Your account uses Discord to sign in. Add an email so you can recover your account and link a Stripe subscription.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {verifyStep === 'idle' || verifyStep === 'sending' ? (
              <div className="flex items-center gap-2">
                <Input
                  type="email"
                  placeholder="your@email.com"
                  value={addEmailInput}
                  onChange={(e) => setAddEmailInput(e.target.value)}
                  className="flex-1"
                />
                <Button onClick={handleAddEmail} disabled={addEmailLoading || !addEmailInput.trim()}>
                  {addEmailLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save & Verify'}
                </Button>
              </div>
            ) : (verifyStep === 'code' || verifyStep === 'verifying') ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Enter the 6-digit code sent to your email.</p>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="6-digit code"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    maxLength={6}
                    className="w-36"
                    autoFocus
                  />
                  <Button onClick={handleConfirmVerification} disabled={verifyStep === 'verifying' || verifyCode.length !== 6}>
                    {verifyStep === 'verifying' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Confirm'}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-green-500 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Email verified and saved!</p>
            )}
          </CardContent>
        </Card>
      )}

      </> /* end connections tab */}

      {/* ── Billing tab ── */}
      {activeTab === 'billing' && <>
      <BillingSection />
      {/* Expand to a bundle (additional apps) */}
      <BundleSegment />
      </> /* end billing tab */}

      {/* ── Account tab (continued) — Danger Zone ── */}
      {activeTab === 'account' && <>

      {/* 6. Account Management */}
      <Card className="border-red-500/20 shadow-none">
        <CardHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            <CardTitle className="text-red-500">Danger Zone</CardTitle>
          </div>
          <CardDescription>Irreversible actions for your account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
             <div className="flex items-center justify-between">
                <div>
                    <h4 className="font-medium">Deactivate Account</h4>
                    <p className="text-sm text-muted-foreground">Temporarily disable your profile.</p>
                </div>
                <Dialog open={isDeactivateOpen} onOpenChange={setIsDeactivateOpen}>
                    <DialogTrigger asChild>
                         <Button variant="outline">Deactivate</Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Deactivate Account?</DialogTitle>
                            <DialogDescription>
                                This will temporarily hide your profile and content. You can reactivate it anytime by logging back in.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsDeactivateOpen(false)}>Cancel</Button>
                            <Button variant="destructive" onClick={handleDeactivate}>Deactivate</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
            
            <Separator />

             <div className="flex items-center justify-between">
                <div>
                    <h4 className="font-medium">Delete Account</h4>
                    <p className="text-sm text-muted-foreground">Permanently remove your account and data.</p>
                </div>
                 <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                    <DialogTrigger asChild>
                         <Button variant="destructive">Delete Account</Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Are you absolutely sure?</DialogTitle>
                            <DialogDescription>
                                This action cannot be undone. This will permanently delete your account and remove your data from our servers.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>Cancel</Button>
                            <Button variant="destructive" onClick={handleDelete}>Delete Permanently</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </CardContent>
      </Card>

      </> /* end account tab (danger zone) */}

      </div>{/* end space-y-8 */}
    </div>
  );
};

export default AccountSettingsPage;