import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, MailCheck, User, Lock, KeyRound } from 'lucide-react';
import api from '../services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import SanctuaryBackground from '@/components/ui/SanctuaryBackground';

export default function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [username, setUsername] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.forgotPassword(username);
      window.dispatchEvent(new CustomEvent('app-toast', { detail: { message: res.data.message, type: 'success' } }));
      setStep(2);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to request reset. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 15) { 
      setErrorMsg('Password must be at least 15 characters.'); 
      return; 
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.resetPassword(username, otp, newPassword);
      window.dispatchEvent(new CustomEvent('app-toast', { detail: { message: res.data.message, type: 'success' } }));
      navigate('/login');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to reset password. Check your code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden bg-[#070809] selection:bg-amber-500/30 selection:text-amber-200">
      
      {/* REACTIVE BACKGROUND */}
      <SanctuaryBackground variant="auth" />

      {/* TOP BRAND BAR */}
      <div className="absolute top-0 inset-x-0 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex items-center justify-between z-20">
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 backdrop-blur-md flex items-center justify-center p-1.5 transition-transform group-hover:scale-105">
            <img
              src="/shield_logo.png"
              alt="CyberSahayak"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="text-[15px] sm:text-[16px] font-bold tracking-tight text-white flex items-center">
            Cyber<span className="text-emerald-400">Sahayak</span>
          </span>
        </Link>

        <Link
          to="/login"
          className="flex items-center gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white text-xs font-semibold backdrop-blur-xl transition-all shadow-sm group hover:-translate-y-0.5"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Login</span>
        </Link>
      </div>

      {/* CENTRAL AUTHENTICATION CARD */}
      <div className="w-full max-w-md mx-auto relative z-10 pt-20 pb-8 sm:py-8">
        
        {/* Atmospheric amber/emerald backglow */}
        <div className="absolute -top-20 -left-20 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#070809] via-[#070809]/80 to-transparent blur-3xl -z-10 rounded-full scale-[1.8] pointer-events-none" />

        <Card className="bg-[#08090d]/85 backdrop-blur-2xl border border-white/[0.12] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.85)] rounded-[2rem] overflow-hidden relative">
          
          {/* Top specular accent line */}
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-400/20 to-transparent" />

          <CardHeader className="pb-4 pt-8 sm:pt-10 text-center px-4 sm:px-6">
            <div className="flex justify-center mb-5 sm:mb-6">
              <div className="p-3 sm:p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md shadow-lg flex items-center justify-center">
                <img
                  src="/shield_logo.png"
                  alt="CyberSahayak Logo"
                  className="w-9 h-9 sm:w-10 sm:h-10 object-contain drop-shadow-[0_0_20px_rgba(16,185,129,0.5)]"
                />
              </div>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Reset <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-emerald-400">Password.</span>
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 mt-2">
                {step === 1 ? 'Enter your registered email to receive a recovery code.' : 'Enter the verification code sent to your email.'}
              </p>
            </div>
          </CardHeader>

          <CardContent className="pt-2 space-y-5 sm:space-y-6 px-5 sm:px-8 pb-8 sm:pb-10">
            {errorMsg && (
              <Alert variant="destructive" className="py-3 bg-red-500/10 border-red-500/25 text-red-400 rounded-xl">
                <AlertDescription className="text-xs font-medium">{errorMsg}</AlertDescription>
              </Alert>
            )}

            {step === 1 ? (
              <form onSubmit={handleRequestOtp} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Email Address
                  </Label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                    <Input
                      id="username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      placeholder="you@example.com"
                      className="pl-11 h-12 rounded-xl bg-black/50 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-1 focus-visible:ring-amber-500/50 focus-visible:border-amber-500/60 transition-all shadow-inner"
                    />
                  </div>
                </div>
                <Button 
                  type="submit" 
                  disabled={loading} 
                  className="w-full h-12 mt-4 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-sm shadow-[0_0_24px_rgba(255,255,255,0.12)] border-none transition-all hover:shadow-[0_0_32px_rgba(255,255,255,0.25)] hover:-translate-y-0.5 active:translate-y-0 gap-2"
                >
                  <MailCheck className="h-4 w-4" />
                  {loading ? 'Sending Code...' : 'Send Recovery Code'}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4 sm:space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="otp" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    6-Digit Verification Code
                  </Label>
                  <Input
                    id="otp"
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                    maxLength={6}
                    placeholder="123456"
                    className="h-12 rounded-xl bg-black/50 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-1 focus-visible:ring-amber-500/50 focus-visible:border-amber-500/60 transition-all shadow-inner text-center text-xl tracking-[0.3em] font-mono"
                  />
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="newPassword" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      New Password
                    </Label>
                    <span className="text-[11px] text-zinc-500">15+ characters</span>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                    <Input
                      id="newPassword"
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={15}
                      maxLength={64}
                      placeholder="Enter new strong password"
                      className="pl-11 pr-12 h-12 rounded-xl bg-black/50 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-1 focus-visible:ring-amber-500/50 focus-visible:border-amber-500/60 transition-all shadow-inner"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button 
                  type="submit" 
                  disabled={loading} 
                  className="w-full h-12 mt-4 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-sm shadow-[0_0_24px_rgba(255,255,255,0.12)] border-none transition-all hover:shadow-[0_0_32px_rgba(255,255,255,0.25)] hover:-translate-y-0.5 active:translate-y-0 gap-2"
                >
                  <KeyRound className="h-4 w-4" />
                  {loading ? 'Updating Password...' : 'Update Password & Sign In'}
                </Button>
              </form>
            )}

            <p className="text-center text-sm text-zinc-500 pt-2">
              Remember your password?{' '}
              <Link to="/login" className="text-white hover:text-amber-400 font-semibold transition-colors">
                Sign in here
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

    </div>
  );
}