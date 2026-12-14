import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/api/homieshub';
import { useAuth } from '@/contexts/AuthContext';

// "Continue with The Homies" for multicam.thehomies.app: mint a 60 s single-use handoff
// code with the signed-in session and send the browser to the multicam app, which exchanges it.
// Signed out -> open the sign-in modal and come back here after.
const MULTICAM_URL = (import.meta.env.VITE_MULTICAM_URL || 'https://multicam.thehomies.app').replace(/\/+$/, '');

export default function ConnectMulticamPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (loading || ran.current) return;
    if (!user) {
      ran.current = true;
      navigate('/?openAuth=1&tab=signin&redirect=/connect/multicam', { replace: true });
      return;
    }
    ran.current = true;
    api.post('/auth/handoff-code', { purpose: 'multicam' })
      .then((r) => {
        const code = r?.data?.result?.code;
        if (!code) throw new Error('no code');
        window.location.replace(`${MULTICAM_URL}/auth?code=${encodeURIComponent(code)}`);
      })
      .catch(() => setError('Could not sign you in to Multicam. Try again.'));
  }, [user, loading, navigate]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 text-center">
      {error ? (
        <div className="space-y-3">
          <p className="text-red-400">{error}</p>
          <button className="underline" onClick={() => { ran.current = false; setError(''); window.location.reload(); }}>Try again</button>
        </div>
      ) : (
        <p className="text-muted-foreground">Opening Multicam…</p>
      )}
    </div>
  );
}
