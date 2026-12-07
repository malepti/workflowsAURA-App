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
  GitFork,
  FlaskConical,
  Presentation,
  Network,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp, AppView } from '../context/AppContext';
import { springTransition } from './ui/MotionPrimitives';

export const Sidebar: React.FC = () => {
  const {
    user,
    currentView,
    setCurrentView,
    conversations,
    activeConversationId,
    selectConversation,
    startNewChat,
    renameConversation,
    pinConversation,
    deleteConversation,
    leftSidebarOpen,
    setLeftSidebarOpen,
    plugins
  } = useApp();

  const kbPluginEnabled = plugins.some((p) => p.id === 'plug_knowledge_graph' && p.isEnabled);

  const handleMobileNav = (action: () => void) => {
    action();
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setLeftSidebarOpen(false);
    }
  };

  const [chatSearch, setChatSearch] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [recentsOpen, setRecentsOpen] = useState(false);
  const recentsPanelRef = React.useRef<HTMLDivElement | null>(null);
  const recentsTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  const nonArchivedConversations = conversations.filter((c) => !c.isArchived);

  const filteredConversations = nonArchivedConversations.filter(
    (c) =>
      c.title.toLowerCase().includes(chatSearch.toLowerCase()) ||
      c.messages.some((m) => m.content.toLowerCase().includes(chatSearch.toLowerCase()))
  );

  // Sort pinned first, preserving relative order otherwise
  const sortedFilteredConversations = [
    ...filteredConversations.filter((c) => c.isPinned),
    ...filteredConversations.filter((c) => !c.isPinned)
  ];

  React.useEffect(() => {
    if (!recentsOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        recentsPanelRef.current &&
        !recentsPanelRef.current.contains(target) &&
        recentsTriggerRef.current &&
        !recentsTriggerRef.current.contains(target)
      ) {
        setRecentsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRecentsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [recentsOpen]);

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
        ...(kbPluginEnabled
          ? [{ view: 'knowledge-base' as AppView, label: 'Knowledge Base', icon: Network, tag: 'KB' }]
          : []),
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

  const renderRecentsFlyout = (isCollapsed: boolean) => (
    <AnimatePresence>
      {recentsOpen && (
        <motion.div
          ref={recentsPanelRef}
          initial={{ opacity: 0, x: -8, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -8, scale: 0.98 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className={`fixed z-50 top-[4.5rem] ${
            isCollapsed ? 'left-[4.5rem]' : 'left-3 right-3 sm:left-auto sm:right-auto lg:left-[16.5rem]'
          } sm:w-[21rem] max-h-[min(34rem,calc(100dvh-5.5rem))] flex flex-col rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl shadow-slate-900/15 backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/50`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
            <div className="flex items-baseline gap-1.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recents</h3>
              <span className="text-xs font-medium text-slate-400 tabular-nums dark:text-slate-400">
                ({nonArchivedConversations.length})
              </span>
            </div>
            <button
              onClick={() => setRecentsOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Search input */}
          <div className="px-3 pb-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search chats..."
                autoFocus
                className="w-full rounded-xl border border-slate-200 bg-slate-50/90 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-400 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-blue-500/70"
              />
            </div>
          </div>

          {/* Scrollable chat list */}
          <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
            {sortedFilteredConversations.map((c) => {
              const isSelected = currentView === 'chat' && activeConversationId === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    handleMobileNav(() => selectConversation(c.id));
                    setRecentsOpen(false);
                  }}
                  className={`group relative flex items-center justify-between rounded-xl px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50 text-blue-950 font-semibold dark:bg-slate-800 dark:text-white'
                      : 'text-slate-700 font-medium hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
                    {c.isPinned ? (
                      <Pin className="h-3.5 w-3.5 text-blue-600 shrink-0 rotate-45 dark:text-blue-400" />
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
                          className="w-full rounded-md bg-white px-1.5 py-0.5 text-xs border border-blue-400 focus:outline-none dark:bg-slate-950 dark:text-white"
                        />
                      </form>
                    ) : (
                      <span className="truncate text-left">{c.title}</span>
                    )}
                  </div>

                  {/* Quick actions on hover */}
                  <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        pinConversation(c.id);
                      }}
                      className="p-1 text-slate-400 hover:text-blue-600 rounded-md dark:hover:text-blue-400"
                      title={c.isPinned ? 'Unpin' : 'Pin'}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={(e) => handleStartRename(e, c)}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded-md dark:hover:text-slate-200"
                      title="Rename"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteConversation(c.id);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-md dark:hover:text-rose-400"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {sortedFilteredConversations.length === 0 && (
              <div className="text-center py-8 px-3 text-slate-400 text-xs dark:text-slate-500">
                No conversations match.
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!leftSidebarOpen) {
    return (
      <>
        <motion.aside
          initial={false}
          animate={{ width: 64 }}
          transition={springTransition}
          className="flex w-16 shrink-0 flex-col items-center border-r border-[#E2E8F0] bg-white/95 py-4 justify-between dark:border-slate-800/80 dark:bg-slate-950/95"
        >
          <div className="flex flex-col items-center gap-2.5">
            <button
              onClick={() => setLeftSidebarOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              title="Open Sidebar"
              aria-label="Open Sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
            <button
              onClick={() => startNewChat()}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-[#2563EB] to-[#F43F5E] text-white shadow-sm shadow-blue-600/25 hover:from-[#1D4ED8] hover:to-[#E11D48] active:scale-95 transition-all"
              title="New Chat (⌘K)"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              ref={recentsTriggerRef}
              onClick={() => setRecentsOpen((prev) => !prev)}
              className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                recentsOpen
                  ? 'border-blue-500/60 bg-blue-50 text-blue-700 dark:border-blue-400/50 dark:bg-blue-500/20 dark:text-blue-200'
                  : 'border-slate-200 bg-slate-50/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
              title={`Recent Chats (${nonArchivedConversations.length})`}
            >
              <MessageSquare className="h-4 w-4" />
              {nonArchivedConversations.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[9px] font-bold text-white tabular-nums dark:bg-blue-500">
                  {nonArchivedConversations.length}
                </span>
              )}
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
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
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
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Admin Console"
            >
              <ShieldAlert className="h-4 w-4" />
            </button>
          )}
        </div>
        </motion.aside>
        {renderRecentsFlyout(true)}
      </>
    );
  }

  return (
    <>
      <div
        onClick={() => setLeftSidebarOpen(false)}
        className="fixed inset-0 top-15 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
        aria-hidden="true"
      />
      <motion.aside
        initial={false}
        animate={{ width: 256 }}
        transition={springTransition}
        className="fixed top-15 bottom-0 left-0 z-40 w-[min(84vw,16rem)] shadow-2xl lg:static lg:z-auto lg:w-64 lg:shadow-none shrink-0 border-r border-[#E2E8F0] bg-white/95 flex flex-col justify-between h-[calc(100dvh-3.75rem)] transition-colors duration-200 dark:border-slate-800/80 dark:bg-slate-950/95"
      >
        {/* Top actions: New Chat + Sidebar Toggle + Recent Chats */}
        <div className="p-3 border-b border-slate-100 space-y-2 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleMobileNav(() => startNewChat())}
              className="flex flex-1 items-center justify-between rounded-xl bg-gradient-to-r from-[#2563EB] to-[#F43F5E] px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 hover:from-[#1D4ED8] hover:to-[#E11D48] transition-all active:scale-[0.98]"
            >
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                <span>New Chat</span>
              </div>
              <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-md font-mono">⌘K</span>
            </button>
            <button
              onClick={() => setLeftSidebarOpen(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              title="Close Sidebar"
              aria-label="Close Sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <button
            ref={recentsTriggerRef}
            onClick={() => setRecentsOpen((prev) => !prev)}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
              recentsOpen
                ? 'border-blue-500/60 bg-blue-50/80 text-blue-800 shadow-sm dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-100'
                : 'border-slate-200/90 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800/80'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare
                className={`h-4 w-4 shrink-0 ${
                  recentsOpen ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span className="truncate">Recent Chats</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                  recentsOpen
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#DBEAFE] text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300'
                }`}
              >
                {nonArchivedConversations.length}
              </span>
              <ChevronRight
                className={`h-3.5 w-3.5 transition-transform ${
                  recentsOpen
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
            </div>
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
                    onClick={() => handleMobileNav(() => setCurrentView(item.view))}
                    className={`relative flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                      active
                        ? 'text-[#2563EB] font-semibold dark:text-blue-300'
                        : 'text-slate-600 font-medium hover:bg-slate-100/70 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-nav"
                        transition={springTransition}
                        className="absolute inset-0 rounded-xl bg-[#DBEAFE] ring-1 ring-[#BFDBFE] dark:bg-blue-500/20 dark:ring-blue-500/30"
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#2563EB] dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.tag && (
                      <span
                        className={`relative z-10 rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide ${
                          active
                            ? 'bg-white/80 text-blue-700 dark:bg-blue-500/25 dark:text-blue-200'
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
              onClick={() => handleMobileNav(() => setCurrentView('admin'))}
              className={`relative flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                currentView === 'admin'
                  ? 'bg-rose-50 text-rose-900 font-semibold ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:ring-rose-500/30'
                  : 'text-rose-700 font-medium hover:bg-rose-50/70 dark:text-rose-300 dark:hover:bg-rose-500/10'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                <span>Admin Console</span>
              </div>
              <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-800 uppercase dark:bg-rose-500/25 dark:text-rose-200">
                Root
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Footer: Upgrade Card (Free Plan Only) */}
      {user.plan === 'free' && (
        <div className="p-3 border-t border-slate-100 bg-[#F8FAFC]/50 dark:border-slate-800/80 dark:bg-slate-900/50">
          <div className="rounded-xl border border-[#BFDBFE] bg-gradient-to-br from-[#EFF6FF] via-white to-[#FFF1F2] p-2.5 dark:border-blue-500/25 dark:from-blue-500/15 dark:to-rose-500/15">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1 dark:text-blue-200">
                <Zap className="h-3.5 w-3.5 text-[#2563EB] fill-[#2563EB] dark:text-blue-400 dark:fill-blue-400" />
                Upgrade to Pro
              </span>
              <span className="text-[10px] font-semibold text-[#F43F5E] dark:text-rose-400">$30/mo</span>
            </div>
            <p className="text-[11px] text-slate-500 mb-2 leading-tight dark:text-slate-400">
              Unlock priority cloud routing, 4,000 credits & fast GPU queue.
            </p>
            <button
              onClick={() => handleMobileNav(() => setCurrentView('subscription'))}
              className="w-full rounded-lg bg-gradient-to-r from-[#2563EB] to-[#F43F5E] py-1.5 text-center text-xs font-semibold text-white hover:from-[#1D4ED8] hover:to-[#E11D48] shadow-sm transition-all"
            >
              View Plans
            </button>
          </div>
        </div>
      )}
      </motion.aside>
      {renderRecentsFlyout(false)}
    </>
  );
};
