import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus, User, Lock, ArrowLeft } from 'lucide-react';
import api from '../services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import SanctuaryBackground from '@/components/ui/SanctuaryBackground';

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: '', color: '' };
  let score = 0;
  if (password.length >= 15) score += 30;
  if (/[A-Z]/.test(password)) score += 20;
  if (/[0-9]/.test(password)) score += 20;
  if (/[^A-Za-z0-9]/.test(password)) score += 30;
  const label = score < 40 ? 'Weak' : score < 70 ? 'Fair' : score < 90 ? 'Strong' : 'Excellent';
  const color = score < 40 ? 'bg-red-500' : score < 70 ? 'bg-amber-500' : score < 90 ? 'bg-emerald-500' : 'bg-cyan-400';
  return { score, label, color };
}

export default function Register() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (password.length < 15) { 
      setErrorMsg('Passwords need to be strong. Please use at least 15 characters.'); 
      return; 
    }
    if (password !== confirm) { 
      setErrorMsg('Passwords do not match.'); 
      return; 
    }
    setLoading(true);
    try {
      await api.register(username, password);
      navigate('/login');
    } catch (err) {
      const msg = err.response?.data?.detail || 'Registration failed. Please try again.';
      setErrorMsg(Array.isArray(msg) ? msg[0]?.msg || JSON.stringify(msg) : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden bg-[#070809] selection:bg-emerald-500/30 selection:text-emerald-200">
      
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
          to="/"
          className="flex items-center gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white text-xs font-semibold backdrop-blur-xl transition-all shadow-sm group hover:-translate-y-0.5"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* CENTRAL AUTHENTICATION CARD */}
      <div className="w-full max-w-md mx-auto relative z-10 pt-20 pb-8 sm:py-8">
        
        {/* Subtle cyber atmospheric glows */}
        <div className="absolute -top-20 -left-20 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#070809] via-[#070809]/80 to-transparent blur-3xl -z-10 rounded-full scale-[1.8] pointer-events-none" />

        <Card className="bg-[#08090d]/85 backdrop-blur-2xl border border-white/[0.12] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.85)] rounded-[2rem] overflow-hidden relative">
          
          {/* Top & bottom specular cyber accent lines */}
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent" />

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
                Create <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">Account.</span>
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 mt-2">Sign up to access threat analysis and reporting tools.</p>
            </div>
          </CardHeader>

          <CardContent className="pt-2 space-y-5 sm:space-y-6 px-5 sm:px-8 pb-8 sm:pb-10">
            {errorMsg && (
              <Alert variant="destructive" className="py-3 bg-red-500/10 border-red-500/25 text-red-400 rounded-xl">
                <AlertDescription className="text-xs font-medium">{errorMsg}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
              
              <div className="space-y-2">
                <Label htmlFor="username" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Email Address
                </Label>
                <div className="relative group">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-500 group-focus-within:text-emerald-400 transition-colors pointer-events-none" />
                  <Input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    placeholder="you@example.com"
                    className="pl-11 h-12 rounded-xl bg-black/50 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-1 focus-visible:ring-emerald-500/50 focus-visible:border-emerald-500/60 transition-all shadow-inner"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="password" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Password
                  </Label>
                  <span className="text-[11px] text-zinc-500">15+ characters</span>
                </div>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-500 group-focus-within:text-emerald-400 transition-colors pointer-events-none" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={15}
                    maxLength={64}
                    placeholder="Enter strong password"
                    className="pl-11 pr-12 h-12 rounded-xl bg-black/50 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-1 focus-visible:ring-emerald-500/50 focus-visible:border-emerald-500/60 transition-all shadow-inner"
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

                {/* Password strength meter */}
                {password && (
                  <div className="space-y-1.5 pt-1">
                    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/5 border border-white/10">
                      <div
                        className={`h-full transition-all duration-300 ${strength.color}`}
                        style={{ width: `${strength.score}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-zinc-500 font-medium">Security Level</span>
                      <span className="font-bold uppercase tracking-wider text-zinc-300">{strength.label}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Confirm Password
                </Label>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-500 group-focus-within:text-emerald-400 transition-colors pointer-events-none" />
                  <Input
                    id="confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength={15}
                    maxLength={64}
                    placeholder="Confirm your password"
                    className="pl-11 h-12 rounded-xl bg-black/50 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-1 focus-visible:ring-emerald-500/50 focus-visible:border-emerald-500/60 transition-all shadow-inner"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-12 mt-4 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-sm shadow-[0_0_24px_rgba(255,255,255,0.12)] border-none transition-all hover:shadow-[0_0_32px_rgba(255,255,255,0.25)] hover:-translate-y-0.5 active:translate-y-0 gap-2"
              >
                <UserPlus className="h-4 w-4" />
                {loading ? 'Creating Account...' : 'Create Account'}
              </Button>
            </form>

            <p className="text-center text-sm text-zinc-500 pt-2">
              Already have an account?{' '}
              <Link to="/login" className="text-white hover:text-emerald-400 font-semibold transition-colors">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

    </div>
  );
}