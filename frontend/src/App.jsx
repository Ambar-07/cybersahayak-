import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink, useLocation, Navigate, useNavigate } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { LayoutDashboard, Search, FileText, Settings, LogOut, ChevronRight, ChevronLeft, Shield, HardDrive, Bot, Gamepad2, Bell, User, Menu, X } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import UrlScan from './pages/UrlScan';
import Reports from './pages/Reports';
import Login from './pages/Login';
import Register from './pages/Register';
import Landing from './pages/Landing';
import SettingsPage from './pages/Settings';
import ForgotPassword from './pages/ForgotPassword';
import Forensics from './pages/Forensics';
import ScamGame from './pages/ScamGame';
import Advisories from './pages/Advisories';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import ChatPage from './pages/ChatPage';
import SanctuaryBackground from '@/components/ui/SanctuaryBackground';
import { Separator } from '@/components/ui/separator';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

function PrivateRoute({ children }) {
  const token = localStorage.getItem('token');
  const location = useLocation();
  if (!token) return <Navigate to="/" state={{ from: location }} replace />;
  return children;
}

function parseJwt(token) {
  try { return JSON.parse(atob(token.split('.')[1])); } catch { return null; }
}

// ─── Nav Items ────────────────────────────────────────────────────────────────
const NAV_KEYS = [
  { key: 'dashboard', path: '/dashboard', Icon: LayoutDashboard },
  { key: 'scan_url', path: '/scan', Icon: Search },
  { key: 'suspicious_link', path: '/forensics', Icon: HardDrive },
  { key: 'chat_assistant', path: '/chat', Icon: Bot },
  { key: 'spot_the_scam', path: '/game', Icon: Gamepad2 },
  { key: 'safety_docs', path: '/reports', Icon: FileText },
  { key: 'govt_alerts', path: '/advisories', Icon: Bell },
];

