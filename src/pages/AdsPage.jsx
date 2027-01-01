import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';

// /ads — one-page summary that sends businesses to the full sponsor site.
// Numbers come from the sponsor site's public feed; these are the fallback.
const SITE = 'https://sponsors.thehomies.app';
const FALLBACK = { views30: 650000, hours90: 35510, us: 0.745, men: 0.746 };
const n = (x) => Math.round(x).toLocaleString('en-US');
const display = { fontFamily: '"Anton Ads", Anton, Impact, "Arial Black", sans-serif', fontWeight: 400 };
const Button = ({ className = '' }) => (
  <a href={SITE} className={`inline-flex min-h-[56px] items-center justify-center rounded-lg px-8 text-lg font-bold ${className}`}>
    See packages and prices
  </a>
);

export default function AdsPage() {
  const [d, setD] = useState(FALLBACK);
  useEffect(() => {
    let alive = true;
    fetch(`${SITE}/api/network`).then((r) => (r.ok ? r.json() : Promise.reject())).then((x) => {
      if (alive && x?.d30?.views && x?.d90?.hours) setD({ views30: x.d30.views, hours90: x.d90.hours, us: x.us, men: x.men2554, imp: x.impressions?.total || 0 });
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const facts = [[n(d.views30), 'views in 30 days'], [n(d.hours90), 'hours watched in 90 days'], [`${Math.round(d.us * 100)}%`, 'of views from the US'], [`${Math.round(d.men * 100)}%`, 'of views from men 25 to 54']];
  return (
    <div className="min-h-screen bg-[#0b0a09] text-[#f7f3ea]">
      <Helmet>
        <title>Advertise with The Homies</title>
        <meta name="description" content="Put your business in front of The Homies Hub Network: three YouTube channels plus the app, website, members chat, podcast and emails. From $100." />
        <link rel="canonical" href="https://www.thehomies.app/ads" />
      </Helmet>
      <style>{'@font-face{font-family:"Anton Ads";src:url(/fonts/anton-latin-400-normal.woff2) format("woff2");font-display:swap}'}</style>
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-10 md:grid-cols-2 md:py-16">
        <div>
          <h1 className="leading-[1.06]" style={{ ...display, color: '#f7f3ea', fontSize: 'clamp(42px, 5.4vw, 72px)' }}>
            One ad. Three channels. {n(Math.floor(d.views30 / 10000) * 10000)}+ views a month.
          </h1>
          <p className="mt-5 max-w-md text-lg text-[#b9b0a1]">
            Your business runs across The Homies Hub, Clips and Gaming, and in our app feed. Packages start at $100, and bigger ones add our website, members chat, podcast, emails and socials.
          </p>
          <Button className="mt-7 bg-[#D2B069] text-[#17110a] hover:bg-[#E4C686]" />
        </div>
        <img src="/ads-host.webp" alt="Mwosa, host of The Homies" width="720" height="720" className="mx-auto w-full max-w-md" />
      </div>
      <div className="bg-white text-[#17110a]">
        {d.imp > 0 && (
          <div className="mx-auto max-w-6xl px-5 pt-9">
            <h2 className="text-xl font-bold" style={{ color: '#17110a' }}>Impressions across the network</h2>
            <p className="leading-[1.1]" style={{ ...display, fontSize: 'clamp(64px, 14vw, 190px)' }}>{n(d.imp)}</p>
            <p className="text-[17px]">Every time our content has been shown, all platforms combined</p>
          </div>
        )}
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-9 md:grid-cols-4">
          {facts.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-[15px]">{label}</dt>
              <dd className="leading-tight" style={{ ...display, fontSize: 'clamp(30px, 3.6vw, 46px)' }}>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="grid gap-8 md:grid-cols-3">
          {[['We say it', 'The host reads your message in his own voice, inside the videos.'], ['You track it', 'Your private dashboard shows every video your ad is on and its estimated impressions.'], ['It gets delivered', 'Every package has guaranteed views. Your ad keeps running until you get them.']].map(([t, b]) => (
            <div key={t}><h2 className="text-3xl leading-tight" style={{ ...display, color: '#f7f3ea' }}>{t}</h2><p className="mt-2 text-[17px] text-[#b9b0a1]">{b}</p></div>
          ))}
        </div>
        <Button className="mt-10 w-full border-2 border-[#D2B069] text-[#f7f3ea] hover:bg-[#D2B069] hover:text-[#17110a] md:w-auto" />
      </div>
    </div>
  );
}
