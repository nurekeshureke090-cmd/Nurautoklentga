'use client';

import { useEffect } from 'react';
import { installGlobalErrorLogging } from '@/lib/clientErrorLogger';

/** Saytdagi har qanday JS xatosini backend log fayliga yuboruvchi komponent */
export default function GlobalErrorLogging() {
  useEffect(() => {
    installGlobalErrorLogging();
  }, []);

  return null;
}
