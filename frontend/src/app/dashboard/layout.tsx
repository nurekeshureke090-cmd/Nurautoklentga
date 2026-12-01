'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';
import LicenseGate from '@/components/dashboard/LicenseGate';
import { PageLoader } from '@/components/animations/Loader';
import { AnimatePresence } from 'framer-motion';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  // Sahifa almashganda scroll'ni tepaga qaytarish (navigatsiya sezilishi uchun)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  if (isLoading) return <PageLoader message="Loading NurAuto..." />;
  if (!isAuthenticated) return null;

  return (
    <div className="dashboard-shell min-h-dvh">
      <Sidebar isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
      <AnimatePresence>
        {isMenuOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setIsMenuOpen(false)}
            className="sidebar-overlay"
          />
        )}
      </AnimatePresence>
      <div className="main-content">
        <Header onMenuToggle={() => setIsMenuOpen(true)} isMenuOpen={isMenuOpen} />
        <LicenseGate />
        <div className="content-wrap dash-glow relative">
          <AnimatePresence mode="wait">
            <div key={pathname} className="relative">{children}</div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
