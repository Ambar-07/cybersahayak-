import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Menu, X, ArrowUpRight, Gamepad2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

const NAV_LINKS = [
  {
    id: 'features',
    label: 'Features',
    href: '#features',
    isAnchor: true
  },
  {
    id: 'simulator',
    label: 'Simulator',
    href: '/game',
    isRoute: true
  },
  {
    id: 'helpline',
    label: '1930 Helpline',
    href: 'tel:1930',
    isExternal: true,
    isAlert: true
  }
];

export default function PillDropdownNav() {
  const [hoveredTab, setHoveredTab] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const isLoggedIn = Boolean(typeof window !== 'undefined' && localStorage.getItem('token'));

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ease-out ${
        isScrolled
          ? 'bg-[#060709]/92 backdrop-blur-2xl border-b border-white/[0.08] shadow-[0_10px_32px_rgba(0,0,0,0.85)] py-3 sm:py-3.5'
          : 'bg-transparent border-b border-transparent py-4 sm:py-5'
      }`}
    >
      <div className="relative z-50 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        
        {/* ─── 1. LEFT: BRAND LOGO ─────────────────────────────────────────── */}
        <div className="flex-1 flex justify-start min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2.5 sm:gap-3 group hover:opacity-90 transition-opacity min-w-0"
            aria-label="CyberSahayak Home"
          >
            <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 shadow-sm flex items-center justify-center shrink-0">
              <img
                src="/shield_logo.png"
                alt="CyberSahayak Logo"
                className="w-5 h-5 object-contain drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]"
              />
            </div>
            <span className="text-[15px] sm:text-[16px] font-bold tracking-tight text-white flex items-center truncate">
              Cyber<span className="text-emerald-400">Sahayak</span>
            </span>
          </Link>
        </div>

        {/* ─── 2. CENTER: PILL AT TOP -> INTEGRATED INTO BAR ON SCROLL ────── */}
        <nav
          className={`hidden md:flex items-center gap-1 transition-all duration-300 ease-out ${
            isScrolled
              ? 'bg-transparent border-transparent shadow-none p-0'
              : 'p-1 rounded-full bg-[#08090c]/90 backdrop-blur-2xl border border-white/[0.12] shadow-[0_4px_24px_rgba(0,0,0,0.5)]'
          }`}
          onMouseLeave={() => setHoveredTab(null)}
          aria-label="Navigation Links"
        >
          {NAV_LINKS.map((link) => {
            const isHovered = hoveredTab === link.id;

            const content = (
              <>
                {/* Smooth sliding pill hover indicator */}
                {isHovered && (
                  <motion.div
                    layoutId="nav-pill-highlight"
                    className="absolute inset-0 bg-white/[0.08] rounded-full border border-white/[0.06]"
                    transition={{ type: 'spring', bounce: 0.15, duration: 0.3 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {link.id === 'simulator' && (
                    <Gamepad2 className="w-3.5 h-3.5 text-cyan-400 opacity-90" />
                  )}
                  {link.label}
                  {link.isExternal && <ArrowUpRight className="w-3 h-3 opacity-60" />}
                </span>
              </>
            );

            const linkClasses = `relative px-4 py-2 rounded-full text-[13.5px] font-medium tracking-wide transition-colors flex items-center ${
              link.isAlert
                ? 'text-emerald-400 hover:text-emerald-300'
                : link.id === 'simulator'
                ? isHovered ? 'text-white' : 'text-zinc-200 hover:text-white'
                : isHovered
                ? 'text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`;

            if (link.isRoute) {
              if (!isLoggedIn && link.id === 'simulator') {
                return (
                  <a
                    key={link.id}
                    href="#simulator"
                    onMouseEnter={() => setHoveredTab(link.id)}
                    className={linkClasses}
                  >
                    {content}
                  </a>
                );
              }
              return (
                <Link
                  key={link.id}
                  to={link.href}
                  onMouseEnter={() => setHoveredTab(link.id)}
                  className={linkClasses}
                >
                  {content}
                </Link>
              );
            }

            const isTel = link.href.startsWith('tel:');
            return (
              <a
                key={link.id}
                href={link.href}
                target={link.isExternal && !isTel ? '_blank' : undefined}
                rel={link.isExternal && !isTel ? 'noreferrer' : undefined}
                onMouseEnter={() => setHoveredTab(link.id)}
                className={linkClasses}
              >
                {content}
              </a>
            );
          })}
        </nav>

        {/* ─── 3. RIGHT: AUTHENTICATION & CTA ──────────────────────────────── */}
        <div className="flex-1 flex justify-end items-center gap-2 sm:gap-3.5 shrink-0">
          {isLoggedIn ? (
            <Button
              asChild
              size="sm"
              className="hidden sm:inline-flex rounded-full bg-white hover:bg-zinc-200 text-black font-semibold text-[13px] px-5 h-9 shadow-[0_0_20px_rgba(255,255,255,0.12)] border-none transition-all"
            >
              <Link to="/dashboard">Dashboard</Link>
            </Button>
          ) : (
            <>
              <Link
                to="/login"
                className="hidden sm:inline-flex text-[13.5px] font-medium text-zinc-300 hover:text-white transition-colors px-2.5 py-1.5 whitespace-nowrap"
              >
                Sign In
              </Link>
              <Button
                asChild
                size="sm"
                className="hidden sm:inline-flex rounded-full bg-white hover:bg-zinc-200 text-black font-semibold text-[13px] px-5 h-9 shadow-[0_0_20px_rgba(255,255,255,0.12)] border-none transition-all hover:shadow-[0_0_28px_rgba(255,255,255,0.25)] hover:-translate-y-0.5 active:translate-y-0"
              >
                <Link to="/register">Get Started</Link>
              </Button>
            </>
          )}

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-full bg-white/[0.05] border border-white/[0.08] text-zinc-300 hover:text-white shrink-0 transition-colors focus:outline-none"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>

      {/* ─── MOBILE DRAWER OVERLAY ───────────────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)} 
              className="fixed inset-0 bg-black/80 backdrop-blur-md z-40 md:hidden" 
            />
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute top-full inset-x-0 md:hidden px-4 pt-3 pb-5 space-y-3 z-50 bg-[#060709]/96 backdrop-blur-2xl border-b border-white/[0.08] shadow-2xl"
            >
              <div className="space-y-1">
                {NAV_LINKS.map((link) => {
                  if (link.isRoute) {
                    if (!isLoggedIn && link.id === 'simulator') {
                      return (
                        <a
                          key={link.id}
                          href="#simulator"
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Gamepad2 className="w-3.5 h-3.5 text-cyan-400" />
                            {link.label}
                          </span>
                        </a>
                      );
                    }
                    return (
                      <Link
                        key={link.id}
                        to={link.href}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          {link.id === 'simulator' && <Gamepad2 className="w-3.5 h-3.5 text-cyan-400" />}
                          {link.label}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-md border border-cyan-500/20">
                          Play
                        </span>
                      </Link>
                    );
                  }

                  const isTel = link.href.startsWith('tel:');
                  return (
                    <a
                      key={link.id}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      target={link.isExternal && !isTel ? '_blank' : undefined}
                      rel={link.isExternal && !isTel ? 'noreferrer' : undefined}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                        link.isAlert
                          ? 'text-emerald-400 hover:text-emerald-300'
                          : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {link.label}
                      </span>
                      {link.isExternal && <ArrowUpRight className="w-3 h-3 opacity-60" />}
                    </a>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
                {isLoggedIn ? (
                  <Button asChild size="sm" className="w-full rounded-full bg-white text-black hover:bg-zinc-200 font-semibold text-xs h-9">
                    <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                      Open Dashboard
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className="text-xs text-zinc-400 hover:text-white font-medium px-2 py-1"
                    >
                      Sign In
                    </Link>
                    <Button asChild size="sm" className="rounded-full bg-white text-black hover:bg-zinc-200 font-semibold text-xs h-8 px-4 shadow-sm">
                      <Link to="/register" onClick={() => setMobileOpen(false)}>
                        Create Account
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </header>
  );
}