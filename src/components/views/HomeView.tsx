import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  FileText,
  GitFork,
  Globe,
  KeyRound,
  Network,
  Paperclip,
  Presentation,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MessageAttachment } from '../../types';
import { AnimatedDropdown } from '../ui/MotionPrimitives';
import { AuraLogo } from '../ui/AuraLogo';

const STARTER_PROMPTS = [
  {
    title: 'Summarize & review a PDF',
    subtitle: 'Upload a report, resume, or spec for grounded Q&A',
    action: 'doc-analysis' as const,
  },
  {
    title: 'Design an API architecture',
    subtitle: 'Compare FastAPI, auth flows, and scaling trade-offs',
    prompt: 'Help me design a clean FastAPI + PostgreSQL + Redis authentication and rate-limiting architecture.',
  },
  {
    title: 'Debug or refactor code',
    subtitle: 'Paste a function or error to get a clean fix',
    prompt: 'Review my code for edge cases, performance bottlenecks, and cleaner structure.',
  },
  {
    title: 'Draft an executive slide deck',
    subtitle: 'Turn notes or metrics into a structured presentation',
    action: 'presentation-studio' as const,
  },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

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
    addToast,
    plugins,
  } = useApp();

  const [promptText, setPromptText] = useState('');
  const [enableWebSearch, setEnableWebSearch] = useState(false);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);

  const modelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const kbPluginEnabled = plugins.some((p) => p.id === 'plug_knowledge_graph' && p.isEnabled);
  const firstName = (user?.name || 'there').split(' ')[0];

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 15 * 1024 * 1024) {
      addToast('File exceeds 15MB limit.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setAttachments((prev) => [
        ...prev,
        {
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          dataUrl,
          previewUrl: file.type.startsWith('image/') ? dataUrl : undefined,
        },
      ]);
      addToast(`Attached "${file.name}"`, 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim() && attachments.length === 0) return;
    const text = promptText.trim() || `Please analyze the attached file (${attachments.map((a) => a.name).join(', ')}).`;
    startNewChat(text, attachments.length > 0 ? attachments : undefined);
    setPromptText('');
    setAttachments([]);
  };

  const quickStudios = [
    { label: 'Analyze Document', icon: FileText, view: 'doc-analysis' as const },
    { label: 'Create Slides', icon: Presentation, view: 'presentation-studio' as const },
    { label: 'Build Workflow', icon: GitFork, view: 'workflows' as const },
    { label: 'Review Code', icon: ShieldAlert, view: 'code-review' as const },
    ...(kbPluginEnabled
      ? [{ label: 'Knowledge Base', icon: Network, view: 'knowledge-base' as const }]
      : []),
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] px-4 py-6 sm:px-6 sm:py-10 dark:bg-[#090E1A] flex flex-col">
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="my-auto mx-auto w-full max-w-3xl space-y-6 sm:space-y-7">
        {/* Calm Human Greeting */}
        <div className="text-center space-y-2">
          <AuraLogo size={56} animated className="mx-auto" />
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            What would you like to work on today?
          </p>
        </div>

        {/* All-in-One Focused Composer */}
        <form
          onSubmit={handlePromptSubmit}
          className="rounded-2xl border border-[#BFDBFE] bg-white p-3 sm:p-3.5 shadow-[0_4px_24px_-4px_rgba(37,99,235,0.10)] transition-all focus-within:border-[#2563EB] focus-within:ring-4 focus-within:ring-[#2563EB]/12 dark:border-slate-800 dark:bg-slate-900 dark:focus-within:border-blue-500"
        >
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-1.5 pb-2">
              {attachments.map((att, idx) => (
                <span
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileText className="h-3 w-3 text-blue-500" />
                  <span className="max-w-[160px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <textarea
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handlePromptSubmit(e);
              }
            }}
            placeholder={`Ask ${selectedModel.name} anything...`}
            rows={3}
            className="w-full resize-none bg-transparent px-2 py-1.5 text-sm text-[#0F172A] placeholder-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder-slate-500"
          />

          <div className="mt-2 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 dark:border-slate-800">
            {/* Left Controls: Attach, Web Search, Model, Billing Mode */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer dark:text-slate-300 dark:hover:bg-slate-800"
                title="Attach file or image"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Attach</span>
              </button>

              <button
                type="button"
                onClick={() => setEnableWebSearch((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  enableWebSearch
                    ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
                title="Include live web search"
              >
                <Globe className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Web</span>
              </button>

              {/* Inline Model Selector */}
              <div className="relative" ref={modelRef}>
                <button
                  type="button"
                  onClick={() => setModelDropdownOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      selectedModel.isLocal ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span className="max-w-[130px] truncate">{selectedModel.name}</span>
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                <AnimatedDropdown
                  isOpen={modelDropdownOpen}
                  className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl z-50 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="max-h-60 overflow-y-auto space-y-0.5">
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
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                            selectedModel.id === m.id
                              ? 'bg-blue-50 font-semibold text-blue-900 dark:bg-blue-500/15 dark:text-blue-200'
                              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 text-left">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                m.isLocal ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                            <span className="truncate">{m.name}</span>
                          </div>
                          {selectedModel.id === m.id && (
                            <Check className="h-3.5 w-3.5 text-blue-600 shrink-0 dark:text-blue-400" />
                          )}
                        </button>
                      ))}
                  </div>
                </AnimatedDropdown>
              </div>

              {/* 1-Click BYOK / Credits Toggle */}
              <button
                type="button"
                onClick={() => setExecutionMode(executionMode === 'byok' ? 'platform_managed' : 'byok')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Click to switch between your API key and platform credits"
              >
                <KeyRound className="h-3 w-3 text-slate-400" />
                <span>{executionMode === 'byok' ? 'My Key' : 'Credits'}</span>
              </button>
            </div>

            {/* Send Button */}
            <button
              type="submit"
              disabled={!promptText.trim() && attachments.length === 0}
              className={`flex h-8.5 w-8.5 items-center justify-center rounded-xl transition-all cursor-pointer ${
                promptText.trim() || attachments.length > 0
                  ? 'bg-[#2563EB] text-white shadow-sm shadow-blue-600/25 hover:bg-[#1D4ED8] active:scale-95 dark:bg-blue-500 dark:hover:bg-blue-400'
                  : 'bg-[#DBEAFE] text-[#2563EB]/60 cursor-not-allowed dark:bg-slate-800 dark:text-slate-600'
              }`}
              aria-label="Send prompt"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Direct 1-Click Studio Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {quickStudios.map((studio) => {
            const Icon = studio.icon;
            return (
              <button
                key={studio.view}
                type="button"
                onClick={() => setCurrentView(studio.view)}
                className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE]/80 bg-[#EFF6FF]/70 px-3.5 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#2563EB]/60 hover:text-[#2563EB] hover:bg-[#DBEAFE]/70 transition-all cursor-pointer dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40"
              >
                <Icon className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                <span>{studio.label}</span>
              </button>
            );
          })}
        </div>

        {/* Quiet 1-Click Starters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STARTER_PROMPTS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => {
                if ('action' in item && item.action) {
                  setCurrentView(item.action);
                } else if ('prompt' in item && item.prompt) {
                  startNewChat(item.prompt);
                }
              }}
              className="rounded-xl border border-[#E2E8F0]/90 bg-white/90 px-4 py-3 text-left hover:border-[#2563EB]/50 hover:bg-[#EFF6FF]/40 transition-all cursor-pointer dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-blue-500/40 dark:hover:bg-slate-900"
            >
              <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">{item.title}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 dark:text-slate-400">{item.subtitle}</div>
            </button>
          ))}
        </div>

        {/* Subtle Secondary Footer Links */}
        <div className="text-center text-[11px] text-slate-400 dark:text-slate-500">
          Need to configure providers?{' '}
          <button
            type="button"
            onClick={() => setCurrentView('api-keys')}
            className="text-slate-600 hover:text-blue-600 underline underline-offset-2 cursor-pointer dark:text-slate-300 dark:hover:text-blue-400"
          >
            Manage API Keys
          </button>
          {' · '}
          <button
            type="button"
            onClick={() => setCurrentView('explore')}
            className="text-slate-600 hover:text-blue-600 underline underline-offset-2 cursor-pointer dark:text-slate-300 dark:hover:text-blue-400"
          >
            Explore Models
          </button>
        </div>
      </div>
    </div>
  );
};
