import { useEffect } from 'react';

// /react -> The Homies React (react.thehomies.app): send Mwosa videos to react to on stream.
// Keeps ?share= / ?url= / ?text= so a link shared into the app lands pre-filled there.
export default function ReactRedirect() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const share = q.get('share') || q.get('url') || q.get('text') || '';
    window.location.replace('https://react.thehomies.app/' + (share ? `?share=${encodeURIComponent(share.slice(0, 500))}` : ''));
  }, []);
  return <div className="min-h-screen bg-black text-gray-400 flex items-center justify-center">Opening The Homies React…</div>;
}