// ─── Sidebar ─────────────────────────────────────────────────────────────────
function Sidebar({ mobileOpen, onClose }) {
  const navigate = useNavigate();
  const { t, language, changeLanguage } = useLanguage();
  const token = localStorage.getItem('token');
  const payload = parseJwt(token);
  const username = payload?.sub || 'User';

  const [isCollapsed, setIsCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebarCollapsed');
    if (saved !== null) return saved === 'true';
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return true;
    return false;
  });

  const toggleSidebar = () => {
    const newState = !isCollapsed;
    setIsCollapsed(newState);
    localStorage.setItem('sidebarCollapsed', newState);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    navigate('/');
  };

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
    <>
      {/* Mobile Drawer (Overlay + Drawer) */}
      <div className={cn("fixed inset-0 z-50 md:hidden transition-all duration-300", mobileOpen ? "visible opacity-100" : "invisible opacity-0 pointer-events-none")}>
        <div 
          onClick={onClose} 
          className="absolute inset-0 bg-black/80 backdrop-blur-md transition-opacity" 
        />
        <div className={cn(
          "absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-[#090a0d] border-r border-white/10 flex flex-col p-4 shadow-2xl transition-transform duration-300 ease-out",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}>
          {/* Mobile Drawer Header */}
          <div className="flex items-center justify-between pb-4 mb-2 border-b border-white/10">
            <div 
              className="flex items-center gap-2.5 cursor-pointer"
              onClick={() => { navigate('/dashboard'); onClose(); }}
            >
              <img src="/shield_logo.png" alt="CyberSahayak" className="w-6 h-6 object-contain" />
              <span className="text-lg font-bold text-white tracking-tight">CyberSahayak</span>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10">
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Mobile Nav Links */}
          <nav className="flex flex-col gap-1.5 flex-1 overflow-y-auto py-2">
            {NAV_KEYS.map(({ key, path, Icon, badge }) => (
              <NavLink 
                key={path} 
                to={path} 
                onClick={onClose}
                className={({ isActive }) => cn(
                  'flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all duration-200 font-medium text-sm',
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white border border-transparent'
                )}
              >
                <div className="relative shrink-0 flex items-center justify-center">
                  <Icon className="h-4 w-4 text-emerald-400" />
                </div>
                <span className="truncate">{t(key)}</span>
              </NavLink>
            ))}
          </nav>

          {/* Mobile Drawer Footer with Language, Settings & Sign Out */}
          <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
            <div className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-xs text-zinc-400">{t('language_label')}</span>
              <div className="flex items-center gap-0.5 bg-black/40 p-0.5 rounded-lg border border-white/5">
                <button
                  onClick={() => changeLanguage('en')}
                  className={cn("px-2.5 py-1 text-xs font-semibold rounded-md transition-all", language === 'en' ? "bg-white/15 text-white shadow-sm" : "text-zinc-500")}
                >
                  EN
                </button>
                <button
                  onClick={() => changeLanguage('hi')}
                  className={cn("px-2.5 py-1 text-xs font-semibold rounded-md transition-all", language === 'hi' ? "bg-white/15 text-white shadow-sm" : "text-zinc-500")}
                >
                  हिंदी
                </button>
              </div>
            </div>

            <NavLink 
              to="/settings" 
              onClick={onClose}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors"
            >
              <Settings className="h-4 w-4" />
              <span>{t('settings')}</span>
            </NavLink>
            
            <button
              onClick={() => { onClose(); handleLogout(); }}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-red-400/90 hover:text-red-300 hover:bg-red-500/10 text-sm font-medium transition-colors text-left"
            >
              <LogOut className="h-4 w-4" />
              <span>{t('sign_out')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Persistent Sidebar */}
      <TooltipProvider delayDuration={100}>
        <aside className={cn(
          "hidden md:flex h-full bg-[#070809] border-r border-white/[0.08] flex-col shrink-0 transition-all duration-300 relative z-30 select-none",
          isCollapsed ? "w-16" : "w-60"
        )}>
          {/* Synchronized Brand Header */}
          <div className={cn(
            "h-16 flex items-center border-b border-white/[0.08] shrink-0",
            isCollapsed ? "justify-center px-2" : "justify-between px-4"
          )}>
            {isCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button 
                    onClick={toggleSidebar}
                    className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-emerald-500/40 text-zinc-300 hover:text-white transition-all group shadow-sm"
                    aria-label="Expand sidebar"
                  >
                    <img src="/shield_logo.png" alt="CyberSahayak" className="w-5 h-5 object-contain group-hover:scale-110 transition-transform" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">Expand Sidebar</TooltipContent>
              </Tooltip>
            ) : (
              <div className="w-full flex items-center justify-between">
                <div 
                  onClick={() => navigate('/dashboard')}
                  className="flex items-center gap-2.5 cursor-pointer group"
                >
                  <img src="/shield_logo.png" alt="CyberSahayak Logo" className="w-6 h-6 object-contain group-hover:scale-105 transition-transform" />
                  <span className="text-base font-bold text-white tracking-tight group-hover:text-emerald-400 transition-colors">
                    CyberSahayak
                  </span>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={toggleSidebar} 
                  className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg shrink-0"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Nav Links */}
          <nav className={cn(
            "flex flex-col gap-1.5 flex-1 py-3 overflow-y-auto custom-scrollbar",
            isCollapsed ? "px-2 items-center" : "px-2.5"
          )}>
            {NAV_KEYS.map(({ key, path, Icon, badge }) => {
              const linkContent = ({ isActive }) => (
                <div className={cn(
                    'transition-all duration-200 relative flex items-center',
                    isCollapsed
                      ? 'w-10 h-10 rounded-xl justify-center'
                      : 'w-full px-3 py-2.5 rounded-xl gap-3',
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.25)] font-semibold'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  )}>
                    <div className="relative shrink-0 flex items-center justify-center w-5 h-5">
                      <Icon className={cn('h-[18px] w-[18px] transition-colors', isActive ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'text-zinc-400 group-hover:text-zinc-200')} />
                    </div>
                    {!isCollapsed && <span className="text-sm truncate tracking-wide flex-1">{t(key)}</span>}
                </div>
              );

              return isCollapsed ? (
                <Tooltip key={path}>
                  <TooltipTrigger asChild>
                    <NavLink to={path} className="block group">{linkContent}</NavLink>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="font-medium bg-[#0c0d10] border-white/10 text-white shadow-xl">{t(key)}</TooltipContent>
                </Tooltip>
              ) : (
                <NavLink key={path} to={path} className="block group">{linkContent}</NavLink>
              );
            })}
          </nav>

          {/* Desktop Sidebar Footer */}
          <div className={cn(
            "border-t border-white/[0.08] flex flex-col gap-2 shrink-0 bg-[#070809]",
            isCollapsed ? "p-2 items-center" : "p-3"
          )}>
            {isCollapsed ? (
              <>
                {/* Expand Toggle */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={toggleSidebar}
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white bg-white/[0.02] hover:bg-white/[0.08] border border-white/[0.06] hover:border-white/20 transition-all group shadow-sm"
                      aria-label="Expand sidebar"
                    >
                      <ChevronRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="bg-[#0c0d10] border-white/10 text-white text-xs">
                    Expand Sidebar
                  </TooltipContent>
                </Tooltip>

                {/* Collapsed Language Switcher */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => changeLanguage(language === 'en' ? 'hi' : 'en')}
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold text-zinc-300 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/20 transition-all shadow-sm"
                      aria-label="Toggle Language"
                    >
                      {language.toUpperCase()}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="bg-[#0c0d10] border-white/10 text-white text-xs">
                    Language: {language === 'en' ? 'English (Click for हिंदी)' : 'हिंदी (Click for English)'}
                  </TooltipContent>
                </Tooltip>

                {/* Collapsed User Profile */}
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <button 
                          className="w-10 h-10 rounded-xl flex items-center justify-center bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 hover:border-emerald-500/50 text-emerald-400 font-bold text-xs transition-all shadow-inner group"
                          aria-label="User Profile"
                        >
                          <User className="h-4 w-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                        </button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="bg-[#0c0d10] border-white/10 text-white text-xs">
                      {username} (Profile & Options)
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent side="right" align="end" className="w-56 bg-[#0c0d10]/95 backdrop-blur-xl border-white/10 shadow-2xl rounded-xl p-1.5 mb-2">
                    <DropdownMenuLabel className="font-normal px-2.5 py-1.5">
                      <div className="flex flex-col space-y-0.5">
                        <p className="text-xs font-semibold text-white">{username}</p>
                        <p className="text-[11px] text-zinc-500 truncate">{username.toLowerCase().replace(/\s+/g, '')}@cybersahayak.com</p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="bg-white/10 -mx-1.5 my-1" />
                    <DropdownMenuItem onClick={() => navigate('/settings')} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:text-white hover:bg-white/10 transition-colors">
                      <Settings className="mr-2 h-3.5 w-3.5" />
                      <span>{t('settings')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-white/10 -mx-1.5 my-1" />
                    <DropdownMenuItem onClick={handleLogout} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors">
                      <LogOut className="mr-2 h-3.5 w-3.5" />
                      <span>{t('sign_out')}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <>
                {/* Expanded Language Switcher */}
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                  <span className="text-xs font-medium text-zinc-400">{t('language_label')}</span>
                  <div className="flex items-center gap-0.5 bg-black/40 p-0.5 rounded-lg border border-white/5">
                    <button
                      onClick={() => changeLanguage('en')}
                      className={cn("px-2.5 py-1 text-xs font-semibold rounded-md transition-all", language === 'en' ? "bg-white/15 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300")}
                    >
                      EN
                    </button>
                    <button
                      onClick={() => changeLanguage('hi')}
                      className={cn("px-2.5 py-1 text-xs font-semibold rounded-md transition-all", language === 'hi' ? "bg-white/15 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300")}
                    >
                      हिंदी
                    </button>
                  </div>
                </div>

                {/* Expanded User Profile */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.06] hover:border-white/10 transition-all text-left group">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 font-bold text-xs shrink-0 group-hover:border-emerald-500/50 transition-colors shadow-inner">
                          <User className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-zinc-200 truncate group-hover:text-white">{username}</p>
                          <p className="text-[10px] text-zinc-500 truncate">Settings & Profile</p>
                        </div>
                      </div>
                      <Settings className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-300 shrink-0 transition-colors" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="end" className="w-56 bg-[#0c0d10]/95 backdrop-blur-xl border-white/10 shadow-2xl rounded-xl p-1.5 mb-2">
                    <DropdownMenuLabel className="font-normal px-2.5 py-1.5">
                      <div className="flex flex-col space-y-0.5">
                        <p className="text-xs font-semibold text-white">{username}</p>
                        <p className="text-[11px] text-zinc-500 truncate">{username.toLowerCase().replace(/\s+/g, '')}@cybersahayak.com</p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="bg-white/10 -mx-1.5 my-1" />
                    <DropdownMenuItem onClick={() => navigate('/settings')} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:text-white hover:bg-white/10 transition-colors">
                      <Settings className="mr-2 h-3.5 w-3.5" />
                      <span>Settings</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-white/10 -mx-1.5 my-1" />
                    <DropdownMenuItem onClick={handleLogout} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors">
                      <LogOut className="mr-2 h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </aside>
      </TooltipProvider>
    </>
  );
}

// ─── Mobile Header ───────────────────────────────────────────────────────────
function MobileHeader({ onOpenMenu }) {
  const navigate = useNavigate();
  const { language, changeLanguage } = useLanguage();

  return (
    <header className="h-14 md:hidden sticky top-0 flex items-center justify-between px-3 sm:px-4 bg-[#070809]/95 backdrop-blur-xl border-b border-white/[0.08] shrink-0 z-40">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={onOpenMenu}
          className="h-9 w-9 rounded-xl bg-white/[0.03] border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2 cursor-pointer min-w-0" onClick={() => navigate('/dashboard')}>
          <img src="/shield_logo.png" alt="CyberSahayak" className="w-5 h-5 object-contain shrink-0" />
          <span className="font-bold text-white tracking-tight text-sm truncate">CyberSahayak</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-0.5 bg-black/50 p-0.5 rounded-lg border border-white/10 shrink-0">
          <button 
            onClick={() => changeLanguage('en')}
            className={cn("px-2 py-0.5 text-[11px] font-semibold rounded transition-all", language === 'en' ? "bg-white/15 text-white" : "text-zinc-500")}
          >
            EN
          </button>
          <button 
            onClick={() => changeLanguage('hi')}
            className={cn("px-2 py-0.5 text-[11px] font-semibold rounded transition-all", language === 'hi' ? "bg-white/15 text-white" : "text-zinc-500")}
          >
            हिंदी
          </button>
        </div>
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => navigate('/settings')}
          className="h-8 w-8 rounded-lg text-zinc-400 hover:text-white shrink-0"
          aria-label="Settings"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function ToastContainer() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    const handler = (e) => {
      const { message, type } = e.detail;
      const id = Date.now();
      setToasts((p) => [...p, { id, message, type }]);
      setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
    };
    window.addEventListener('app-toast', handler);
    return () => window.removeEventListener('app-toast', handler);
  }, []);
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-[9999] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'px-4 py-3 rounded-xl text-sm font-medium backdrop-blur-xl shadow-lg border pointer-events-auto',
            t.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
              : 'bg-destructive/15 border-destructive/25 text-red-400'
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────
function Layout({ children }) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Close mobile navigation drawer whenever route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const isDashboard = location.pathname === '/dashboard';

  return (
    <div className="flex h-screen max-h-screen w-full bg-[#070809] font-sans relative overflow-hidden text-zinc-100 selection:bg-emerald-500/30 selection:text-emerald-200">
      {isDashboard ? (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-emerald-500/5 blur-[120px] rounded-full" />
          <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-cyan-500/5 blur-[120px] rounded-full" />
        </div>
      ) : (
        <SanctuaryBackground variant="workspace" />
      )}

      <Sidebar mobileOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="flex-1 flex flex-col h-full overflow-hidden relative z-10 min-w-0 min-h-0">
        <MobileHeader onOpenMenu={() => setMobileMenuOpen(true)} />
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="flex-1 overflow-y-auto p-3.5 sm:p-5 md:p-6 lg:p-8 relative z-10 min-h-0 custom-scrollbar"
        >
          {children}
          <ToastContainer />
        </motion.main>
      </div>
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────
function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    const handler = () => navigate('/');
    window.addEventListener('app-logout', handler);
    return () => window.removeEventListener('app-logout', handler);
  }, [navigate]);

  return (
    <AnimatePresence mode="wait">
      <Routes location={location}>
        {/* Public */}
        <Route path="/"                element={<Landing />} />
        <Route path="/login"           element={<Login />} />
        <Route path="/register"        element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        {/* Private */}
        <Route path="*" element={
          <PrivateRoute>
            <Layout>
              <Routes>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/scan"      element={<UrlScan />} />
                <Route path="/incidents" element={<Navigate to="/reports" replace />} />
                <Route path="/forensics" element={<Forensics />} />
                <Route path="/chat"      element={<ChatPage />} />
                <Route path="/game"      element={<ScamGame />} />
                <Route path="/advisories" element={<Advisories />} />
                <Route path="/reports"   element={<Reports />} />
                <Route path="/settings"  element={<SettingsPage />} />
              </Routes>
            </Layout>
          </PrivateRoute>
        } />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Router>
        <AppContent />
      </Router>
    </LanguageProvider>
  );
}
