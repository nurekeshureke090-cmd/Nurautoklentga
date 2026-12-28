import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { RECIPES, beatAt, type Beat } from "@/lib/docu/beats";
import { FILMS, beatTotal, filmBeats, type Film } from "@/lib/docu/films";
import { HistoryMap } from "@/components/docu/history-map";

const PORTRAIT_NAMES = ["The Emperor", "The Chancellor", "The General", "The Diplomat", "The Heir"];

function ease(t: number) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-stage text-paper">
      {children}
      <div className="grain absolute inset-0" />
      <div className="vignette absolute inset-0" />
    </div>
  );
}

function DateBadge({ text }: { text: string }) {
  return (
    <div className="absolute bottom-5 left-5 border border-ochre/70 bg-ink/75 px-3 py-1 font-serif text-sm tracking-wide text-ochre">
      {text}
    </div>
  );
}

function Flash({ t }: { t: number }) {
  const o = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
  return <div className="absolute inset-0" style={{ background: `rgba(176, 42, 74, ${0.15 + o * 0.75})` }} />;
}

function Chapter({ beat, t }: { beat: Beat; t: number }) {
  const show = ease(Math.min(1, t * 2.2));
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink px-8 text-center">
      <p className="font-serif text-xs tracking-[0.35em] text-ochre uppercase" style={{ opacity: show }}>
        {beat.sub}
      </p>
      <h2
        className="mt-3 max-w-3xl font-serif text-4xl leading-tight text-paper sm:text-5xl"
        style={{ opacity: show, transform: `translateY(${(1 - show) * 12}px)` }}
      >
        {beat.title}
      </h2>
    </div>
  );
}

function Polaroid({ film, t }: { film: Film; t: number }) {
  const enter = ease(Math.min(1, t * 2));
  const blood = Math.max(0, (t - 0.55) / 0.45);
  return (
    <div className="absolute inset-0">
      <img src={film.archiveSrc || "/docu/street.jpg"} alt="" className="kenburns h-full w-full object-cover opacity-70" />
      <div
        className="aberration absolute top-[12%] left-[18%] w-[34%] max-w-xs rotate-[-6deg] bg-paper p-2 pb-8 shadow-2xl"
        style={{ opacity: enter, transform: `translateY(${(1 - enter) * 24}px) rotate(-6deg)` }}
      >
        <img src={film.polaroidSrc || "/docu/p4.jpg"} alt="Arxiv portret" className="aspect-[3/4] w-full object-cover" />
        <p className="absolute right-3 bottom-2 left-3 text-center font-serif text-sm text-blood">{film.polaroid}</p>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 140" style={{ opacity: blood }} aria-hidden>
          <path d="M62 18c6 8-2 14 4 22 8 4 14-6 16 2-6 10-20 6-22 16-2-8-12-6-10-16 6-4-2-12 12-24z" fill="#6b1d2a" />
          <circle cx="78" cy="30" r="2.2" fill="#6b1d2a" />
          <circle cx="48" cy="42" r="1.4" fill="#6b1d2a" />
          <circle cx="70" cy="48" r="1.1" fill="#6b1d2a" />
        </svg>
      </div>
      <DateBadge text={film.polaroidDate} />
    </div>
  );
}

