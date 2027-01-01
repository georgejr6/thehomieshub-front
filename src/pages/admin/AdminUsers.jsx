import { Sensitive, RevealToggle } from '@/components/admin/Sensitive';
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Search, ShieldBan, ShieldCheck, ShieldOff, UserCheck, MessageSquare, MicOff, Mic, Loader2, RefreshCw, CheckCircle2, XCircle, Crown, CalendarDays, Filter, Users2, AlertTriangle, Globe, Copy, Activity, Video, Bookmark, Music, Download, Fingerprint, MapPin, ShieldAlert, Flag } from 'lucide-react';
import { DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader } from '@/components/ui/card'; // kept for DirectMessageDialog
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useNavigate } from 'react-router-dom';
import api from '@/api/homieshub';

const DiscordIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057.1 18.08.114 18.1.134 18.11a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
  </svg>
);

const PLAN_LABELS = [
  'Homies Monthly', 'Homies 3 Months', 'Homies 6 Months', 'Homies Yearly',
  'Digital Nomad Monthly', 'Digital Nomad 3 Months', 'Digital Nomad 6 Months', 'Digital Nomad Yearly',
  'Discord Only', 'Manual Grant',
];
const DURATION_PRESETS = [
  { label: '1 Month',  days: 30 },
  { label: '3 Months', days: 90 },
  { label: '6 Months', days: 180 },
  { label: '1 Year',   days: 365 },
];

