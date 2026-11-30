'use client';

import { Toaster } from 'react-hot-toast';

export default function ToastProvider() {
  return (
    <Toaster
      position="top-right"
      gutter={10}
      toastOptions={{
        duration: 4000,
        style: {
          background: '#18182a',
          color: '#f0f0f5',
          border: '1px solid rgba(255,255,255,0.07)',
          borderRadius: '12px',
          padding: '12px 16px',
          fontSize: '13px',
          fontWeight: 500,
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          maxWidth: '420px',
          lineHeight: '1.5',
        },
        success: {
          iconTheme: {
            primary: '#22c55e',
            secondary: '#18182a',
          },
        },
        error: {
          iconTheme: {
            primary: '#ef4444',
            secondary: '#18182a',
          },
          duration: 5000,
        },
      }}
    />
  );
}
