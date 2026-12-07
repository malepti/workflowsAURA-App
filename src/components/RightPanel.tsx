import React from 'react';
import {
  KeyRound,
  Plus,
  Zap,
  User,
  Shield,
  Laptop,
  ChevronRight,
  Sparkles,
  Server
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext';
import { springTransition, StatusPulse } from './ui/MotionPrimitives';

export const RightPanel: React.FC = () => {
  const {
    user,
    apiKeys,
    setCurrentView,
    rightPanelOpen,
    setRightPanelOpen,
    sessions
  } = useApp();

  const activeKeys = apiKeys.filter((k) => k.isActive);
  const creditPercent = Math.min(100, Math.max(8, (user.totalCredits / Math.max(1, user.monthlyCreditQuota)) * 100));

  return (
    <AnimatePresence>
      {rightPanelOpen && (
        <>
          <div
            onClick={() => setRightPanelOpen(false)}
            className="fixed inset-0 top-15 z-30 bg-slate-900/40 backdrop-blur-[1px] xl:hidden"
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={springTransition}
            className="fixed top-15 bottom-0 right-0 z-40 w-[min(90vw,20rem)] shadow-2xl xl:static xl:z-auto xl:w-80 xl:shadow-none shrink-0 overflow-hidden border-l border-[#E2E8F0] bg-white/95 h-[calc(100dvh-3.75rem)] dark:border-slate-800/80 dark:bg-slate-950/95"
          >
            <div className="w-full h-full overflow-y-auto p-4 space-y-4">
            {/* 1. My API Keys Card */}
            <div className="studio-surface p-3.5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-xs font-bold text-[#0F172A] dark:text-white">My API Keys</h3>
                </div>
                <button
                  onClick={() => setCurrentView('api-keys')}
                  className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-blue-600 border border-[#E2E8F0] hover:bg-blue-50 transition-colors dark:bg-slate-900 dark:border-slate-700 dark:text-blue-300 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" />
                  Add Key
                </button>
              </div>

              <div className="space-y-2 mb-3">
                {activeKeys.slice(0, 3).map((key) => (
                  <div
                    key={key.id}
                    className="flex items-center justify-between rounded-xl bg-white p-2.5 border border-[#E2E8F0]/80 text-xs dark:bg-slate-900 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <StatusPulse status="online" size="sm" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 text-[11px] truncate dark:text-slate-200">
                          {key.providerName}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono truncate dark:text-slate-500">
                          {key.keyMasked}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                      Active
                    </span>
                  </div>
                ))}

                {activeKeys.length === 0 && (
                  <p className="text-[11px] text-slate-400 text-center py-2 dark:text-slate-500">
                    No API keys configured yet.
                  </p>
                )}
              </div>

              <button
                onClick={() => setCurrentView('api-keys')}
                className="w-full text-center text-[11px] font-semibold text-blue-600 hover:text-blue-800 py-1 transition-colors flex items-center justify-center gap-1 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Manage All Keys <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            {/* 2. Subscription & Credits Card */}
            <div className="studio-surface p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-500 fill-amber-500" />
                  <h3 className="text-xs font-bold text-[#0F172A] dark:text-white">Credits & Plan</h3>
                </div>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 uppercase border border-blue-200/60 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                  {user.plan}
                </span>
              </div>

              <div className="mb-3 space-y-2 bg-white p-3 rounded-xl border border-[#E2E8F0]/80 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-500 dark:text-slate-400">Monthly Quota</span>
                  <span className="font-bold text-[#0F172A] tabular-nums dark:text-white">
                    {user.totalCredits.toLocaleString()} / {user.monthlyCreditQuota.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden dark:bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${creditPercent}%` }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-amber-500"
                  />
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">
                  Renews on <span className="text-slate-600 font-medium dark:text-slate-300">{user.planRenewalDate}</span>
                </p>
              </div>

              <button
                onClick={() => setCurrentView('subscription')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#F43F5E] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 hover:from-[#1D4ED8] hover:to-[#E11D48] active:scale-[0.98] transition-all w-full mb-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Upgrade Plan
              </button>

              <button
                onClick={() => setCurrentView('wallet')}
                className="w-full text-center text-[11px] font-semibold text-slate-600 hover:text-blue-600 py-1 transition-colors flex items-center justify-center gap-1 dark:text-slate-400 dark:hover:text-blue-400"
              >
                View Billing & Ledger <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            {/* 3. Account & Sessions Card */}
            <div className="studio-surface p-3.5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-xs font-bold text-[#0F172A] dark:text-white">Account & Security</h3>
                </div>
                <button
                  onClick={() => setCurrentView('account')}
                  className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold dark:text-blue-400"
                >
                  Manage
                </button>
              </div>

              <div className="flex items-center gap-2.5 bg-white p-2.5 rounded-xl border border-[#E2E8F0]/80 mb-2.5 dark:bg-slate-900 dark:border-slate-800">
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="h-8 w-8 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate dark:text-slate-200">{user.name}</p>
                  <p className="text-[10px] text-slate-500 truncate dark:text-slate-400">{user.email}</p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center justify-between px-1">
                  <span className="flex items-center gap-1.5 text-[11px]">
                    <Laptop className="h-3.5 w-3.5 text-slate-400" /> Active Sessions
                  </span>
                  <span className="font-semibold text-emerald-600 text-[11px] dark:text-emerald-400">
                    {sessions.length} devices
                  </span>
                </div>
                <div className="flex items-center justify-between px-1">
                  <span className="flex items-center gap-1.5 text-[11px]">
                    <Shield className="h-3.5 w-3.5 text-slate-400" /> 2FA Protection
                  </span>
                  <span className="font-semibold text-emerald-600 text-[11px] dark:text-emerald-400">Enabled</span>
                </div>
              </div>
            </div>

            {/* 4. Local Inference Status Card */}
            <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/70 to-rose-50/40 p-3.5 dark:border-blue-500/20 dark:from-blue-500/10 dark:to-rose-500/10">
              <div className="flex items-center gap-2 mb-1.5">
                <Server className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h4 className="text-xs font-bold text-blue-950 dark:text-blue-200">Local Ollama Cluster</h4>
              </div>
              <p className="text-[11px] text-slate-600 mb-2 dark:text-slate-300">
                Private cluster connected:{' '}
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                  Aura Ai ready
                </span>
              </p>
              <div className="flex items-center justify-between text-[10px] text-slate-500 border-t border-blue-100/80 pt-2 dark:border-blue-500/20 dark:text-slate-400">
                <span>Latency: ~140ms</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1.5 dark:text-emerald-400">
                  <StatusPulse status="online" size="sm" /> Online
                </span>
              </div>
            </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
