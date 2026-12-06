'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { setAccessToken } from '@/lib/security';
import { logClientError } from '@/lib/clientErrorLogger';
import { LifeBuoy } from 'lucide-react';

export default function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<'loading' | 'error'>('loading');
  const [error, setError] = useState('');
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const handleCallback = async () => {
      try {
        const fragment = new URLSearchParams(window.location.hash.slice(1));
        const token = fragment.get('token') ?? searchParams.get('token');
        if (token) window.history.replaceState({}, '', '/auth/callback');
        const errorMsg = searchParams.get('error');

        if (errorMsg) {
          setStatus('error');
          setError(errorMsg === 'authentication_failed' ? 'Autentifikatsiya amalga oshmadi. Qayta urinib ko\'ring.' : errorMsg);
          logClientError(`Auth callback error: ${errorMsg}`, { level: 'warn' });
          return;
        }

        if (!token) {
          setStatus('error');
          setError('Token olinmadi. Qayta urinib ko\'ring.');
          logClientError('Auth callback: token missing', { level: 'warn' });
          return;
        }

        setAccessToken(token);
        await refreshUser();
        // To'g'ridan-to'g'ri dashboardga — ortiqcha oraliq sahifa ko'rsatilmaydi
        router.replace('/dashboard');
      } catch (e) {
        setStatus('error');
        setError('Autentifikatsiyani tugatib bo\'lmadi. Qayta urinib ko\'ring.');
        logClientError('Auth callback exception', {
          stack: e instanceof Error ? e.stack : undefined,
        });
      }
    };

    handleCallback();
  }, [searchParams, refreshUser, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-mesh">
      <div className="glass rounded-3xl p-8 shadow-2xl max-w-sm w-full mx-4 text-center animate-scale-in">
        {status === 'loading' && (
          <div className="space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/30">
              <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
            <h2 className="text-lg font-semibold text-white">Tekshirilmoqda...</h2>
            <p className="text-sm text-gray-400">Ma&apos;lumotlaringiz tasdiqlanmoqda</p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4 animate-fade-up">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center shadow-lg shadow-red-500/30">
              <span className="text-3xl">✕</span>
            </div>
            <h2 className="text-lg font-semibold text-red-300">Autentifikatsiya xatosi</h2>
            <p className="text-sm text-gray-400">{error}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => router.replace('/login')}
                className="px-6 py-2 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-500 transition-colors"
              >
                Qayta urinish
              </button>
              <Link
                href="/support"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-white/10 text-sm font-medium text-gray-300 no-underline transition-colors hover:border-white/25 hover:text-white"
              >
                <LifeBuoy size={14} />
                Yordam
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
