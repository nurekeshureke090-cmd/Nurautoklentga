import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { PipelineProvider } from '@/context/PipelineContext';
import { SettingsProvider } from '@/context/SettingsContext';
import ToastProvider from '@/components/providers/ToastProvider';
import ErrorBoundary from '@/components/providers/ErrorBoundary';
import GlobalErrorLogging from '@/components/providers/GlobalErrorLogging';

export const metadata: Metadata = {
  title: 'NurAuto - AI YouTube Studiyasi',
  description: 'AI bilan boshqariladigan YouTube video yaratish studiyasi. Tadqiqot, ssenariy va miniatyura generatsiyasi.',
  keywords: ['youtube', 'ai', 'video', 'ssenariy', 'miniatyura', 'tadqiqot'],
  authors: [{ name: 'NurAuto Jamoasi' }],
  openGraph: {
    title: 'NurAuto - AI YouTube Studiyasi',
    description: 'AI bilan boshqariladigan YouTube video yaratish studiyasi',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#050508',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased">
        <GlobalErrorLogging />
        <ErrorBoundary>
          <AuthProvider>
            <PipelineProvider>
              <SettingsProvider>
                <ToastProvider />
                {children}
              </SettingsProvider>
            </PipelineProvider>
          </AuthProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
