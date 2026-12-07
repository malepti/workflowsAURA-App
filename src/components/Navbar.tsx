import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  ShieldCheck,
  Coins,
  ChevronDown,
  User,
  CreditCard,
  LogOut,
  Sliders,
  BookOpen,
  Sun,
  Moon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext';
import { AnimatedDropdown } from './ui/MotionPrimitives';
import { AuraLogo } from './ui/AuraLogo';

export const Navbar: React.FC = () => {
  const {
    user,
    currentView,
    setCurrentView,
    theme,
    toggleTheme,
    logout
  } = useApp();

  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-15 w-full items-center justify-between border-b border-[#E2E8F0] bg-white/85 px-2.5 sm:px-4 backdrop-blur-xl transition-colors duration-200 dark:border-slate-800/80 dark:bg-slate-950/85">
      {/* Left section: Brand Logo */}
      <div className="flex items-center gap-3">
        <div
          onClick={() => setCurrentView('home')}
          className="flex items-center gap-2 cursor-pointer group"
        >
          <AuraLogo
            size={38}
            className="transition-transform duration-200 group-hover:scale-105"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight bg-gradient-to-r from-blue-700 via-blue-600 to-rose-500 bg-clip-text text-transparent dark:from-white dark:via-blue-300 dark:to-rose-400">
                AuraAI
              </span>
              <span className="rounded-md bg-[#DBEAFE] px-1.5 py-0.5 text-[9px] font-semibold text-[#2563EB] uppercase tracking-wider border border-[#BFDBFE] dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30">
                PRO
              </span>
            </div>
            <p className="hidden text-[10px] text-slate-400 font-medium sm:block -mt-0.5 dark:text-slate-500">
              Multi-Model AI Workspace
            </p>
          </div>
        </div>
      </div>

      {/* Right section: Credits, Theme Toggle, Role, Notifications, Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Credits pill */}
        <button
          onClick={() => setCurrentView('wallet')}
          className="flex items-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#DBEAFE] px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] transition-all hover:bg-[#BFDBFE]/70 active:scale-[0.98] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
          title="Click to manage credits"
        >
          <Coins className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
          <span className="tabular-nums">{user.totalCredits.toLocaleString()}</span>
          <span className="hidden sm:inline text-[#2563EB]/85 text-[11px] font-medium dark:text-blue-300/80">
            Credits
          </span>
        </button>

        {/* User Guide PDF */}
        <button
          onClick={() => setCurrentView('user-guide')}
          className={`hidden sm:flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.98] ${
            currentView === 'user-guide'
              ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300'
              : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
          title="Open Comprehensive User Guide (Generate PDF)"
        >
          <BookOpen className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span className="hidden xl:inline">Guide</span>
        </button>

        {/* Dark / Light Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="relative flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] transition-colors active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-400 dark:hover:bg-slate-800"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle color theme"
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === 'dark' ? (
              <motion.span
                key="sun"
                initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.16 }}
              >
                <Sun className="h-4 w-4" />
              </motion.span>
            ) : (
              <motion.span
                key="moon"
                initial={{ rotate: 90, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: -90, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.16 }}
              >
                <Moon className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setProfileDropdownOpen(false);
            }}
            className="relative flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-blue-600 ring-2 ring-white dark:ring-slate-900" />
          </button>

          <AnimatedDropdown
            isOpen={notificationsOpen}
            className="absolute right-0 mt-2 w-[min(92vw,18rem)] rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xl z-50 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">Notifications</span>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] text-blue-600 font-semibold dark:bg-blue-500/15 dark:text-blue-300">
                2 updates
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="rounded-xl bg-blue-50/70 p-2.5 dark:bg-blue-500/10">
                <p className="font-semibold text-blue-950 dark:text-blue-200">Aura Ai Model Ready</p>
                <p className="text-slate-500 text-[11px] mt-0.5 dark:text-slate-400">
                  Local coding & reasoning engine is active in your Ollama cluster.
                </p>
              </div>
              <div className="rounded-xl p-2.5 hover:bg-slate-50 transition-colors dark:hover:bg-slate-800/70">
                <p className="font-semibold text-slate-800 dark:text-slate-200">Monthly Credits Grant</p>
                <p className="text-slate-500 text-[11px] mt-0.5 dark:text-slate-400">
                  +250 credits credited for your current billing cycle.
                </p>
              </div>
            </div>
          </AnimatedDropdown>
        </div>

        {/* User Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => {
              setProfileDropdownOpen(!profileDropdownOpen);
              setNotificationsOpen(false);
            }}
            className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white py-1 pl-1.5 pr-2.5 hover:border-blue-300 transition-all dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40"
          >
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="h-6.5 w-6.5 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700"
            />
            <span className="hidden sm:inline text-xs font-semibold text-slate-800 max-w-[110px] truncate dark:text-slate-200">
              {user.name}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                profileDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatedDropdown
            isOpen={profileDropdownOpen}
            className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl z-50 dark:border-slate-800 dark:bg-slate-900"
          >
            <div onClick={() => setProfileDropdownOpen(false)}>
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{user.name}</p>
                <p className="text-[11px] text-slate-500 truncate dark:text-slate-400">{user.email}</p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="inline-block rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 uppercase dark:bg-blue-500/20 dark:text-blue-300">
                    {user.plan}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {user.totalCredits.toLocaleString()} credits
                  </span>
                </div>
              </div>

              <div className="py-1 space-y-0.5">
                <button
                  onClick={() => setCurrentView('account')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  Account Settings
                </button>
                <button
                  onClick={() => setCurrentView('subscription')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                  Subscription & Billing
                </button>
                <button
                  onClick={() => setCurrentView('api-keys')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Sliders className="h-3.5 w-3.5 text-slate-400" />
                  API Key Manager
                </button>
                {user.role === 'admin' && (
                  <button
                    onClick={() => setCurrentView('admin')}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50/70 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    Admin Console
                  </button>
                )}
              </div>

              <div className="border-t border-slate-100 pt-1 dark:border-slate-800">
                <button
                  onClick={logout}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </AnimatedDropdown>
        </div>
      </div>
    </header>
  );
};
