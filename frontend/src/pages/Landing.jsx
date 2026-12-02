import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Search, Bot, Gamepad2, Bell, FileText, HardDrive,
  ChevronRight, ArrowUpRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import SanctuaryBackground from '@/components/ui/SanctuaryBackground';
import PillDropdownNav from '@/components/ui/PillDropdownNav';

const FEATURES = [
  {
    title: 'Safety Scanner & UPI Scam Registry',
    desc: 'Verify links, WhatsApp/SMS texts, UPI IDs, and phone numbers against brand-impersonation detection, Google Safe Browsing, VirusTotal, and live community scam reports.',
    path: '/scan',
    Icon: Search,
    span: 'md:col-span-2',
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    hoverBorder: 'hover:border-emerald-500/35',
  },
  {
    title: 'AI Assistant with Natural Voice',
    desc: 'Ask security questions in English or Hindi by typing or speaking, and hear replies in natural Indian voices powered by Sarvam AI.',
    path: '/chat',
    Icon: Bot,
    span: 'md:col-span-1',
    accent: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
    hoverBorder: 'hover:border-sky-500/35',
  },
  {
    title: 'File & APK Forensics',
    desc: 'Inspect suspicious files and Android APK installers for hidden OTP/accessibility permissions, signature spoofing, and cryptographic hashes.',
    path: '/forensics',
    Icon: HardDrive,
    span: 'md:col-span-1',
    accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    hoverBorder: 'hover:border-amber-500/35',
  },
  {
    title: 'AI-Assisted 1930 Police Complaints',
    desc: 'Describe or dictate an incident in English, Hindi, or Hinglish. AI fills out the structured form and generates an authentic, submission-ready A4 complaint PDF for Helpline 1930.',
    path: '/reports',
    Icon: FileText,
    span: 'md:col-span-2',
    accent: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    hoverBorder: 'hover:border-violet-500/35',
  },
  {
    title: 'Spot the Scam Simulator',
    desc: 'Practice spotting red flags in realistic Indian banking, electricity bill, and delivery scams — including a timed Speed Blitz mode in English and Hindi.',
    path: '/game',
    Icon: Gamepad2,
    span: 'md:col-span-2',
    accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    hoverBorder: 'hover:border-cyan-500/35',
    id: 'simulator',
  },
  {
    title: 'Government Cyber Alerts',
    desc: 'Stay ahead of active threats with simplified CERT-In, I4C, RBI, and DoT advisories translated into plain English and Hindi.',
    path: '/advisories',
    Icon: Bell,
    span: 'md:col-span-1',
    accent: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    hoverBorder: 'hover:border-rose-500/35',
  },
];