function fmtExpiry(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isMembershipActive(user) {
  if (!user.tags?.includes('member')) return false;
  if (!user.membership?.expiresAt) return true; // legacy tag, no expiry
  return new Date(user.membership.expiresAt) > new Date();
}

const TIERS = [
  { value: 'discord', label: 'Discord Only',  color: '#5865F2', desc: 'Discord server access only' },
  { value: 'homies',  label: 'The Homie',      color: '#D2B069', desc: 'Full app + Discord access' },
  { value: 'nomad',   label: 'Digital Nomad',  color: '#23A55A', desc: 'Everything + mentorship' },
];

const ManageMembershipDialog = ({ user, isOpen, onOpenChange, onUpdate }) => {
  const { toast } = useToast();
  const [tier, setTier] = useState('homies');
  const [mode, setMode] = useState('grant'); // 'grant' | 'custom'
  const [selectedDays, setSelectedDays] = useState(30);
  const [customDate, setCustomDate] = useState('');
  const [planLabel, setPlanLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const active = user ? isMembershipActive(user) : false;
  const expiry = user?.membership?.expiresAt ? fmtExpiry(user.membership.expiresAt) : null;

  useEffect(() => {
    if (user) {
      setTier(user.membership?.tier || 'homies');
      setPlanLabel(user.membership?.planLabel || '');
      setNotes(user.membership?.notes || '');
    }
  }, [user]);

  const handleGrant = async () => {
    setLoading(true);
    try {
      const body = {
        tier,
        planLabel: planLabel || TIERS.find(t => t.value === tier)?.label || 'Manual Grant',
        notes,
        ...(mode === 'custom' && customDate
          ? { expiresAt: customDate }
          : { durationDays: selectedDays }),
      };
      const { data } = await api.post(`/admin/users/${user._id}/membership`, body);
      toast({ title: 'Membership granted!', description: `@${user.username} — expires ${fmtExpiry(data.result.membership?.expiresAt)}` });
      onUpdate(user._id, { membership: data.result.membership, tags: data.result.tags });
      onOpenChange(false);
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to grant membership.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async () => {
    if (!window.confirm(`Revoke membership for @${user.username}?`)) return;
    setLoading(true);
    try {
      await api.delete(`/admin/users/${user._id}/membership`);
      toast({ title: 'Membership revoked', description: `@${user.username}` });
      onUpdate(user._id, { tags: (user.tags || []).filter(t => t !== 'member') });
      onOpenChange(false);
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-yellow-500" />
            Manage Membership — @{user.username}
          </DialogTitle>
          <DialogDescription>
            {active
              ? `Currently active${expiry ? ` · expires ${expiry}` : ''}`
              : user.membership?.expiresAt
                ? `Expired ${expiry}`
                : 'No membership on file'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Tier selector */}
          <div className="space-y-1.5">
            <Label>Subscription Tier</Label>
            <div className="grid grid-cols-3 gap-2">
              {TIERS.map(t => (
                <button
                  key={t.value}
                  onClick={() => setTier(t.value)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    tier === t.value
                      ? 'border-2'
                      : 'border-border bg-secondary/20 hover:border-foreground/30'
                  }`}
                  style={tier === t.value ? { borderColor: t.color, background: `${t.color}15` } : {}}
                >
                  <p className="font-bold text-xs" style={tier === t.value ? { color: t.color } : {}}>{t.label}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{t.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Plan label (optional record note) */}
          <div className="space-y-1.5">
            <Label>Plan Label <span className="text-muted-foreground text-xs">(optional — billing record)</span></Label>
            <Select value={planLabel} onValueChange={setPlanLabel}>
              <SelectTrigger><SelectValue placeholder={TIERS.find(t2 => t2.value === tier)?.label || 'Select…'} /></SelectTrigger>
              <SelectContent>
                {PLAN_LABELS.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Duration */}
          <div className="space-y-1.5">
            <Label>Duration</Label>
            <div className="flex gap-2 flex-wrap">
              {DURATION_PRESETS.map(p => (
                <button
                  key={p.days}
                  onClick={() => { setMode('grant'); setSelectedDays(p.days); }}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    mode === 'grant' && selectedDays === p.days
                      ? 'border-yellow-500 bg-yellow-500/10 text-yellow-500'
                      : 'border-border text-muted-foreground hover:border-foreground'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => setMode('custom')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors flex items-center gap-1.5 ${
                  mode === 'custom'
                    ? 'border-yellow-500 bg-yellow-500/10 text-yellow-500'
                    : 'border-border text-muted-foreground hover:border-foreground'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />Custom
              </button>
            </div>
            {mode === 'custom' && (
              <Input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className="mt-2"
                style={{ colorScheme: 'dark' }}
              />
            )}
            {active && mode === 'grant' && (
              <p className="text-xs text-muted-foreground">
                Extends from current expiry: new expiry will be <span className="text-foreground font-medium">{
                  fmtExpiry(new Date(
                    Math.max(new Date(user.membership?.expiresAt || 0), new Date()).getTime()
                    + selectedDays * 86400000
                  ).toISOString())
                }</span>
              </p>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label>Notes <span className="text-muted-foreground">(optional)</span></Label>
            <Textarea
              placeholder="e.g. CashApp $homieshub, manual payment, promo..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 flex-col sm:flex-row">
          {active && (
            <Button variant="destructive" onClick={handleRevoke} disabled={loading} className="sm:mr-auto">
              Revoke
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancel</Button>
          <Button onClick={handleGrant} disabled={loading || (mode === 'custom' && !customDate)} className="bg-yellow-500 hover:bg-yellow-400 text-black font-bold">
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Crown className="w-4 h-4 mr-2" />}
            {active ? 'Extend' : 'Grant'} Membership
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const DirectMessageDialog = ({ recipient, isOpen, onOpenChange }) => {
  const { toast } = useToast();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (!message.trim() || !recipient?.username) return;
    setLoading(true);
    try {
      await api.post('/messages/send', { recipientUsername: recipient.username, content: message });
      toast({ title: 'Message Sent', description: `Direct message sent to @${recipient.username}.` });
      setMessage('');
      onOpenChange(false);
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to send.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  if (!recipient) return null;
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Message @{recipient.username}</DialogTitle>
          <DialogDescription>Send a private message to this user.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="message">Message</Label>
            <Textarea
              id="message"
              placeholder="Type your message here..."
              className="min-h-[120px]"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSend} disabled={!message.trim() || loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const CONFIDENCE_STYLE = {
  high:   { label: 'High',   color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
  medium: { label: 'Medium', color: '#D2B069', bg: 'rgba(210,176,105,0.12)' },
  low:    { label: 'Low',    color: '#9ca3af', bg: 'rgba(156,163,175,0.12)' },
};

// Shows accounts the backend believes belong to the same person, with the
// reason(s) + confidence, and lets the admin ban the whole cluster at once.
const LinkedAccountsDialog = ({ user, isOpen, onOpenChange, onBanned }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [banning, setBanning] = useState(false);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState({}); // id -> bool

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/admin/users/${user._id}/linked`);
        if (cancelled) return;
        const list = data.result?.items || [];
        setItems(list);
        // pre-select every not-already-banned alt
        setSelected(Object.fromEntries(list.filter(a => !a.isBanned).map(a => [a._id, true])));
      } catch (err) {
        if (!cancelled) toast({ title: 'Error', description: 'Failed to load linked accounts.', variant: 'destructive' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, user, toast]);

  if (!user) return null;

  const selectedIds = Object.keys(selected).filter(id => selected[id]);
  const banTargetIncluded = !user.isBanned;
  const totalToBan = selectedIds.length + (banTargetIncluded ? 1 : 0);

  const handleBanCluster = async () => {
    const ids = [...new Set([...(banTargetIncluded ? [user._id] : []), ...selectedIds])];
    if (!ids.length) return;
    setBanning(true);
    try {
      await api.post('/admin/users/ban-bulk', { userIds: ids, banned: true });
      toast({ title: 'Accounts banned', description: `${ids.length} account${ids.length > 1 ? 's' : ''} banned.` });
      onBanned?.(ids);
      onOpenChange(false);
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to ban accounts.', variant: 'destructive' });
    } finally {
      setBanning(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users2 className="w-4 h-4 text-yellow-500" />
            Possible alt accounts — @{user.username}
          </DialogTitle>
          <DialogDescription>
            Accounts sharing identifying signals (IP, device, email, or payment method) with this user.
            Review before banning — matches are heuristic, not proof.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[50vh] overflow-y-auto space-y-2 py-1">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : items.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-10">No linked accounts detected.</p>
          ) : (
            items.map((a) => {
              const cs = CONFIDENCE_STYLE[a.confidence] || CONFIDENCE_STYLE.low;
              return (
                <div key={a._id} className="flex items-start gap-3 p-2.5 rounded-lg border border-border bg-secondary/20">
                  <input
                    type="checkbox"
                    className="mt-1.5 accent-red-500 h-4 w-4 flex-shrink-0"
                    checked={!!selected[a._id]}
                    disabled={a.isBanned}
                    onChange={(e) => setSelected(s => ({ ...s, [a._id]: e.target.checked }))}
                  />
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarImage src={a.avatarUrl} />
                    <AvatarFallback>{a.username?.[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm truncate">@{a.username}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ color: cs.color, background: cs.bg }}>
                        {cs.label}
                      </span>
                      {a.isBanned && <Badge variant="destructive" className="text-[10px]">Already banned</Badge>}
                      {a.isAdmin && <Badge className="text-[10px]">Admin</Badge>}
                    </div>
                    {a.email && <p className="text-xs text-muted-foreground truncate">{a.email}</p>}
                    <ul className="mt-1 space-y-0.5">
                      {a.reasons.map((r, i) => (
                        <li key={i} className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <span className="inline-block w-1 h-1 rounded-full" style={{ background: (CONFIDENCE_STYLE[r.confidence] || cs).color }} />
                          {r.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DialogFooter className="gap-2 flex-col sm:flex-row">
          {banTargetIncluded && (
            <p className="text-xs text-muted-foreground sm:mr-auto flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-yellow-500" />
              @{user.username} will be banned too.
            </p>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={banning}>Cancel</Button>
          <Button variant="destructive" onClick={handleBanCluster} disabled={banning || totalToBan === 0}>
            {banning ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShieldBan className="w-4 h-4 mr-2" />}
            Ban {totalToBan} account{totalToBan === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

function fmtSeen(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// Full IP history for one user (admin-only).
const IpHistoryDialog = ({ user, isOpen, onOpenChange }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data: resp } = await api.get(`/admin/users/${user._id}/ips`);
        if (!cancelled) setData(resp.result || null);
      } catch {
        if (!cancelled) toast({ title: 'Error', description: 'Failed to load IP history.', variant: 'destructive' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, user, toast]);

  const copy = (ip) => {
    navigator.clipboard?.writeText(ip);
    toast({ title: 'Copied', description: ip });
  };

  if (!user) return null;
  const ips = data?.knownIps || [];

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-yellow-500" />
            IP history — @{user.username}
          </DialogTitle>
          <DialogDescription>
            Addresses seen for this account. Only recorded since IP capture went live — older sessions aren't backfilled.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] overflow-y-auto py-1">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <>
              {data?.signupIp && (
                <div className="mb-3 text-xs text-muted-foreground">
                  Signup IP: <Sensitive className="font-mono text-foreground">{data.signupIp}</Sensitive>
                </div>
              )}
              {ips.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">No IPs recorded yet for this user.</p>
              ) : (
                <div className="space-y-2">
                  {ips.map((k, i) => (
                    <div key={`${k.ip}-${i}`} className="flex items-start gap-2 p-2.5 rounded-lg border border-border bg-secondary/20">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Sensitive className="font-mono text-sm text-foreground">{k.ip}</Sensitive>
                          <button onClick={() => copy(k.ip)} title="Copy IP" className="text-muted-foreground hover:text-foreground">
                            <Copy className="w-3 h-3" />
                          </button>
                          <Badge variant="outline" className="text-[10px]">{k.hits || 1}×</Badge>
                        </div>
                        {k.ua && <p className="text-[11px] text-muted-foreground truncate mt-0.5">{k.ua}</p>}
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {k.firstSeen ? `First ${fmtSeen(k.firstSeen)}` : ''}{k.lastSeen ? ` · Last ${fmtSeen(k.lastSeen)}` : ''}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const fmtDuration = (ms) => {
  if (!ms) return '0m';
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};

// A user's behavioral activity: time-in-app, video/reel history, saves, music.
const UserActivityDialog = ({ user, isOpen, onOpenChange }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [d, setD] = useState(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data: resp } = await api.get(`/admin/users/${user._id}/activity`);
        if (!cancelled) setD(resp.result || null);
      } catch { if (!cancelled) toast({ title: 'Error', description: 'Failed to load activity.', variant: 'destructive' }); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [isOpen, user, toast]);

  if (!user) return null;
  const p = d?.profile, a = d?.activity;
  const fmtD = (x) => x ? new Date(x).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
  const loc = p?.location ? [p.location.city, p.location.region, p.location.country].filter(Boolean).join(', ') : null;

  const Fact = ({ label, value }) => (
    <div className="flex justify-between gap-4 text-sm py-1.5 border-b border-border/30">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground text-right truncate max-w-[62%] font-medium">{value ?? '—'}</span>
    </div>
  );
  const SectionHeader = ({ icon: Icon, title, count }) => (
    <p className="text-[13px] font-bold uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-2">
      <Icon className="w-4 h-4" /> {title}
      {count != null && <span className="text-muted-foreground/60 font-semibold">({count})</span>}
    </p>
  );
  const List = ({ icon: Icon, title, items, render }) => (
    <div>
      <SectionHeader icon={Icon} title={title} count={items?.length || 0} />
      {items?.length ? <div className="space-y-1.5">{items.slice(0, 12).map((it, i) => <div key={i} className="text-sm text-foreground/90 truncate">{render(it)}</div>)}</div> : <p className="text-sm text-muted-foreground">none</p>}
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] rounded-2xl duration-300 data-[state=closed]:duration-200">
        <DialogHeader className="pb-1">
          <div className="flex items-center gap-3">
            <Avatar className="h-11 w-11 flex-shrink-0">
              <AvatarImage src={p?.avatarUrl || user.avatarUrl} />
              <AvatarFallback>{(user.username || '?')[0]?.toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <DialogTitle className="text-lg flex items-center gap-2">
                <span className="truncate">{p?.displayName || p?.name || user.username}</span>
                {p?.tier && p.tier !== 'none' && <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-primary/15 text-primary flex-shrink-0">{p.tier}</span>}
              </DialogTitle>
              <DialogDescription className="truncate">@{user.username}{loc ? `  ·  ${loc}` : ''}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="max-h-[68vh] overflow-y-auto space-y-6 py-1 pr-2">
            <div>
              <SectionHeader icon={Fingerprint} title="Identity" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                <Fact label="Real name (OAuth)" value={p?.name} />
                <Fact label="Email" value={p?.email} />
                <Fact label="Discord handle" value={p?.discordUsername} />
                {p?.youtube?.channelId && (
                  <Fact label="YouTube" value={<>
                    <a href={`https://www.youtube.com/channel/${p.youtube.channelId}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{p.youtube.title || p.youtube.channelId}{p.youtube.handle ? ` (${String(p.youtube.handle).startsWith('@') ? '' : '@'}${p.youtube.handle})` : ''}</a>
                    {p.youtube.hidden && <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">private</span>}
                  </>} />
                )}
                <Fact label="Member since" value={fmtD(p?.createdAt)} />
              </div>
            </div>

            <div>
              <SectionHeader icon={MapPin} title="Location & Access" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                <Fact label="Location (by IP)" value={loc ? <Sensitive mask="••••••">{loc}</Sensitive> : 'unknown'} />
                <Fact label="ISP" value={p?.location?.isp ? <Sensitive mask="••••••">{p.location.isp}</Sensitive> : null} />
                <Fact label="Primary IP" value={p?.primaryIp ? <Sensitive>{p.primaryIp}</Sensitive> : null} />
                <Fact label="Known IPs" value={p?.knownIps?.length ? String(p.knownIps.length) : '—'} />
                <Fact label="Last login" value={fmtD(p?.lastLoginAt)} />
                {p?.vpnFlag?.suspected && (
                  <Fact label="⚠️ VPN/bad actor" value={`${p.vpnFlag.auto ? 'Auto' : 'Manual'}: ${p.vpnFlag.reason}`} />
                )}
              </div>
            </div>

            <div>
              <SectionHeader icon={Activity} title="Engagement" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                <Fact label="Time in app (90d)" value={fmtDuration(a?.totalActiveMs)} />
                <Fact label="Following / Followers" value={`${p?.following || 0} / ${p?.followers || 0}`} />
              </div>
            </div>

            {p?.socials && ['instagram','twitter','tiktok','youtube','website'].some((k) => p.socials[k]) && (
              <div>
                <SectionHeader icon={Globe} title={`Socials ${p.socials.public ? '(public)' : '(private)'}`} />
                <div className="space-y-1 text-sm">
                  {['instagram','twitter','tiktok','youtube','website'].filter((k) => p.socials[k]).map((k) => (
                    <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground capitalize">{k}</span><span className="text-foreground truncate">{p.socials[k]}</span></div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <SectionHeader icon={Video} title="Activity" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                <List icon={Globe} title="Top pages" items={a?.topPages} render={(it) => `${it._id}  ·  ${it.count}×`} />
                <List icon={Video} title="Watch history" items={a?.watched} render={(it) => it.target?.title || `${it.target?.kind || 'video'} ${it.target?.id || ''}`} />
                <List icon={Bookmark} title="Saved / shared" items={a?.saved} render={(it) => `${it.target?.kind || 'item'} ${it.target?.id || ''}`} />
                <List icon={Music} title="Music played" items={a?.music} render={(it) => it.target?.title || it.target?.id} />
                <List icon={Users2} title="Following" items={d?.following} render={(f) => `@${f.username}`} />
              </div>
            </div>

            {d?.botConversation && (
              <div>
                <SectionHeader icon={MessageSquare} title="Bot conversation" count={d.botConversation.status} />
                <div className="space-y-2 bg-muted/30 rounded-xl p-3 max-h-60 overflow-y-auto border border-border/40">
                  {(d.botConversation.messages || []).map((m, i) => (
                    <div key={i} className={`text-sm leading-relaxed ${m.role === 'bot' ? 'text-primary' : 'text-foreground'}`}>
                      <span className="font-semibold">{m.role === 'bot' ? 'Bot' : '@' + user.username}:</span> {m.content}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
const Clockish = () => <CalendarDays className="w-4 h-4 text-muted-foreground" />;

const AdminUsers = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [dmOpen, setDmOpen] = useState(false);
  const [dmRecipient, setDmRecipient] = useState(null);
  const [membershipTarget, setMembershipTarget] = useState(null);
  const [membershipOpen, setMembershipOpen] = useState(false);
  const [linkedTarget, setLinkedTarget] = useState(null);
  const [linkedOpen, setLinkedOpen] = useState(false);
  const [ipTarget, setIpTarget] = useState(null);
  const [ipOpen, setIpOpen] = useState(false);
  const [activityTarget, setActivityTarget] = useState(null);
  const [activityOpen, setActivityOpen] = useState(false);
  const [tierFilter, setTierFilter] = useState('all'); // 'all' | 'discord' | 'homies' | 'nomad' | 'stripe' | 'free'
  // Live count per tier -- shown on EVERY tab at once, not just the active
  // one, so the numbers are always visible and always reflect the full
  // dataset (see getUserTierCounts in admin.controller.js).
  const [tierCounts, setTierCounts] = useState({});
  // Live Discord SERVER member count (external, from Discord's own guild --
  // distinct from any app-side tier/filter above). null = not loaded yet,
  // 'error' = bot unreachable.
  const [discordStats, setDiscordStats] = useState(null);
  const limit = 20;

  const loadUsers = useCallback(async (q = searchTerm, p = page, tier = tierFilter) => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/users', { params: { q, page: p, limit, tier } });
      if (data.status) {
        setUsers(data.result.items || []);
        setTotal(data.result.pagination?.total || 0);
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to load users.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [searchTerm, page, tierFilter]);

  const loadTierCounts = useCallback(async (q = searchTerm) => {
    try {
      const { data } = await api.get('/admin/users/tier-counts', { params: { q } });
      if (data.status) setTierCounts(data.result.counts || {});
    } catch (err) {
      // non-critical -- tabs just won't show a count if this fails
    }
  }, [searchTerm]);

  const loadDiscordStats = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/discord-stats');
      if (data.status) setDiscordStats(data.result);
      else setDiscordStats('error');
    } catch (err) {
      setDiscordStats('error');
    }
  }, []);

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, tierFilter]);

  useEffect(() => {
    loadTierCounts();
    loadDiscordStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadUsers(searchTerm, 1, tierFilter);
    loadTierCounts(searchTerm);
  };

  // BUG FIX (2026-08-01): tier filtering now happens server-side (see
  // getUsers in admin.controller.js) -- picking a new filter must reset to
  // page 1 and refetch, not just re-slice whatever page was already loaded.
  const handleTierFilterChange = (key) => {
    setTierFilter(key);
    setPage(1);
  };

  const handleBan = async (user) => {
    try {
      const { data } = await api.post(`/admin/users/${user._id}/ban`);
      if (data.status) {
        setUsers((prev) => prev.map((u) => u._id === user._id ? { ...u, isBanned: data.result.isBanned } : u));
        toast({ title: data.result.isBanned ? 'User Banned' : 'User Unbanned', description: `@${user.username}` });
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to update user.', variant: 'destructive' });
    }
  };

  const handlePromote = async (user) => {
    const endpoint = user.isAdmin ? `/admin/users/${user._id}/demote` : `/admin/users/${user._id}/promote`;
    try {
      const { data } = await api.post(endpoint);
      if (data.status) {
        setUsers((prev) => prev.map((u) => u._id === user._id ? { ...u, isAdmin: data.result.isAdmin } : u));
        toast({ title: data.result.isAdmin ? 'Promoted to Admin' : 'Admin Role Removed', description: `@${user.username}` });
      }
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to update role.', variant: 'destructive' });
    }
  };

  const handleToggleVpnFlag = async (user) => {
    try {
      if (user.vpnFlag?.suspected) {
        const { data } = await api.delete(`/admin/users/${user._id}/vpn-flag`);
        if (data.status) {
          setUsers((prev) => prev.map((u) => u._id === user._id ? { ...u, vpnFlag: data.result.vpnFlag } : u));
          toast({ title: 'Flag cleared', description: `@${user.username}` });
        }
      } else {
        const note = window.prompt(`Flag @${user.username} as suspected VPN/bad actor — optional note:`, '') ?? undefined;
        if (note === undefined) return; // cancelled
        const { data } = await api.post(`/admin/users/${user._id}/vpn-flag`, { note });
        if (data.status) {
          setUsers((prev) => prev.map((u) => u._id === user._id ? { ...u, vpnFlag: data.result.vpnFlag } : u));
          toast({ title: 'User flagged', description: `@${user.username} — now watched in the flagged Telegram group.` });
        }
      }
    } catch (err) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to update flag.', variant: 'destructive' });
    }
  };

  const handleMute = async (user) => {
    try {
      const { data } = await api.post(`/admin/users/${user._id}/mute`);
      if (data.status) {
        setUsers((prev) => prev.map((u) => u._id === user._id ? { ...u, isMuted: data.result.isMuted } : u));
        toast({ title: data.result.isMuted ? 'User Muted' : 'User Unmuted', description: `@${user.username}` });
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to update user.', variant: 'destructive' });
    }
  };

  const handleMembershipUpdate = (userId, patch) => {
    setUsers(prev => prev.map(u => u._id === userId ? { ...u, ...patch } : u));
    loadTierCounts(); // a grant/revoke moves someone between tiers -- keep the tab counts live
  };

  const handleClusterBanned = (bannedIds) => {
    const set = new Set(bannedIds.map(String));
    setUsers(prev => prev.map(u => set.has(String(u._id)) ? { ...u, isBanned: true } : u));
  };

  // Tier filtering now happens server-side (getUsers query in
  // admin.controller.js) -- `users` is already the correctly-filtered page.
  const filteredUsers = users;

  const totalPages = Math.ceil(total / limit);

  const FILTERS = [
    { key: 'all',     label: 'All Users',      color: null,       textColor: '#fff' },
    { key: 'discord', label: 'Discord Only',   color: '#5865F2',  textColor: '#fff' },
    { key: 'homies',  label: 'The Homie',      color: '#D2B069',  textColor: '#000' },
    { key: 'nomad',   label: 'Digital Nomad',  color: '#23A55A',  textColor: '#fff' },
    { key: 'stripe',  label: 'Stripe Active',  color: '#22c55e',  textColor: '#000' },
    { key: 'expired', label: 'Expired',        color: '#ef4444',  textColor: '#fff' },
    { key: 'free',    label: 'Free',           color: '#6b7280',  textColor: '#fff' },
  ];

  const [downloadingEmails, setDownloadingEmails] = useState(false);
  const downloadEmails = async () => {
    setDownloadingEmails(true);
    try {
      const res = await api.get('/admin/email-export', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `homies-email-list-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast({ title: 'Email list downloaded 📥' });
    } catch (err) {
      toast({ title: 'Download failed', description: err.response?.data?.message || 'Try again.', variant: 'destructive' });
    } finally { setDownloadingEmails(false); }
  };

  return (
    <div className="p-4 md:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">User Management <RevealToggle /></h1>
          <p className="text-sm text-muted-foreground mt-0.5">{total} total users</p>
        </div>
        <form onSubmit={handleSearch} className="flex gap-2">
          <Button type="button" variant="outline" onClick={downloadEmails} disabled={downloadingEmails} className="gap-2 whitespace-nowrap">
            {downloadingEmails ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Emails
          </Button>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name or email..."
              className="pl-9 w-64"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button type="submit" variant="outline" size="icon" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => { loadUsers(); loadTierCounts(); loadDiscordStats(); }} disabled={loading}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </form>
      </div>

      {/* ── Membership filter ── */}
      <div className="bg-card border border-border rounded-xl p-4">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
          <Filter className="w-3.5 h-3.5" /> Filter by Membership
        </p>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map(f => (
            <button
              key={f.key}
              onClick={() => handleTierFilterChange(f.key)}
              className="px-4 py-2 rounded-lg text-sm font-semibold border-2 transition-all"
              style={tierFilter === f.key
                ? { backgroundColor: f.color || '#333', borderColor: f.color || '#666', color: f.textColor }
                : { backgroundColor: 'transparent', borderColor: '#333', color: '#888' }
              }
            >
              {f.label}
              {tierCounts[f.key] != null && (
                <span className="ml-1.5 opacity-80 text-xs">({tierCounts[f.key]})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Discord server total (live, external -- NOT an app membership
          tier, just a reference stat) ── */}
      <div className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#5865F222' }}>
            <DiscordIcon className="h-5 w-5" style={{ color: '#5865F2' }} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Discord Server</p>
            <p className="text-xs text-muted-foreground/70">Live member count, pulled directly from Discord</p>
          </div>
        </div>
        <div className="text-right">
          {discordStats === null ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : discordStats === 'error' ? (
            <span className="text-xs text-red-400">Couldn't reach Discord bot</span>
          ) : (
            <>
              <p className="text-xl font-bold" style={{ color: '#5865F2' }}>{discordStats.humanMembers?.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground/70">members{discordStats.cached ? ' · cached' : ''}</p>
            </>
          )}
        </div>
      </div>

      {/* ── User list ── */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <p className="text-center text-muted-foreground py-16">No users match this filter.</p>
        ) : (
          <div className="divide-y divide-border">
              {filteredUsers.map((user) => {
                const manualActive = isMembershipActive(user);
                const stripeActive = user.subscription?.isActive;
                const expiry = user.membership?.expiresAt ? fmtExpiry(user.membership.expiresAt) : null;
                const tierInfo = TIERS.find(t => t.value === user.membership?.tier);

                return (
                  <div key={user._id} className="flex items-center gap-3 py-3 px-1 hover:bg-muted/30 rounded-lg transition-colors">

                    {/* Avatar + name */}
                    <div
                      className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                      onClick={() => { setActivityTarget(user); setActivityOpen(true); }}
                    >
                      <Avatar className="h-9 w-9 flex-shrink-0">
                        <AvatarImage src={user.avatarUrl} />
                        <AvatarFallback>{user.username?.[0]?.toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{user.name || user.username}</p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs text-muted-foreground">@{user.username}</span>
                          {user.email && (
                            <span className="text-xs text-muted-foreground truncate max-w-[140px]">
                              · {user.email}
                              {user.emailVerified
                                ? <CheckCircle2 className="inline w-2.5 h-2.5 text-green-500 ml-0.5" />
                                : <XCircle className="inline w-2.5 h-2.5 text-yellow-500 ml-0.5" />}
                            </span>
                          )}
                          {user.discordUsername && (
                            <span className="text-xs text-[#5865F2] font-medium">· @{user.discordUsername}</span>
                          )}
                          {user.youtube?.channelId && (
                            <a href={`https://www.youtube.com/channel/${user.youtube.channelId}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="text-xs text-[#ff0033] font-medium hover:underline">
                              · YouTube: {user.youtube.title || user.youtube.channelId}{user.youtube.handle ? ` (${String(user.youtube.handle).startsWith('@') ? '' : '@'}${user.youtube.handle})` : ''}{user.youtube.hidden ? ' · private' : ''}
                            </a>
                          )}
                        </div>
                        {user.linkedCount > 0 && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setLinkedTarget(user); setLinkedOpen(true); }}
                            title="View possible alternate accounts"
                            className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground/70 hover:text-yellow-500 transition-colors"
                          >
                            <Users2 className="w-3 h-3" />
                            {user.linkedCount} possible alt{user.linkedCount === 1 ? '' : 's'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Membership badge — click opens dialog */}
                    <button
                      onClick={() => { setMembershipTarget(user); setMembershipOpen(true); }}
                      className="flex-shrink-0 flex flex-col items-center gap-0.5 group"
                      title="Manage Membership"
                    >
                      {stripeActive ? (
                        <Badge className="bg-green-500/10 text-green-500 border-green-500/30 text-[10px] group-hover:bg-green-500/20">Stripe</Badge>
                      ) : manualActive ? (
                        <>
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full group-hover:opacity-80"
                            style={{ background: `${tierInfo?.color || '#D2B069'}20`, color: tierInfo?.color || '#D2B069', border: `1px solid ${tierInfo?.color || '#D2B069'}40` }}
                          >
                            <Crown className="w-2.5 h-2.5" />
                            {tierInfo?.label || 'Member'}
                          </span>
                          {expiry && <span className="text-[10px] text-muted-foreground">until {expiry}</span>}
                        </>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/60 group-hover:text-muted-foreground border border-dashed border-border rounded-full px-2 py-0.5">
                          Free
                        </span>
                      )}
                    </button>

                    {/* Status badges */}
                    <div className="flex-shrink-0 hidden sm:flex gap-1">
                      {user.vpnFlag?.suspected && (
                        <Badge
                          className="bg-red-600/10 text-red-500 border-red-600/30 text-[10px] cursor-help"
                          title={`${user.vpnFlag.auto ? 'Auto-detected' : 'Manually flagged'}: ${user.vpnFlag.reason || ''}`}
                        >
                          <ShieldAlert className="w-2.5 h-2.5 mr-0.5" /> VPN?
                        </Badge>
                      )}
                      {user.isBanned && <Badge variant="destructive" className="text-[10px]">Banned</Badge>}
                      {user.isMuted && <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/30 text-[10px]">Muted</Badge>}
                      {user.isAdmin && <Badge className="text-[10px]">Admin</Badge>}
                    </div>

                    {/* Always-visible Crown button */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="flex-shrink-0 h-8 w-8 text-yellow-500 hover:bg-yellow-500/10"
                      title="Manage Membership"
                      onClick={() => { setMembershipTarget(user); setMembershipOpen(true); }}
                    >
                      <Crown className="h-4 w-4" />
                    </Button>

                    {/* ··· more actions */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="flex-shrink-0 h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => navigate(`/profile/${user.username}`)}>
                          View Profile
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setDmRecipient(user); setDmOpen(true); }}>
                          <MessageSquare className="mr-2 h-4 w-4" /> Message
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setLinkedTarget(user); setLinkedOpen(true); }}>
                          <Users2 className="mr-2 h-4 w-4" /> Linked accounts
                          {user.linkedCount > 0 && <span className="ml-auto text-xs text-yellow-500">{user.linkedCount}</span>}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setIpTarget(user); setIpOpen(true); }}>
                          <Globe className="mr-2 h-4 w-4" /> IP history
                          {user.ipCount > 0 && <span className="ml-auto text-xs text-muted-foreground">{user.ipCount}</span>}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setActivityTarget(user); setActivityOpen(true); }}>
                          <Activity className="mr-2 h-4 w-4" /> Activity
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleToggleVpnFlag(user)}>
                          <Flag className="mr-2 h-4 w-4" />
                          {user.vpnFlag?.suspected ? 'Clear VPN/bad-actor flag' : 'Flag as VPN/bad actor'}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleMute(user)}>
                          {user.isMuted ? <><Mic className="mr-2 h-4 w-4" /> Unmute</> : <><MicOff className="mr-2 h-4 w-4" /> Mute</>}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handlePromote(user)}>
                          {user.isAdmin
                            ? <><ShieldOff className="mr-2 h-4 w-4" /> Remove Admin</>
                            : <><ShieldCheck className="mr-2 h-4 w-4" /> Make Admin</>}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className={user.isBanned ? '' : 'text-destructive focus:text-destructive'}
                          onClick={() => handleBan(user)}
                        >
                          {user.isBanned ? <><UserCheck className="mr-2 h-4 w-4" /> Unban</> : <><ShieldBan className="mr-2 h-4 w-4" /> Ban</>}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <p className="text-sm text-muted-foreground">{filteredUsers.length} shown · {total} total</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1 || loading}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages || loading}>
                  Next
                </Button>
              </div>
            </div>
          )}
      </div>

      <DirectMessageDialog recipient={dmRecipient} isOpen={dmOpen} onOpenChange={setDmOpen} />
      <LinkedAccountsDialog
        user={linkedTarget}
        isOpen={linkedOpen}
        onOpenChange={(o) => { setLinkedOpen(o); if (!o) setLinkedTarget(null); }}
        onBanned={handleClusterBanned}
      />
      <IpHistoryDialog
        user={ipTarget}
        isOpen={ipOpen}
        onOpenChange={(o) => { setIpOpen(o); if (!o) setIpTarget(null); }}
      />
      <UserActivityDialog
        user={activityTarget}
        isOpen={activityOpen}
        onOpenChange={(o) => { setActivityOpen(o); if (!o) setActivityTarget(null); }}
      />
      <ManageMembershipDialog
        user={membershipTarget}
        isOpen={membershipOpen}
        onOpenChange={(o) => { setMembershipOpen(o); if (!o) setMembershipTarget(null); }}
        onUpdate={handleMembershipUpdate}
      />
    </div>
  );
};

export default AdminUsers;
