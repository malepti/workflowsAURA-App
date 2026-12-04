import React, { useState } from 'react';
import {
  User,
  Laptop,
  Smartphone,
  LogOut,
  Lock,
  Globe,
  AlertTriangle,
  Sun,
  Moon
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AnimatedModal, StaggerList, StaggerItem, AnimatedTabs } from '../ui/MotionPrimitives';

export const AccountSettingsView: React.FC = () => {
  const {
    user,
    setUser,
    sessions,
    terminateSession,
    terminateAllOtherSessions,
    addToast,
    theme,
    setTheme
  } = useApp();

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [twoFactor, setTwoFactor] = useState(user.twoFactorEnabled);
  const [retentionDays, setRetentionDays] = useState('90');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setUser((prev) => ({
      ...prev,
      name,
      email,
      twoFactorEnabled: twoFactor
    }));
    addToast('Profile changes saved successfully.', 'success');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs mb-1 dark:text-indigo-400">
              <User className="h-4 w-4" />
              <span>Security & Identity</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172554] dark:text-white">
              Account Settings & Sessions
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
              Manage your personal profile, appearance, active devices, and security preferences.
            </p>
          </div>

          <AnimatedTabs
            layoutId="settings-theme-tabs"
            size="sm"
            tabs={[
              { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
              { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> }
            ]}
            activeTab={theme}
            onChange={(id) => setTheme(id as 'light' | 'dark')}
          />
        </div>

        <StaggerList className="space-y-5">
          {/* Profile Information Card */}
          <StaggerItem>
            <div className="studio-card p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#172554] border-b border-slate-100 pb-2.5 dark:text-white dark:border-slate-800">
                Profile Details
              </h3>

              <div className="flex items-center gap-4">
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="h-16 w-16 rounded-2xl object-cover ring-2 ring-indigo-500/20"
                />
                <div>
                  <button
                    onClick={() => addToast('Avatar upload picker triggered.', 'info')}
                    className="studio-btn-secondary py-1.5 px-3"
                  >
                    Change Avatar
                  </button>
                  <p className="text-[11px] text-slate-400 mt-1 dark:text-slate-500">JPG, PNG or GIF up to 2MB.</p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="studio-btn-primary">
                    Save Profile
                  </button>
                </div>
              </form>
            </div>
          </StaggerItem>

          {/* Active Sessions Manager */}
          <StaggerItem>
            <div className="studio-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-[#172554] dark:text-white">Active Sessions & Devices</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Devices currently signed in with active access tokens.
                  </p>
                </div>
                <button
                  onClick={terminateAllOtherSessions}
                  className="flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out All Others
                </button>
              </div>

              <div className="space-y-2.5">
                {sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="studio-surface flex items-center justify-between p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300">
                        {sess.device.includes('iPhone') ? (
                          <Smartphone className="h-4 w-4" />
                        ) : (
                          <Laptop className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#172554] dark:text-white">{sess.device}</span>
                          {sess.isCurrent && (
                            <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              This Device
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {sess.browser} • {sess.location} • IP: {sess.ipAddress}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-slate-500 text-[11px] dark:text-slate-400">{sess.lastActive}</span>
                      {!sess.isCurrent && (
                        <button
                          onClick={() => terminateSession(sess.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                          title="Terminate session"
                        >
                          <LogOut className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </StaggerItem>

          {/* Connected Accounts & Security */}
          <StaggerItem>
            <div className="studio-card p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#172554] border-b border-slate-100 pb-2.5 dark:text-white dark:border-slate-800">
                Connected Accounts & Data Retention
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="studio-surface flex items-center justify-between p-3.5">
                  <div className="flex items-center gap-2.5">
                    <Globe className="h-5 w-5 text-blue-500" />
                    <div>
                      <span className="text-xs font-bold text-[#172554] block dark:text-white">Google Account</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">{user.email}</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Connected</span>
                </div>

                <div className="studio-surface flex items-center justify-between p-3.5">
                  <div className="flex items-center gap-2.5">
                    <Lock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                    <div>
                      <span className="text-xs font-bold text-[#172554] block dark:text-white">Two-Factor Auth (2FA)</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">Authenticator App</span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setTwoFactor(!twoFactor);
                      addToast(`Two-factor authentication ${!twoFactor ? 'enabled' : 'disabled'}.`, 'info');
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      twoFactor
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {twoFactor ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 dark:text-slate-300">
                  Conversation History Retention Policy
                </label>
                <select
                  value={retentionDays}
                  onChange={(e) => {
                    setRetentionDays(e.target.value);
                    addToast(`Data retention updated to ${e.target.value} days.`, 'success');
                  }}
                  className="studio-input w-full sm:w-64 px-3 py-2 text-xs font-semibold"
                >
                  <option value="30">Retain for 30 Days</option>
                  <option value="90">Retain for 90 Days (Recommended)</option>
                  <option value="365">Retain for 1 Year</option>
                  <option value="forever">Indefinite (Never auto-delete)</option>
                </select>
              </div>
            </div>
          </StaggerItem>

          {/* Danger Zone */}
          <StaggerItem>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:border-rose-500/30 dark:bg-rose-500/10">
              <div>
                <h3 className="text-sm font-bold text-rose-950 dark:text-rose-200">Delete Account & Purge Data</h3>
                <p className="text-xs text-rose-700/80 dark:text-rose-300/80">
                  Permanently delete your account, saved BYOK keys, credits, and conversation histories.
                </p>
              </div>
              <button
                onClick={() => setDeleteModalOpen(true)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors shrink-0"
              >
                Delete Account
              </button>
            </div>
          </StaggerItem>
        </StaggerList>

        <AnimatedModal isOpen={deleteModalOpen} onClose={() => setDeleteModalOpen(false)} maxWidth="max-w-md">
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-base font-bold text-[#172554] dark:text-white">Confirm Account Deletion</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-300">
              This action cannot be undone. All active sessions will be terminated immediately and encrypted keys purged from the database.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setDeleteModalOpen(false)} className="studio-btn-secondary">
                Cancel
              </button>
              <button
                onClick={() => {
                  setDeleteModalOpen(false);
                  addToast('Demo account deletion simulated.', 'warning');
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </AnimatedModal>
      </div>
    </div>
  );
};
