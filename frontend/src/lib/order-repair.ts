/**
 * AI ba'zan to'liq bo'lmagan yoki takrorli tartib qaytaradi (masalan, 24 ta
 * kadrdan 22 tasi yoki bir rasm ikki marta). Butunlay rad etish o'rniga
 * ishonchli qismini olamiz: birinchi uchragan yaroqli raqam o'z joyida
 * qoladi, bo'sh joylarga esa ishlatilmagan rasmlar — iloji bo'lsa joriy
 * o'rnidagisi — qo'yiladi. Natija doim 1..n ning to'liq o'rin almashtirishi.
 */
export function repairImageOrder(raw: unknown, n: number): { ids: number[]; repaired: number } | null {
  if (!Array.isArray(raw) || n < 1) return null;
  const used = new Set<number>();
  const slots: Array<number | null> = Array.from({ length: n }, (_, i) => {
    const v = raw[i];
    const id = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v;
    if (!Number.isInteger(id) || (id as number) < 1 || (id as number) > n || used.has(id as number)) return null;
    used.add(id as number);
    return id as number;
  });
  const valid = slots.filter((x) => x !== null).length;
  if (valid < Math.ceil(n / 2)) return null;
  const free = Array.from({ length: n }, (_, i) => i + 1).filter((id) => !used.has(id));
  let repaired = 0;
  const ids = slots.map((id, i) => {
    if (id !== null) return id;
    repaired++;
    const own = free.indexOf(i + 1);
    return free.splice(own >= 0 ? own : 0, 1)[0]!;
  });
  return { ids, repaired };
}
