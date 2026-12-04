import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  KeyRound,
  Server,
  Compass,
  ArrowRight,
  Globe,
  FileText,
  Terminal,
  HardDrive,
  Calendar,
  Send,
  Paperclip,
  Coins,
  ChevronDown,
  BarChart3,
  ShieldAlert,
  Presentation,
  Check
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import {
  StaggerList,
  StaggerItem,
  AnimatedTabs,
  AnimatedDropdown,
  StatusPulse
} from '../ui/MotionPrimitives';

export const HomeView: React.FC = () => {
  const {
    user,
    models,
    selectedModel,
    setSelectedModel,
    executionMode,
    setExecutionMode,
    startNewChat,
    setCurrentView,
    addToast
  } = useApp();

  const [promptText, setPromptText] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'write' | 'code' | 'charts' | 'doc' | 'research'>('all');
  const [enableWebSearch, setEnableWebSearch] = useState(false);
  const [enableCodeRunner, setEnableCodeRunner] = useState(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const modelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    startNewChat(promptText.trim());
    setPromptText('');
  };

  const actionTabs = [
    { id: 'all', label: 'All' },
    { id: 'write', label: 'Write' },
    { id: 'code', label: 'Code' },
    { id: 'charts', label: 'Charts & Data' },
    { id: 'doc', label: 'Documents' },
    { id: 'research', label: 'Research' }
  ];

  const popularPrompts = [
    {
      title: 'Kubernetes Cluster Architecture',
      desc: 'Design a resilient multi-region k8s cluster with ingress & cert-manager.',
      category: 'code',
      prompt:
        'Explain how to design an enterprise Kubernetes multi-region architecture with GitOps, Ingress-NGINX, and automated SSL certs.'
    },
    {
      title: 'Full-Stack SaaS Product Roadmap',
      desc: 'Generate a 6-month launch plan with milestones and pricing strategy.',
      category: 'write',
      prompt:
        'Create a comprehensive 6-month product roadmap for a multi-model AI SaaS startup, detailing MVP launch, pricing tiers, and BYOK architecture.'
    },
    {
      title: 'Analyze Ollama Local Performance',
      desc: 'Benchmark Llama 3.3 vs DeepSeek R1 for logic puzzles and coding.',
      category: 'research',
      prompt:
        'Compare Llama 3.3 70B and DeepSeek R1 in terms of reasoning depth, coding accuracy, token speed, and VRAM memory requirements on Ollama.'
    },
    {
      title: 'Modern Responsive UI Component',
      desc: 'Tailwind CSS animated modal with accessibility and dark-mode tokens.',
      category: 'code',
      prompt:
        'Write a high-performance React component with Tailwind CSS for a credit top-up modal including accessible keyboard focus and subtle transitions.'
    }
  ];

  const filteredPrompts =
    activeTab === 'all' ? popularPrompts : popularPrompts.filter((p) => p.category === activeTab || activeTab === 'doc' || activeTab === 'charts');

  const quickAccessItems = [
    {
      id: 'web',
      name: 'Web Search',
      icon: Globe,
      color: 'text-blue-600 bg-blue-50/90 border-blue-100 dark:text-blue-400 dark:bg-blue-500/10 dark:border-blue-500/20',
      action: () => {
        setEnableWebSearch(true);
        addToast('Web search enabled for next query.', 'info');
      }
    },
    {
      id: 'doc',
      name: 'Document Analysis',
      icon: FileText,
      color: 'text-violet-600 bg-violet-50/90 border-violet-100 dark:text-violet-400 dark:bg-violet-500/10 dark:border-violet-500/20',
      action: () => setCurrentView('doc-analysis')
    },
    {
      id: 'presentation',
      name: 'Slide & Doc Studio',
      icon: Presentation,
      color: 'text-indigo-600 bg-indigo-50/90 border-indigo-100 dark:text-indigo-400 dark:bg-indigo-500/10 dark:border-indigo-500/20',
      action: () => setCurrentView('presentation-studio')
    },
    {
      id: 'charts',
      name: 'Interactive Charts',
      icon: BarChart3,
      color: 'text-pink-600 bg-pink-50/90 border-pink-100 dark:text-pink-400 dark:bg-pink-500/10 dark:border-pink-500/20',
      action: () => startNewChat('\\chart Show monthly revenue, sales, and profit growth trends with analytical explanation')
    },
    {
      id: 'code',
      name: 'Code Runner',
      icon: Terminal,
      color: 'text-emerald-600 bg-emerald-50/90 border-emerald-100 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/20',
      action: () => setCurrentView('code-assistant')
    },
    {
      id: 'code-review',
      name: 'Code Review Agent',
      icon: ShieldAlert,
      color: 'text-rose-600 bg-rose-50/90 border-rose-100 dark:text-rose-400 dark:bg-rose-500/10 dark:border-rose-500/20',
      action: () => setCurrentView('code-review')
    },
    {
      id: 'drive',
      name: 'Google Drive',
      icon: HardDrive,
      color: 'text-amber-600 bg-amber-50/90 border-amber-100 dark:text-amber-400 dark:bg-amber-500/10 dark:border-amber-500/20',
      action: () => setCurrentView('plugins')
    },
    {
      id: 'calendar',
      name: 'Calendar',
      icon: Calendar,
      color: 'text-cyan-600 bg-cyan-50/90 border-cyan-100 dark:text-cyan-400 dark:bg-cyan-500/10 dark:border-cyan-500/20',
      action: () => setCurrentView('plugins')
    }
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="mx-auto max-w-6xl space-y-7">
        {/* 1. Calm Hero Section + Workspace Controls */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="relative rounded-3xl border border-indigo-100/90 bg-gradient-to-br from-white via-indigo-50/35 to-violet-50/45 p-6 sm:p-7 shadow-[0_2px_12px_rgba(79,70,229,0.04)] dark:border-slate-800/90 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="max-w-2xl space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Multi-Model AI Workspace</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172554] dark:text-white">
                Good Afternoon, {user.name.split(' ')[0]}
              </h1>
              <p className="text-sm text-[#64748B] leading-relaxed dark:text-slate-400">
                Choose a cloud or local model, bring your own API key, and launch workflows, reviews, or chat from one place.
              </p>
            </div>

            <div className="shrink-0 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white/90 px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-sm">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <StatusPulse status="online" size="sm" />
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                    Assistant Ready
                  </span>
                </div>
                <span className="text-xs font-bold text-[#172554] dark:text-slate-100">
                  Aura Engine Online
                </span>
              </div>
            </div>
          </div>

          {/* Configuration Row */}
          <div className="mt-6 pt-5 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-4 dark:border-slate-800/80">
            {/* Select Model Dropdown */}
            <div className="relative" ref={modelRef}>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 dark:text-slate-400">
                Active Model
              </label>
              <button
                type="button"
                onClick={() => setModelDropdownOpen(!modelDropdownOpen)}
                className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#172554] hover:border-indigo-300 transition-all dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-indigo-500/40"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className={`h-2 w-2 rounded-full shrink-0 ${selectedModel.isLocal ? 'bg-purple-500' : 'bg-emerald-500'}`} />
                  <span className="truncate">{selectedModel.name}</span>
                  {selectedModel.badge && (
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-medium dark:bg-slate-800 dark:text-slate-300">
                      {selectedModel.badge}
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                    modelDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatedDropdown
                isOpen={modelDropdownOpen}
                className="absolute top-full left-0 mt-1.5 w-full rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl z-50 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1 dark:border-slate-800 dark:text-slate-500">
                  Verified Live Models
                </div>
                <div className="max-h-64 overflow-y-auto space-y-0.5">
                  {models
                    .filter((m) => m.isLive)
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedModel(m);
                          setModelDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer ${
                          selectedModel.id === m.id
                            ? 'bg-indigo-50 font-semibold text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-200'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-left truncate">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${m.isLocal ? 'bg-purple-500' : 'bg-emerald-500'}`} />
                          <div className="truncate">
                            <p className="truncate">{m.name}</p>
                            <p className="text-[10px] text-slate-400 font-normal truncate dark:text-slate-500">
                              {m.providerName} • {m.contextWindow}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {m.isLocal ? 'Local' : 'API'}
                          </span>
                          {selectedModel.id === m.id && <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />}
                        </div>
                      </button>
                    ))}
                </div>
              </AnimatedDropdown>
            </div>

            {/* Execution Mode */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 dark:text-slate-400">
                Execution Source
              </label>
              <AnimatedTabs
                layoutId="home-exec-mode"
                className="w-full grid grid-cols-2"
                tabs={[
                  { id: 'byok', label: 'My API Key' },
                  { id: 'platform_managed', label: 'Platform Credits' }
                ]}
                activeTab={executionMode}
                onChange={(id) => setExecutionMode(id as any)}
              />
            </div>

            {/* Credits */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 dark:text-slate-400">
                Credits Balance
              </label>
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#172554] dark:border-slate-800 dark:bg-slate-950 dark:text-white">
                  <Coins className="h-4 w-4 text-amber-500" />
                  <span className="text-sm font-bold tabular-nums">{user.totalCredits.toLocaleString()}</span>
                  <span className="text-slate-400 font-normal text-[11px] dark:text-slate-500">available</span>
                </div>
                <button
                  onClick={() => setCurrentView('wallet')}
                  className="studio-btn-primary whitespace-nowrap"
                >
                  Buy Credits
                </button>
              </div>
            </div>
          </div>
        </motion.section>

        {/* 2. Prompt Composer */}
        <section className="space-y-3">
          <div className="overflow-x-auto pb-1">
            <AnimatedTabs
              layoutId="home-action-tabs"
              size="sm"
              tabs={actionTabs}
              activeTab={activeTab}
              onChange={(id) => setActiveTab(id as any)}
            />
          </div>

          <form
            onSubmit={handlePromptSubmit}
            className="studio-card p-3 hover:border-indigo-300/80 focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/10 dark:focus-within:border-indigo-400"
          >
            <textarea
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handlePromptSubmit(e);
                }
              }}
              placeholder={`Ask anything with ${selectedModel.name}... (Enter to send, Shift+Enter for new line)`}
              rows={3}
              className="w-full resize-none bg-transparent p-2 text-sm text-[#172554] placeholder-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder-slate-500"
            />

            <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => addToast('File upload picker triggered. Ready for PDF, TXT, or Code.', 'info')}
                  className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  title="Attach Document or Image"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Attach</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEnableWebSearch(!enableWebSearch);
                    addToast(`Web Search ${!enableWebSearch ? 'enabled' : 'disabled'} for this prompt.`, 'info');
                  }}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    enableWebSearch
                      ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Web Search</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEnableCodeRunner(!enableCodeRunner);
                    addToast(`Code Sandbox ${!enableCodeRunner ? 'enabled' : 'disabled'}.`, 'info');
                  }}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    enableCodeRunner
                      ? 'bg-emerald-50 text-emerald-700 font-semibold dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Code Runner</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <span className="font-semibold">{selectedModel.name}</span>
                  {executionMode === 'byok' && (
                    <>
                      <span>•</span>
                      <span>BYOK</span>
                    </>
                  )}
                </span>

                <button
                  type="submit"
                  disabled={!promptText.trim()}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
                    promptText.trim()
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/25 hover:bg-indigo-700 active:scale-95 dark:bg-indigo-500 dark:hover:bg-indigo-400'
                      : 'bg-slate-100 text-slate-300 cursor-not-allowed dark:bg-slate-800 dark:text-slate-600'
                  }`}
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* 3. Getting Started Paths */}
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3 dark:text-slate-400">
            Execution Paths
          </h2>
          <StaggerList className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StaggerItem>
              <div
                onClick={() => setCurrentView('api-keys')}
                className="studio-card studio-card-hover group h-full p-5 cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 mb-3.5 group-hover:scale-105 transition-transform dark:bg-blue-500/15 dark:text-blue-400">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold text-[#172554] mb-1.5 group-hover:text-indigo-600 transition-colors dark:text-white dark:group-hover:text-indigo-400">
                    1. Bring Your Own Key (BYOK)
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed mb-4 dark:text-slate-400">
                    Connect OpenAI, Claude, or Gemini keys directly. Pay your provider at cost with zero platform inference fees.
                  </p>
                </div>
                <div className="flex items-center text-xs font-semibold text-indigo-600 group-hover:translate-x-1 transition-transform dark:text-indigo-400">
                  Configure Keys <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </div>
              </div>
            </StaggerItem>

            <StaggerItem>
              <div
                onClick={() => {
                  setExecutionMode('platform_managed');
                  addToast('Switched to Admin-Managed Local models (Ollama).', 'info');
                  setCurrentView('explore');
                }}
                className="studio-card studio-card-hover group h-full p-5 cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600 mb-3.5 group-hover:scale-105 transition-transform dark:bg-purple-500/15 dark:text-purple-400">
                    <Server className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold text-[#172554] mb-1.5 group-hover:text-purple-600 transition-colors dark:text-white dark:group-hover:text-purple-400">
                    2. Private Local Models
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed mb-4 dark:text-slate-400">
                    Run Llama 3.3, DeepSeek R1, or Aura Ai hosted on your local Ollama cluster with zero external data egress.
                  </p>
                </div>
                <div className="flex items-center text-xs font-semibold text-purple-600 group-hover:translate-x-1 transition-transform dark:text-purple-400">
                  View Local Models <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </div>
              </div>
            </StaggerItem>

            <StaggerItem>
              <div
                onClick={() => setCurrentView('explore')}
                className="studio-card studio-card-hover group h-full p-5 cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 mb-3.5 group-hover:scale-105 transition-transform dark:bg-emerald-500/15 dark:text-emerald-400">
                    <Compass className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold text-[#172554] mb-1.5 group-hover:text-emerald-600 transition-colors dark:text-white dark:group-hover:text-emerald-400">
                    3. Explore Model Registry
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed mb-4 dark:text-slate-400">
                    Compare latency, context limits, coding benchmarks, and multimodal capabilities across every integrated engine.
                  </p>
                </div>
                <div className="flex items-center text-xs font-semibold text-emerald-600 group-hover:translate-x-1 transition-transform dark:text-emerald-400">
                  Explore Gallery <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </div>
              </div>
            </StaggerItem>
          </StaggerList>
        </section>

        {/* 4. Quick Access Tools */}
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3 dark:text-slate-400">
            Quick Access Studios
          </h2>
          <StaggerList className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5" staggerDelay={0.025}>
            {quickAccessItems.map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.id}>
                  <button
                    onClick={item.action}
                    className="studio-card studio-card-hover group flex w-full flex-col items-center justify-center p-3.5 text-center active:scale-[0.98]"
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border ${item.color} mb-2 group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-700 group-hover:text-[#172554] leading-tight dark:text-slate-300 dark:group-hover:text-white">
                      {item.name}
                    </span>
                  </button>
                </StaggerItem>
              );
            })}
          </StaggerList>
        </section>

        {/* 5. Popular Prompts */}
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3 dark:text-slate-400">
            Starter Templates
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredPrompts.map((p, idx) => (
              <motion.div
                key={p.title}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.2 }}
                onClick={() => startNewChat(p.prompt)}
                className="studio-card studio-card-hover group flex flex-col justify-between p-4 text-left cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h4 className="text-xs font-bold text-[#172554] group-hover:text-indigo-600 transition-colors dark:text-white dark:group-hover:text-indigo-400">
                      {p.title}
                    </h4>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 uppercase dark:bg-slate-800 dark:text-slate-400">
                      {p.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-2 dark:text-slate-400">{p.desc}</p>
                </div>
                <div className="mt-3 flex items-center text-[11px] font-semibold text-indigo-600 group-hover:translate-x-1 transition-transform dark:text-indigo-400">
                  Launch in Chat <ArrowRight className="h-3 w-3 ml-1" />
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