export default function Landing() {
  const navigate = useNavigate();
  const isLoggedIn = Boolean(typeof window !== 'undefined' && localStorage.getItem('token'));
  const goProtected = (path) => navigate(isLoggedIn ? path : '/login');

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-zinc-100 relative z-0 overflow-x-hidden selection:bg-emerald-500/30 selection:text-emerald-200">

      {/* Reactive Background */}
      <SanctuaryBackground />

      {/* Top Navigation */}
      <PillDropdownNav />

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Hero Section */}
        <section className="min-h-screen flex flex-col items-center justify-center text-center max-w-3xl mx-auto pt-16 pb-28 sm:pb-32 relative">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] max-w-[88vw] h-[280px] bg-[radial-gradient(ellipse_at_center,_rgba(4,5,6,0.35)_0%,_transparent_75%)] blur-3xl -z-10 pointer-events-none" />

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[1.08] drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]"
          >
            Your personal guide to <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
              cyber security.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: 'easeOut' }}
            className="mt-6 text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]"
          >
            Verify suspicious links, UPI IDs, and files before you trust them, or generate a ready-to-file 1930 police complaint.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.22, ease: 'easeOut' }}
            className="flex flex-col sm:flex-row items-center gap-3.5 mt-9 w-full sm:w-auto"
          >
            <Button
              onClick={() => navigate(isLoggedIn ? '/dashboard' : '/login')}
              className="w-full sm:w-auto h-12 px-8 bg-white text-black hover:bg-zinc-200 rounded-full font-semibold text-sm transition-all shadow-[0_0_24px_rgba(255,255,255,0.12)]"
            >
              {isLoggedIn ? 'Open Dashboard' : 'Start Scanning'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (isLoggedIn) {
                  navigate('/game');
                } else {
                  document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className="w-full sm:w-auto h-12 px-8 bg-[#0c0d10]/80 backdrop-blur-md border-white/10 hover:bg-white/10 text-zinc-200 rounded-full font-medium text-sm transition-all group"
            >
              <span>{isLoggedIn ? 'Play Scam Simulator' : 'Explore Tools'}</span>
              <ChevronRight className="w-4 h-4 ml-1 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </Button>
          </motion.div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="py-16 sm:py-24 scroll-mt-20 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]">
              Built for everyday digital safety
            </h2>
            <p className="text-zinc-400 text-base sm:text-lg drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              Six focused tools to detect scams early and respond fast if something goes wrong.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {FEATURES.map((f, idx) => {
              const Icon = f.Icon;
              return (
                <motion.button
                  key={f.title}
                  id={f.id}
                  type="button"
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.05 }}
                  onClick={() => goProtected(f.path)}
                  className={`col-span-1 ${f.span} text-left rounded-2xl border border-white/10 bg-[#0c0d10]/70 backdrop-blur-md p-6 sm:p-7 group ${f.hoverBorder} hover:bg-[#0c0d10]/90 transition-all cursor-pointer flex flex-col justify-between gap-5 scroll-mt-28`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${f.accent}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-zinc-600 group-hover:text-zinc-200 transition-colors" />
                    </div>
                    <h3 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
                      {f.title}
                    </h3>
                    <p className="text-zinc-400 text-sm leading-relaxed">
                      {f.desc}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#040506]/90 backdrop-blur-xl mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="col-span-1 md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <img src="/shield_logo.png" alt="CyberSahayak Logo" className="w-6 h-6 object-contain" />
                <span className="text-lg font-bold text-white tracking-tight">
                  Cyber<span className="text-emerald-400">Sahayak</span>
                </span>
              </div>
              <p className="text-zinc-400 text-sm max-w-sm leading-relaxed">
                Citizen cyber defense toolkit for scam detection, file inspection, and 1930 cybercrime reporting in India.
              </p>
            </div>

            <div>
              <h4 className="text-white text-sm font-semibold mb-3">Official Portals</h4>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li>
                  <a href="https://cybercrime.gov.in" target="_blank" rel="noreferrer" className="hover:text-emerald-400 transition-colors">
                    National Cyber Crime Portal
                  </a>
                </li>
                <li>
                  <a href="https://sancharsaathi.gov.in" target="_blank" rel="noreferrer" className="hover:text-emerald-400 transition-colors">
                    Sanchar Saathi (Chakshu)
                  </a>
                </li>
                <li>
                  <a href="https://www.cert-in.org.in" target="_blank" rel="noreferrer" className="hover:text-emerald-400 transition-colors">
                    CERT-In Advisories
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-white text-sm font-semibold mb-3">Platform</h4>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li><Link to={isLoggedIn ? '/scan' : '/login'} className="hover:text-emerald-400 transition-colors">Safety Scanner</Link></li>
                <li><Link to={isLoggedIn ? '/forensics' : '/login'} className="hover:text-emerald-400 transition-colors">File & APK Checker</Link></li>
                <li><Link to={isLoggedIn ? '/reports' : '/login'} className="hover:text-emerald-400 transition-colors">1930 Complaints</Link></li>
                <li><Link to={isLoggedIn ? '/chat' : '/login'} className="hover:text-emerald-400 transition-colors">AI Assistant</Link></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-white/5 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
            <p>© {new Date().getFullYear()} CyberSahayak. Built for citizen cyber safety.</p>
            <p>Emergency Cyber Fraud Helpline: <a href="tel:1930" className="text-emerald-400 hover:text-emerald-300 font-semibold">1930</a></p>
          </div>
        </div>
      </footer>
    </div>
  );
}