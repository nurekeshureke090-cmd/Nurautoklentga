'use client'

import { useState } from 'react'
import Link from 'next/link'

import {
  ArrowRight,
  Lightbulb,
  Menu,
  Palette,
  Play,
  Sparkles,
  WandSparkles,
  Zap,
} from 'lucide-react'

const steps = [
  {
    number: '01',
    title: 'Nishani tadqiq qiling',
    description: 'Real signallar bilan raqobatchilaringizni tahlil qiling',
    icon: Zap,
    tone: 'violet',
  },
  {
    number: '02',
    title: "G'oyalarni yarating",
    description: 'AI reytingli video konseptsiyalar generatsiya qiladi',
    icon: WandSparkles,
    tone: 'pink',
  },
  {
    number: '03',
    title: 'Kontent yarating',
    description: "Ssenariy va miniatyura g'oyalarini loyihalang",
    icon: Lightbulb,
    tone: 'amber',
  },
]

const features = [
  ['Raqobat tahlili', '01', Zap, 'violet'],
  ["AI g'oya generatsiyasi", '02', WandSparkles, 'pink'],
  ['Ssenariy yozish', '03', Lightbulb, 'cyan'],
  ['Miniatyura loyihalash', '04', Palette, 'amber'],
  ['YouTube integratsiyasi', '05', Play, 'rose'],
  ['Xavfsiz OAuth', '06', Sparkles, 'emerald'],
] as const

function GradientButton({ children, secondary = false }: { children: React.ReactNode; secondary?: boolean }) {
  return (
    <Link
      href="/login"
      className={secondary ? 'home-cta home-cta-secondary' : 'home-cta'}
    >
      {children}
      <ArrowRight size={17} strokeWidth={2.5} />
    </Link>
  )
}

export default function Page() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <main className="home-root">
      <div className="top-line" />
      <header className="navbar">
        <a href="#top" className="home-brand" aria-label="NurAuto bosh sahifa">
          <span className="home-brand-mark"><Play size={16} fill="currentColor" /></span>
          <span>NurAuto</span>
        </a>
        <nav className="home-nav-links" aria-label="Asosiy navigatsiya">
        </nav>
        <div className="home-nav-actions">
          <Link className="home-login-link" href="/login">Kirish</Link>
          <GradientButton>Boshlash</GradientButton>
        </div>
        <button
          className="home-menu-btn"
          aria-label={menuOpen ? 'Menyuni yopish' : 'Menyuni ochish'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        ><Menu size={21} /></button>
        {menuOpen && (
          <nav className="home-mobile-nav" aria-label="Mobil navigatsiya">
            <a href="#how" onClick={() => setMenuOpen(false)}>Qanday ishlaydi</a>
            <a href="#features" onClick={() => setMenuOpen(false)}>Imkoniyatlar</a>
            <a href="#pricing" onClick={() => setMenuOpen(false)}>Narxlar</a>
          </nav>
        )}
      </header>

      <section id="top" className="hero home-width">
        <h1>Keyingi g&apos;oyangizni<br /><span>aniq rejaga</span> aylantiring.</h1>
        <p className="hero-copy">Tadqiqot, ijodiy yo&apos;nalish va ishlab chiqarish<br className="desktop-break" /> esdaliklari bitta jamlangan joyda.</p>


        <div className="trust-row"><span>● O&apos;quv 2.0</span><span>● Parol saqlanmaydi</span><span>● Bepul</span></div>
      </section>

      <section id="how" className="home-width process-section">
        <div className="home-kicker">QANDAY ISHLAYDI</div>
        <h2>Sizning g&apos;oyangizdan <span>tayyor kontentgacha</span></h2>
        <div className="step-grid">
          {steps.map(({ number, title, description, icon: Icon, tone }) => (
            <article className="step-card" key={number}>
              <div className={`icon-box ${tone}`}><Icon size={21} /></div>
              <strong className="step-number">{number}</strong>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="features" className="home-width features-section">
        <div className="home-kicker">QANDAY ISHLAYDI</div>
        <h2>Nima uchun NurAuto?</h2>
        <p className="section-copy">Har bir qadam avtomatlashtirilgan — siz faqat g&apos;oyangizga e&apos;tibor qaratasiz.</p>
        <div className="feature-grid">
          {features.map(([title, number, Icon, tone]) => (
            <div className="feature-card" key={title}>
              <div className={`small-icon ${tone}`}><Icon size={17} /></div>
              <strong>{title}</strong><span>{number}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="home-width cta-section">
        <div className="pro-pill"><Sparkles size={12} /> NurAuto Pro</div>
        <h2>Keyingi videongizni <span>hoziroq boshlang</span></h2>
        <p>Barcha vositalar bitta joyda — bepul, parolsiz, tayyor.</p>
        <GradientButton>Boshlash</GradientButton>
      </section>
      <footer><span>© 2026 NurAuto</span><span>Ijodkorlar uchun yaratilgan</span></footer>
    </main>
  )
}
