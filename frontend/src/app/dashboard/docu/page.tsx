'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Studio } from '@/components/docu/studio';
import { filmFromPlan, loadDocuPlan, type DocuPlan } from '@/lib/docu/plan';
import { usePipeline } from '@/context/PipelineContext';

export default function DocuPage() {
  const { script } = usePipeline();
  const [plan, setPlan] = useState<DocuPlan | null>(null);
  useEffect(() => { setPlan(loadDocuPlan()); }, []);
  const live = useMemo(() => (plan ? filmFromPlan(plan) : null), [plan]);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-[#c4a15a]/40 bg-[#1a1612] px-4 py-3 text-sm text-[#e7dcc6]">
        {plan ? (
          <p>
            <strong>{plan.title}</strong> — {plan.images.length} ta rasm joyiga qo‘yilgan.
            Rasm yetmasa, chapdan namuna videoni oching yoki{' '}
            <Link href="/dashboard/image" className="underline">vizual studiyada</Link> yarating.
          </p>
        ) : (
          <p>
            Hali reja yo‘q. Kanalni ulang, tarix yo‘nalishini tanlang, senariy va ovozni yarating,
            keyin <Link href="/dashboard/image" className="underline">vizual studiya</Link> rasmlarni extension orqali oladi.
            {script ? ` Hozirgi senariy: ${script.title}.` : ''}
          </p>
        )}
      </div>
      <Studio live={live} />
    </div>
  );
}
