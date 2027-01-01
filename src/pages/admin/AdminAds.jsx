import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import api from '@/api/homieshub';

// Feed ads. Everything is stored on sponsors.thehomies.app; our backend passes these calls through (owner only).
const Check = ({ label, checked, onChange }) => (
  <label className="flex min-h-[40px] items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[#D2B069]" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
);

function AdRow({ ad, change, busy }) {
  const [url, setUrl] = useState(ad.url);
  const [line, setLine] = useState(ad.line);
  const ended = ad.sponsor && ad.status !== 'live';
  return (
    <div className="border-t border-white/10 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-semibold">{ad.brand}</p><p className="text-sm text-white/60">{ended ? 'Ended' : ad.active ? 'Showing' : 'Off'} · {ad.seen.toLocaleString()} views · {ad.clicks.toLocaleString()} taps</p></div>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => change({ action: 'save', id: ad.id, active: !ad.active })}>{ad.active ? 'Turn off' : 'Turn on'}</Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5">
        {(ad.spots || []).map((s) => <Check key={s.key} label={`${s.label} (${s.seen.toLocaleString()} / ${s.clicks.toLocaleString()})`} checked={s.on} onChange={(on) => !busy && change({ action: 'save', id: ad.id, spots: ad.spots.filter((x) => (x.key === s.key ? on : x.on)).map((x) => x.key) })} />)}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input aria-label={`Line for ${ad.brand}`} value={line} maxLength={90} onChange={(e) => setLine(e.target.value)} />
        <Input aria-label={`Where a tap goes for ${ad.brand}`} value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button disabled={busy || (url === ad.url && line === ad.line)} onClick={() => change({ action: 'save', id: ad.id, url, line })}>Save</Button>
      </div>
    </div>
  );
}

export default function AdminAds() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState({ brand: '', line: '', url: '' });
  const put = (r, all) => { setData(r.data.result); if (all) setForm(r.data.result.settings); }; // saving one ad keeps unsaved switches
  const why = (e) => e.response?.data?.message || 'That didn\'t work. Try again.';
  useEffect(() => { api.get('/admin/feed-ads').then((r) => put(r, true)).catch((e) => setError(why(e))); }, []);
  const change = async (body) => {
    setBusy(true);
    try { put(await api.post('/admin/feed-ads', body), body.action === 'settings'); toast({ title: 'Saved' }); return true; } catch (e) { toast({ title: why(e), variant: 'destructive' }); return false; } finally { setBusy(false); }
  };
  const openDesk = async () => {
    const tab = window.open('', '_blank'); // opened on the tap so the browser doesn't block it
    try { const r = await api.post('/admin/feed-ads/login', {}); tab.opener = null; tab.location = r.data.result.url; } catch (e) { tab?.close(); toast({ title: why(e), variant: 'destructive' }); }
  };
  return (
    <div className="max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-black">Ads</h1><p className="text-white/60">Sponsor ads across thehomies.app: feed, banner, chat and emails.</p></div>
        <Button onClick={openDesk}><ExternalLink className="mr-2 h-4 w-4" />Open the full ads desk</Button>
      </div>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!data && !error && <Loader2 className="h-6 w-6 animate-spin" />}
      {data && form && (
        <>
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            {[['banner', 'Show the banner across thehomies.app'], ['chat', 'Show the sponsor spot in Homies Chat'], ['email', 'Put a sponsor in our promo emails to members']].map(([k, label]) => <Check key={k} label={label} checked={!!form[k]} onChange={(v) => setForm({ ...form, [k]: v })} />)}
            <Check label="Show ads in the feed" checked={form.on} onChange={(on) => setForm({ ...form, on })} />
            <Check label="Always make an ad the first thing people see" checked={form.first} onChange={(first) => setForm({ ...form, first })} />
            <label className="mt-2 flex items-center gap-3">Show an ad after every <Input type="number" min={2} max={50} className="w-20" value={form.every} onChange={(e) => setForm({ ...form, every: e.target.value })} /> videos</label>
            <Button className="mt-4" disabled={busy} onClick={() => change({ action: 'settings', ...form })}>Save settings</Button>
          </section>
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <h2 className="mb-3 text-xl font-bold">Ads taking turns</h2>
            {data.ads.map((ad) => <AdRow key={`${ad.id}-${ad.url}-${ad.line}`} ad={ad} change={change} busy={busy} />)}
            <div className="grid gap-2 border-t border-white/10 pt-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
              {[['brand', 'Name'], ['line', 'Line'], ['url', 'Where a tap goes']].map(([k, label]) => <Input key={k} aria-label={label} placeholder={label} value={fresh[k]} onChange={(e) => setFresh({ ...fresh, [k]: e.target.value })} />)}
              <Button disabled={busy} onClick={async () => { if (await change({ action: 'save', ...fresh })) setFresh({ brand: '', line: '', url: '' }); }}>Add ad</Button>
            </div>
            <p className="mt-3 text-sm text-white/60">The numbers are times shown / clicks. Upload a video, picture, logo or podcast read from the full ads desk.</p>
          </section>
        </>
      )}
    </div>
  );
}
