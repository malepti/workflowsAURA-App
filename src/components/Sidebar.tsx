import React, { useState } from 'react';
import {
  Home,
  Plus,
  MessageSquare,
  Compass,
  Code2,
  FileText,
  Boxes,
  KeyRound,
  Wallet,
  CreditCard,
  BarChart3,
  Settings,
  ShieldAlert,
  Search,
  Pin,
  Trash2,
  Edit2,
  Zap,
  BookOpen,
  LogOut,
  GitFork,
  FlaskConical,
  Presentation
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp, AppView } from '../context/AppContext';
import { springTransition } from './ui/MotionPrimitives';

export const Sidebar: React.FC = () => {
  const {
    user,
    logout,
    currentView,
    setCurrentView,
    conversations,
    activeConversationId,
    selectConversation,
    startNewChat,
    renameConversation,
    pinConversation,
    deleteConversation,
    leftSidebarOpen
  } = useApp();

  const [chatSearch, setChatSearch] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');

  const filteredConversations = conversations.filter(
    (c) =>
      !c.isArchived &&
      (c.title.toLowerCase().includes(chatSearch.toLowerCase()) ||
        c.messages.some((m) => m.content.toLowerCase().includes(chatSearch.toLowerCase())))
  );

  const pinnedChats = filteredConversations.filter((c) => c.isPinned);
  const todayChats = filteredConversations.filter((c) => !c.isPinned && (c.category === 'today' || !c.category));
  const yesterdayChats = filteredConversations.filter((c) => !c.isPinned && c.category === 'yesterday');
  const previousChats = filteredConversations.filter(
    (c) => !c.isPinned && (c.category === 'previous_7_days' || c.category === 'older')
  );

  const handleStartRename = (e: React.MouseEvent, c: any) => {
    e.stopPropagation();
    setEditingChatId(c.id);
    setRenameTitle(c.title);
  };

  const handleSaveRename = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (renameTitle.trim()) {
      renameConversation(id, renameTitle.trim());
    }
    setEditingChatId(null);
  };

  const navGroups: {
    label: string;
    items: { view: AppView; label: string; icon: any; tag?: string }[];
  }[] = [
    {
      label: 'Workspace',
      items: [
        { view: 'home', label: 'Home', icon: Home },
        { view: 'explore', label: 'Explore Models', icon: Compass },
        { view: 'plugins', label: 'Plugin Marketplace', icon: Boxes }
      ]
    },
    {
      label: 'AI Studios',
      items: [
        { view: 'code-assistant', label: 'Code Assistant', icon: Code2 },
        { view: 'code-review', label: 'Code Review Agent', icon: ShieldAlert, tag: 'Agent' },
        { view: 'prompt-studio', label: 'Prompt Testing', icon: FlaskConical, tag: 'Evals' },
        { view: 'workflows', label: 'workflowsAURA', icon: GitFork, tag: 'Flow' },
        { view: 'doc-analysis', label: 'Document Analysis', icon: FileText },
        { view: 'presentation-studio', label: 'AI Slide & Doc', icon: Presentation, tag: 'Deck' }
      ]
    },
    {
      label: 'Platform & Billing',
      items: [
        { view: 'api-keys', label: 'API Keys (BYOK)', icon: KeyRound },
        { view: 'wallet', label: 'Credit Wallet', icon: Wallet },
        { view: 'subscription', label: 'Subscription Plans', icon: CreditCard },
        { view: 'analytics', label: 'Usage Analytics', icon: BarChart3 },
        { view: 'account', label: 'Account Settings', icon: Settings },
        { view: 'user-guide', label: 'User Guide', icon: BookOpen, tag: 'PDF' }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  if (!leftSidebarOpen) {
    return (
      <motion.aside
        initial={false}
        animate={{ width: 64 }}
        transition={springTransition}
        className="hidden lg:flex w-16 shrink-0 flex-col items-center border-r border-[#E2E8F0] bg-white/95 py-4 justify-between dark:border-slate-800/80 dark:bg-slate-950/95"
      >
        <div className="flex flex-col items-center gap-2.5">
          <button
            onClick={() => startNewChat()}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 active:scale-95 transition-all dark:bg-indigo-500 dark:hover:bg-indigo-400"
            title="New Chat (⌘K)"
          >
            <Plus className="h-5 w-5" />
          </button>
          <div className="h-px w-8 bg-slate-200/80 my-1 dark:bg-slate-800" />
          {allNavItems.slice(0, 7).map((item) => {
            const Icon = item.icon;
            const active = currentView === item.view;
            return (
              <button
                key={item.view}
                onClick={() => setCurrentView(item.view)}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
                title={item.label}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-3">
          {user.role === 'admin' && (
            <button
              onClick={() => setCurrentView('admin')}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                currentView === 'admin'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Admin Console"
            >
              <ShieldAlert className="h-4 w-4" />
            </button>
          )}
          <img
            src={user.avatarUrl}
            alt={user.name}
            onClick={() => setCurrentView('account')}
            className="h-8 w-8 rounded-lg object-cover ring-1 ring-slate-200 cursor-pointer dark:ring-slate-700"
          />
        </div>
      </motion.aside>
    );
  }

  const renderChatGroup = (title: string, chats: typeof conversations) => {
    if (chats.length === 0) return null;
    return (
      <div className="mb-3">
        <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1 dark:text-slate-500">
          {title}
        </p>
        <div className="space-y-0.5">
          {chats.map((c) => {
            const isSelected = currentView === 'chat' && activeConversationId === c.id;
            return (
              <div
                key={c.id}
                onClick={() => selectConversation(c.id)}
                className={`group relative flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-indigo-50/90 text-indigo-950 font-semibold dark:bg-indigo-500/15 dark:text-indigo-200'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 flex-1 min-w-0 pr-1">
                  {c.isPinned ? (
                    <Pin className="h-3.5 w-3.5 text-indigo-600 shrink-0 rotate-45 dark:text-indigo-400" />
                  ) : (
                    <MessageSquare className="h-3.5 w-3.5 text-slate-400 shrink-0 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300" />
                  )}

                  {editingChatId === c.id ? (
                    <form
                      onSubmit={(e) => handleSaveRename(e, c.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1"
                    >
                      <input
                        type="text"
                        value={renameTitle}
                        onChange={(e) => setRenameTitle(e.target.value)}
                        onBlur={(e) => handleSaveRename(e, c.id)}
                        autoFocus
                        className="w-full rounded-md bg-white px-1.5 py-0.5 text-xs border border-indigo-400 focus:outline-none dark:bg-slate-900 dark:text-white"
                      />
                    </form>
                  ) : (
                    <span className="truncate text-left">{c.title}</span>
                  )}
                </div>

                {/* Quick actions on hover */}
                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      pinConversation(c.id);
                    }}
                    className="p-1 text-slate-400 hover:text-indigo-600 rounded dark:hover:text-indigo-400"
                    title={c.isPinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => handleStartRename(e, c)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded dark:hover:text-slate-200"
                    title="Rename"
                  >
                    <Edit2 className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteConversation(c.id);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded dark:hover:text-rose-400"
                    title="Delete"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <motion.aside
      initial={false}
      animate={{ width: 256 }}
      transition={springTransition}
      className="w-64 shrink-0 border-r border-[#E2E8F0] bg-white/95 flex flex-col justify-between h-[calc(100vh-3.75rem)] transition-colors duration-200 dark:border-slate-800/80 dark:bg-slate-950/95"
    >
      {/* Top action: New Chat Button */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800/80">
        <button
          onClick={() => startNewChat()}
          className="flex w-full items-center justify-between rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 transition-all active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            <span>New Chat</span>
          </div>
          <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-md font-mono">⌘K</span>
        </button>
      </div>

      {/* Main scrollable navigation and history */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 dark:text-slate-500">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = currentView === item.view;
                return (
                  <button
                    key={item.view}
                    onClick={() => setCurrentView(item.view)}
                    className={`relative flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                      active
                        ? 'text-indigo-700 font-semibold dark:text-indigo-300'
                        : 'text-slate-600 font-medium hover:bg-slate-100/70 hover:text-[#172554] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-nav"
                        transition={springTransition}
                        className="absolute inset-0 rounded-xl bg-indigo-50/90 ring-1 ring-indigo-200/60 dark:bg-indigo-500/15 dark:ring-indigo-500/30"
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.tag && (
                      <span
                        className={`relative z-10 rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide ${
                          active
                            ? 'bg-white/80 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {item.tag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Admin Console Entry */}
        {user.role === 'admin' && (
          <div>
            <button
              onClick={() => setCurrentView('admin')}
              className={`relative flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                currentView === 'admin'
                  ? 'bg-violet-50 text-violet-900 font-semibold ring-1 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-200 dark:ring-violet-500/30'
                  : 'text-violet-700 font-medium hover:bg-violet-50/70 dark:text-violet-300 dark:hover:bg-violet-500/10'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Admin Console</span>
              </div>
              <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-800 uppercase dark:bg-violet-500/25 dark:text-violet-200">
                Root
              </span>
            </button>
          </div>
        )}

        {/* Divider */}
        <div className="h-px bg-slate-100 dark:bg-slate-800/80" />

        {/* Chat History Section */}
        <div>
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Recent Chats
            </span>
            <span className="text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
              {conversations.length}
            </span>
          </div>

          <div className="relative mb-2.5 px-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Filter chats..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF]/80 py-1.5 pl-8 pr-2.5 text-xs text-slate-700 placeholder-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:placeholder-slate-500 dark:focus:border-indigo-500/60"
            />
          </div>

          <div className="space-y-3">
            {renderChatGroup('Pinned', pinnedChats)}
            {renderChatGroup('Today', todayChats)}
            {renderChatGroup('Yesterday', yesterdayChats)}
            {renderChatGroup('Previous 7 Days', previousChats)}

            {filteredConversations.length === 0 && (
              <div className="text-center py-4 px-2 text-slate-400 text-xs dark:text-slate-500">
                No conversations match.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer: Upgrade Card & User */}
      <div className="p-3 border-t border-slate-100 space-y-2.5 bg-[#F8FAFF]/50 dark:border-slate-800/80 dark:bg-slate-900/50">
        {user.plan === 'free' && (
          <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/50 p-2.5 dark:border-indigo-500/20 dark:from-indigo-500/10 dark:to-violet-500/10">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-indigo-950 flex items-center gap-1 dark:text-indigo-200">
                <Zap className="h-3.5 w-3.5 text-indigo-600 fill-indigo-600 dark:text-indigo-400 dark:fill-indigo-400" />
                Upgrade to Pro
              </span>
              <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">$30/mo</span>
            </div>
            <p className="text-[11px] text-slate-500 mb-2 leading-tight dark:text-slate-400">
              Unlock priority cloud routing, 4,000 credits & fast GPU queue.
            </p>
            <button
              onClick={() => setCurrentView('subscription')}
              className="w-full rounded-lg bg-indigo-600 py-1.5 text-center text-xs font-semibold text-white hover:bg-indigo-700 transition-colors dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              View Plans
            </button>
          </div>
        )}

        <div
          onClick={() => setCurrentView('account')}
          className="flex items-center justify-between rounded-xl p-1.5 hover:bg-slate-100/80 cursor-pointer transition-colors dark:hover:bg-slate-800/80"
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="h-8 w-8 rounded-lg object-cover ring-1 ring-slate-200 shrink-0 dark:ring-slate-700"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 truncate dark:text-slate-200">{user.name}</p>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                <span className="capitalize font-semibold text-indigo-600 dark:text-indigo-400">{user.plan}</span>
                <span>•</span>
                <span className="tabular-nums">{user.totalCredits.toLocaleString()} credits</span>
              </div>
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              logout();
            }}
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors shrink-0 hover:bg-rose-50 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </motion.aside>
  );
};
