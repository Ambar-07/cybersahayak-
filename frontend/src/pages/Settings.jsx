import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, Key, Save, User, Mail, Smartphone, Globe, BellRing } from 'lucide-react';
import api from '../services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { PageWrapper } from '@/components/ui/page-wrapper';
import { PageHeader } from '@/components/ui/page-header';
import { useLanguage } from '../context/LanguageContext';

const CustomToggle = ({ checked, onCheckedChange }) => (
  <button
    type="button"
    onClick={() => onCheckedChange(!checked)}
    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-muted-foreground/30'}`}
  >
    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
  </button>
);

function parseJwt(token) {
  try { return JSON.parse(atob(token.split('.')[1])); } catch { return null; }
}

export default function Settings() {
  const { language, changeLanguage, t } = useLanguage();
  const [username, setUsername] = useState('User');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword]         = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent]         = useState(false);
  const [showNew, setShowNew]                 = useState(false);
  const [loading, setLoading]                 = useState(false);
  const [errorMsg, setErrorMsg]               = useState('');
  const [successMsg, setSuccessMsg]           = useState('');

  // UI Stubs for Notifications
  const [smsAlerts, setSmsAlerts] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      const payload = parseJwt(token);
      if (payload?.sub) setUsername(payload.sub);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (newPassword.length < 15) { setErrorMsg('New password must be at least 15 characters.'); return; }
    if (newPassword !== confirmPassword) { setErrorMsg('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword });
      setSuccessMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const detail = err.response?.data?.detail;
      setErrorMsg(Array.isArray(detail) ? detail[0]?.msg || 'Validation error' : detail || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageWrapper className="max-w-4xl">
      <PageHeader 
        title={t('settings_title')} 
        description={t('settings_desc')} 
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 mt-6">
        
        {/* Left Column: Profile & Preferences */}
        <div className="lg:col-span-1 space-y-6">
          {/* Profile Card */}
          <Card className="bg-black/40 border-white/5 backdrop-blur-xl shadow-2xl overflow-hidden relative">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
            <div className="h-24 bg-gradient-to-r from-emerald-950/60 via-emerald-900/40 to-black/60 border-b border-white/5 relative">
               <div className="absolute inset-0 bg-[url('/grid-pattern.svg')] opacity-10 mix-blend-overlay"></div>
            </div>
            <CardContent className="relative px-4 sm:px-6 pb-6 pt-0">
              <div className="relative -mt-10 mb-4 inline-flex items-center justify-center w-20 h-20 rounded-full bg-[#0c0d10] border border-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.25)] z-10">
                <User className="h-10 w-10 text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white tracking-wide truncate max-w-full" title={username}>
                  {username}
                </h3>
                <p className="text-sm text-zinc-400 mt-0.5 font-medium">Cyber Defender Tier</p>
                
                <div className="flex items-center gap-2 mt-4 px-3 py-2 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20 text-[10px] font-bold uppercase tracking-widest w-fit shadow-inner">
                  <ShieldCheck className="h-4 w-4" />
                  {t('account_secured')}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Language Preferences */}
          <Card className="bg-black/40 border-white/5 backdrop-blur-xl shadow-2xl relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
            <CardHeader className="pb-4 px-4 sm:px-6 relative z-10">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 shadow-inner">
                  <Globe className="h-5 w-5 text-indigo-400" />
                </div>
                <CardTitle className="text-base text-white">{t('language_label')}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 px-4 sm:px-6 relative z-10">
              <button
                onClick={() => changeLanguage('en')}
                className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${language === 'en' ? 'bg-emerald-500/10 border-emerald-500/30 shadow-[inset_0_0_15px_rgba(16,185,129,0.1)]' : 'bg-black/40 border-white/5 hover:bg-white/5 hover:border-white/10'}`}
              >
                <span className={`font-semibold text-sm tracking-wide ${language === 'en' ? 'text-emerald-400' : 'text-zinc-400'}`}>English</span>
                {language === 'en' && <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />}
              </button>
              <button
                onClick={() => changeLanguage('hi')}
                className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${language === 'hi' ? 'bg-emerald-500/10 border-emerald-500/30 shadow-[inset_0_0_15px_rgba(16,185,129,0.1)]' : 'bg-black/40 border-white/5 hover:bg-white/5 hover:border-white/10'}`}
              >
                <span className={`font-semibold text-sm tracking-wide ${language === 'hi' ? 'text-emerald-400' : 'text-zinc-400'}`}>हिंदी (Hindi)</span>
                {language === 'hi' && <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />}
              </button>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Security & Notifications */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Notifications */}
          <Card className="bg-black/40 border-white/5 backdrop-blur-xl shadow-2xl relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
            <CardHeader className="px-4 sm:px-6 relative z-10">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-orange-500/10 border border-orange-500/20 shadow-inner">
                  <BellRing className="h-5 w-5 text-orange-400" />
                </div>
                <div>
                  <CardTitle className="text-base text-white">{t('notif_prefs')}</CardTitle>
                  <CardDescription className="text-zinc-400 text-xs mt-0.5">{t('notif_prefs_desc')}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 sm:space-y-6 px-4 sm:px-6 relative z-10">
              <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl bg-black/20 border border-white/5">
                <div className="flex items-center gap-3 sm:gap-4">
                  <Smartphone className="h-5 w-5 text-zinc-400 shrink-0" />
                  <div>
                    <p className="font-semibold text-sm text-white tracking-wide">{t('sms_alerts')}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{t('sms_alerts_desc')}</p>
                  </div>
                </div>
                <CustomToggle checked={smsAlerts} onCheckedChange={setSmsAlerts} />
              </div>
              <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl bg-black/20 border border-white/5">
                <div className="flex items-center gap-3 sm:gap-4">
                  <Mail className="h-5 w-5 text-zinc-400 shrink-0" />
                  <div>
                    <p className="font-semibold text-sm text-white tracking-wide">{t('email_summary')}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{t('email_summary_desc')}</p>
                  </div>
                </div>
                <CustomToggle checked={emailAlerts} onCheckedChange={setEmailAlerts} />
              </div>
            </CardContent>
          </Card>

          {/* Change Password */}
          <Card className="bg-black/40 border-white/5 backdrop-blur-xl shadow-2xl relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
            <CardHeader className="px-4 sm:px-6 relative z-10">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 shadow-inner">
                  <Key className="h-5 w-5 text-rose-400" />
                </div>
                <div>
                  <CardTitle className="text-base text-white">{t('change_password')}</CardTitle>
                  <CardDescription className="text-zinc-400 text-xs mt-0.5">
                    {t('password_rule')}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-4 sm:px-6 relative z-10">
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword" className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    {t('current_password')}
                  </Label>
                  <div className="relative">
                    <Input
                      id="currentPassword"
                      type={showCurrent ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      placeholder="••••••••••••••••"
                      className="pr-10 bg-black/40 border-white/10 focus-visible:border-emerald-500/50 focus-visible:ring-0 shadow-inner h-11 text-white placeholder:text-zinc-600 transition-all rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent(!showCurrent)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                    >
                      {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="newPassword" className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    {t('new_password')}
                  </Label>
                  <div className="relative">
                    <Input
                      id="newPassword"
                      type={showNew ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={15}
                      maxLength={64}
                      placeholder="••••••••••••••••"
                      className="pr-10 bg-black/40 border-white/10 focus-visible:border-emerald-500/50 focus-visible:ring-0 shadow-inner h-11 text-white placeholder:text-zinc-600 transition-all rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew(!showNew)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                    >
                      {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword" className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    {t('confirm_password')}
                  </Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={15}
                    maxLength={64}
                    placeholder="••••••••••••••••"
                    className="bg-black/40 border-white/10 focus-visible:border-emerald-500/50 focus-visible:ring-0 shadow-inner h-11 text-white placeholder:text-zinc-600 transition-all rounded-xl"
                  />
                </div>

                {errorMsg && (
                  <Alert variant="destructive" className="py-3 bg-red-500/10 border-red-500/20 text-red-400 backdrop-blur-md rounded-xl shadow-inner">
                    <AlertDescription className="text-xs font-medium">{errorMsg}</AlertDescription>
                  </Alert>
                )}

                {successMsg && (
                  <Alert variant="success" className="py-3 bg-emerald-500/10 border-emerald-500/20 text-emerald-400 backdrop-blur-md rounded-xl shadow-inner">
                    <ShieldCheck className="h-4 w-4" />
                    <AlertDescription className="text-xs font-medium">{successMsg}</AlertDescription>
                  </Alert>
                )}

                <div className="pt-2">
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full sm:w-auto px-8 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg transition-all hover:scale-105 active:scale-95 rounded-xl h-11"
                  >
                    <Save className="h-4 w-4 mr-2" />
                    <span className="font-semibold tracking-wide">{loading ? t('updating') : t('update_password')}</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageWrapper>
  );
}
