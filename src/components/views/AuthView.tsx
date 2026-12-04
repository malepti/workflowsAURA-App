import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { Mail, Lock, User, ArrowRight, Loader2, Sparkles, Sun, Moon } from 'lucide-react';
import { getApiBase } from '../../lib/apiConfig';
import { springTransition } from '../ui/MotionPrimitives';

export const AuthView: React.FC = () => {
  const { login, addToast, theme, toggleTheme } = useApp();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const apiBase = getApiBase();
      const endpoint = `${apiBase}${isLogin ? '/api/v1/auth/login' : '/api/v1/auth/signup'}`;
      const body = isLogin
        ? { email: formData.email, password: formData.password }
        : { email: formData.email, password: formData.password, full_name: formData.full_name || 'New User' };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      let data;
      try {
        data = await response.json();
      } catch (e) {
        data = { detail: 'Server is unreachable or returned invalid response.' };
      }

      if (!response.ok) {
        throw new Error(data.detail || 'Authentication failed');
      }

      if (isLogin) {
        login(data.access_token, { email: formData.email, name: formData.email.split('@')[0] });
        addToast('Welcome back!', 'success');
      } else {
        addToast('Account created successfully! Please log in.', 'success');
        setIsLogin(true);
      }
    } catch (err: any) {
      addToast(err.message || 'Network error', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-[#F8FAFF] relative overflow-hidden dark:bg-[#0B1120] transition-colors duration-200">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute top-[-12%] left-[-8%] w-[38%] h-[38%] bg-indigo-500/12 rounded-full blur-[120px] dark:bg-indigo-500/20" />
      <div className="pointer-events-none absolute bottom-[-12%] right-[-8%] w-[38%] h-[38%] bg-violet-500/12 rounded-full blur-[120px] dark:bg-violet-500/20" />

      {/* Theme Toggle in corner */}
      <button
        onClick={toggleTheme}
        className="absolute top-5 right-5 z-20 flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white/90 text-slate-600 shadow-xs hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-amber-400"
        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={springTransition}
        className="w-full max-w-md p-8 bg-white/90 backdrop-blur-xl rounded-3xl shadow-[0_12px_40px_rgba(15,23,42,0.06)] border border-[#E2E8F0] relative z-10 mx-4 dark:bg-slate-900/90 dark:border-slate-800 dark:shadow-[0_16px_48px_rgba(0,0,0,0.45)]"
      >
        <div className="flex flex-col items-center mb-7">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 flex items-center justify-center shadow-md shadow-indigo-500/25 mb-4">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172554] dark:text-white">
            {isLogin ? 'Welcome to AuraAI' : 'Create your account'}
          </h1>
          <p className="text-slate-500 mt-1.5 text-xs text-center max-w-xs dark:text-slate-400">
            {isLogin
              ? 'Sign in to access your multi-model AI workspace, code tools, and credit ledger.'
              : 'Join today and receive 250 free credits to explore cloud & local AI models.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <AnimatePresence initial={false}>
            {!isLogin && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="space-y-1.5 pb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      required={!isLogin}
                      placeholder="Venkatesh"
                      className="studio-input w-full pl-10 pr-4 py-2.5 text-sm"
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="email"
                required
                placeholder="you@example.com"
                className="studio-input w-full pl-10 pr-4 py-2.5 text-sm"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="password"
                required
                placeholder="••••••••"
                className="studio-input w-full pl-10 pr-4 py-2.5 text-sm"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="studio-btn-primary w-full py-3 text-sm mt-2"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{isLogin ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {isLogin ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={() => setIsLogin(!isLogin)}
            className="text-indigo-600 font-semibold hover:text-indigo-700 underline underline-offset-2 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            {isLogin ? 'Sign up' : 'Log in'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
