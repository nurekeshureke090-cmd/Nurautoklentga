// Backend bilan bir xil: backend/src/modules/image/shot-beats.ts
/**
 * Ovoz matnini (narration) kadrlarga bo'lish.
 *
 * Har bir kadr ovozning aniq bir bo'lagiga (beat) bog'lanadi: rasm shu bo'lakda
 * aytilgan narsani ko'rsatadi va montajda shu bo'lak o'qilayotganda ekranda
 * turadi. Barcha so'zlar tartibi bilan saqlanadi — `beats.join(' ')` asl matnga
 * (bo'shliqlarsiz) teng bo'ladi, montaj shuni tekshiradi.
 */
export function splitNarrationIntoBeats(narration: string, count: number): string[] {
  const words = narration.trim().split(/\s+/).filter(Boolean);
  const n = Math.max(1, Math.floor(count));
  if (words.length === 0) return [];
  if (n === 1) return [words.join(' ')];
  // So'z kadrdan kam bo'lsa — har so'zga bitta kadr (kadr soni kamayadi)
  if (words.length <= n) return words;

  // Gap oxiri bo'lgan so'zlar indekslari — kesishni shu yerlarga yaqinlashtiramiz
  const sentenceEnds = new Set<number>();
  words.forEach((w, i) => {
    if (/[.!?…;:]["'”’»)]*$/.test(w)) sentenceEnds.add(i + 1);
  });

  const cuts: number[] = [];
  let prev = 0;
  for (let k = 1; k < n; k++) {
    const ideal = Math.round((words.length * k) / n);
    const remaining = n - k; // shundan keyin qoladigan bo'laklar soni
    const lo = prev + 1;
    const hi = words.length - remaining;
    // Ideal nuqtaga yaqin gap oxirini qidiramiz (bo'lak uzunligining ~35% oralig'ida)
    const window = Math.max(2, Math.round(words.length / n * 0.35));
    let best = Math.min(Math.max(ideal, lo), hi);
    let bestDist = Infinity;
    for (const end of sentenceEnds) {
      if (end < lo || end > hi) continue;
      const dist = Math.abs(end - ideal);
      if (dist <= window && dist < bestDist) {
        best = end;
        bestDist = dist;
      }
    }
    cuts.push(best);
    prev = best;
  }

  const beats: string[] = [];
  let start = 0;
  for (const cut of [...cuts, words.length]) {
    beats.push(words.slice(start, cut).join(' '));
    start = cut;
  }
  return beats;
}

/** Sarlavhadan qisqa mavzu satri (har bir promptga qo'shiladi) */
export function topicLine(title: string | undefined): string {
  return (title ?? '').replace(/\s+/g, ' ').replace(/[#*_`]/g, '').trim().slice(0, 140);
}

/**
 * AI ishlamasa ishlatiladigan shablon: avval aynan shu bo'lakda aytilgan
 * voqea, keyin mavzu va qism sahnasi. Rasm modeli matnni ko'p tilda tushunadi.
 */
export function fallbackBeatPrompt(params: { title?: string; beat: string; visual?: string }): string {
  const topic = topicLine(params.title);
  const beat = params.beat.replace(/\s+/g, ' ').trim();
  const setting = (params.visual ?? '')
    .replace(/^Cinematic 4K,\s*YouTube thumbnail quality,\s*/i, '')
    .replace(/Same scene,.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  // Avtomatik ssenariy "Illustration inspired by this narration: <qism
  // boshidagi gap>" yozadi — bu boshqa lahzani takrorlaydi, promptga kirmaydi.
  const usefulSetting = setting && !/^illustration inspired by this narration/i.test(setting) ? setting : '';
  return [
    `Illustrate this moment: "${beat}"`,
    topic ? `Video topic: ${topic}` : '',
    usefulSetting ? `Setting: ${usefulSetting}` : '',
    'Show the specific people, place and era mentioned',
  ].filter(Boolean).join('. ');
}