function Cutouts({ film, t }: { film: Film; t: number }) {
  return (
    <div className="absolute inset-0 bg-ink">
      <div className="absolute inset-x-[6%] bottom-0 top-[10%] flex items-end justify-center">
        {film.portraits.map((src, i) => {
          const delay = i * 0.12;
          const local = ease(Math.max(0, Math.min(1, (t - delay) / 0.35)));
          const scale = 0.72 + (4 - Math.abs(i - 2)) * 0.08;
          return (
            <img
              key={src}
              src={src}
              alt={PORTRAIT_NAMES[i] ?? "Portrait"}
              className="aberration -mx-3 h-[94%] w-auto max-w-[23%] object-contain object-bottom"
              style={{
                opacity: local,
                transform: `translateY(${(1 - local) * 36}px) scale(${scale})`,
                zIndex: i === 2 ? 5 : 4 - Math.abs(i - 2),
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function Archive({ src, date, t }: { src: string; date: string; t: number }) {
  const zoom = 1.04 + ease(t) * 0.12;
  const pan = (0.5 - t) * 4;
  return (
    <div className="absolute inset-0 overflow-hidden">
      <img
        src={src}
        alt=""
        className="aberration h-full w-full object-cover"
        style={{ transform: `scale(${zoom}) translateX(${pan}%)`, filter: "sepia(.35) contrast(1.05)" }}
      />
      <DateBadge text={date} />
    </div>
  );
}

function ShipCard({ film, t }: { film: Film; t: number }) {
  const enter = ease(Math.min(1, t * 1.8));
  return (
    <div className="absolute inset-0 bg-[#1c1915]">
      <img src={film.archiveSrc || "/docu/street.jpg"} alt="" className="h-full w-full object-cover opacity-25 blur-[1px]" />
      <div
        className="absolute top-[16%] right-[14%] w-[42%] max-w-md rotate-[4deg] bg-paper p-2 pb-9 shadow-2xl"
        style={{ opacity: enter, transform: `rotate(4deg) translateY(${(1 - enter) * 20}px)` }}
      >
        <img src={film.cardSrc || "/docu/ship.jpg"} alt="Arxiv kema" className="aspect-video w-full object-cover" />
        <p className="absolute right-3 bottom-2 left-3 text-center font-serif text-sm text-ink">{film.cardTitle}</p>
      </div>
      <DateBadge text={film.cardDate} />
    </div>
  );
}

function Stage({ film, beat, t }: { film: Film; beat: Beat; t: number }) {
  return (
    <Frame>
      {beat.kind === "flash" && <Flash t={t} />}
      {beat.kind === "chapter" && <Chapter beat={beat} t={t} />}
      {beat.kind === "polaroid" && <Polaroid film={film} t={t} />}
      {beat.kind === "cutouts" && <Cutouts film={film} t={t} />}
      {beat.kind === "archive" && <Archive src={film.archiveSrc || "/docu/street.jpg"} date={film.archiveDate} t={t} />}
      {beat.kind === "ship" && <ShipCard film={film} t={t} />}
      {beat.kind === "map" && beat.phase && <HistoryMap phase={beat.phase} t={t} theme={film.theme} />}
    </Frame>
  );
}

export function Studio({ live }: { live?: Film | null }) {
  const [playing, setPlaying] = useState(true);
  const [clock, setClock] = useState(28);
  const [filmId, setFilmId] = useState(live?.id ?? FILMS[0]!.id);
  const film = live && filmId === "live" ? live : (FILMS.find((f) => f.id === filmId) ?? live ?? FILMS[0]!);
  const beats = useMemo(() => filmBeats(film), [film]);
  const total = beatTotal(beats);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setClock((c) => (c + dt) % total);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  const { beat, local, index } = beatAt(clock, beats);
  const mm = Math.floor(clock / 60);
  const ss = Math.floor(clock % 60);

  return (
    <main className="min-h-screen bg-ink text-paper">
      <div className="mx-auto grid max-w-6xl gap-6 overflow-x-hidden px-4 py-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="order-2 lg:order-1">
          <p className="font-serif text-xs tracking-[0.28em] text-ochre uppercase">NurAuto</p>
          <h1 className="mt-2 font-serif text-3xl leading-tight">Tarix montaj</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Har bir video shu 5 ta shablondan yig‘iladi. Matn va xarita videoga qarab almashadi.
          </p>
          <ul className="mt-4 space-y-2">
            {(live ? [live, ...FILMS] : FILMS).map((item) => {
              const on = item.id === film.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setFilmId(item.id)}
                    className={`w-full border px-3 py-2 text-left ${on ? "border-ochre bg-panel" : "border-line"}`}
                  >
                    <p className="font-serif text-sm">{item.title}</p>
                    <p className="text-xs text-muted">
                      {item.niche} · {item.minutes} daqiqa
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
          <ol className="mt-5 space-y-2">
            {RECIPES.map((r) => {
              const on = beat.recipe === r.n;
              return (
                <li
                  key={r.n}
                  className={`border px-3 py-2 ${on ? "border-ochre bg-panel" : "border-line"}`}
                >
                  <p className="text-sm font-semibold">
                    <span className="mr-2 font-serif text-ochre">{r.n}</span>
                    {r.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{r.detail}</p>
                </li>
              );
            })}
          </ol>
        </aside>

        <section className="order-1 min-w-0 lg:order-2">
          <Stage film={film} beat={beat} t={local} />
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center border border-ochre text-ochre"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pauza" : "Ijro"}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <div className="min-w-0 flex-1">
              <input
                suppressHydrationWarning
                aria-label="Vaqt"
                className="w-full accent-ochre"
                type="range"
                min={0}
                max={total}
                step={0.05}
                value={clock}
                onChange={(e) => setClock(Number(e.target.value))}
              />
              <div className="mt-1 flex justify-between text-xs text-muted">
                <span>
                  {film.title} · {beat.caption} · {index + 1}/{beats.length}
                </span>
                <span className="font-serif">
                  {mm}:{String(ss).padStart(2, "0")}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-3 flex max-w-full gap-2 overflow-x-auto pb-1">
            {beats.map((b, i) => (
              <button
                key={b.id}
                type="button"
                className={`shrink-0 border px-3 py-2 text-xs ${i === index ? "border-ochre text-ochre" : "border-line text-muted"}`}
                onClick={() => {
                  const start = beats.slice(0, i).reduce((n, x) => n + x.sec, 0);
                  setClock(start + 0.05);
                }}
              >
                {b.caption}
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
