import React, { useState, useEffect, useRef } from 'react';
import {
  Presentation,
  Cpu,
  RefreshCw,
  Maximize2,
  Minimize2,
  Check,
  X,
  AlertCircle,
  Sparkles,
  FolderOpen
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getApiBase } from '../../lib/apiConfig';
import { motion, AnimatePresence } from 'motion/react';
import { AnimatedTabs, StatusPulse, springTransition } from '../ui/MotionPrimitives';
import { AuraLogo } from '../ui/AuraLogo';

const API_BASE = getApiBase();
const PRESENTON_UPLOAD_URL = 'http://localhost:3001/upload';
const PRESENTON_DASHBOARD_URL = 'http://localhost:3001/dashboard';

interface StudioStatus {
  status: 'online' | 'degraded' | 'offline' | 'checking';
  fastapi_online?: boolean;
  nextjs_online?: boolean;
}

export const PresentationStudioView: React.FC = () => {
  const { user, selectedModel, models, setSelectedModel, addToast, deductCredits } = useApp();
  const [status, setStatus] = useState<StudioStatus>({ status: 'checking' });
  const [currentTab, setCurrentTab] = useState<'create' | 'dashboard'>('create');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [isIframeLoading, setIsIframeLoading] = useState(true);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Track billed token signatures to avoid duplicate deductions
  const billedTokensRef = useRef<Set<string>>(new Set());

  // Listen for real-time token metrics broadcast from Presenton slide microservice
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || event.data.type !== 'AURA_SLIDE_TOKEN_USAGE') return;

      const {
        input_tokens = 0,
        output_tokens = 0,
        thinking_tokens = 0,
        total_tokens = 0,
        model = selectedModel.name,
        presentation_id = 'deck',
        estimated = false,
      } = event.data;

      const inTokens = Math.max(0, Number(input_tokens) || 0);
      const outTokens = Math.max(0, Number(output_tokens) || 0);
      const thinkTokens = Math.max(0, Number(thinking_tokens) || 0);
      const sumTokens = Number(total_tokens) || (inTokens + outTokens);

      if (sumTokens <= 0) return;

      // Unique billing key for this deck and token snapshot
      const billingKey = `slide_bill_${presentation_id}_${inTokens}_${outTokens}`;
      if (billedTokensRef.current.has(billingKey) || sessionStorage.getItem(billingKey)) {
        return;
      }

      // Calculate cost based on input and output tokens:
      // - Input tokens: 100 credits per 1M tokens ($0.10/M tokens equivalent)
      // - Output tokens: 300 credits per 1M tokens ($0.30/M tokens equivalent)
      // - Thinking tokens: 150 credits per 1M tokens
      const inCost = (inTokens / 1_000_000) * 100;
      const outCost = (outTokens / 1_000_000) * 300;
      const thinkCost = thinkTokens > 0 ? (thinkTokens / 1_000_000) * 150 : 0;
      const calculated = inCost + outCost + thinkCost;
      const creditsCost = parseFloat(
        Math.max(0.01, calculated > 0 ? calculated : (sumTokens / 1_000_000) * 250).toFixed(4)
      );

      billedTokensRef.current.add(billingKey);
      sessionStorage.setItem(billingKey, 'true');

      const success = deductCredits(
        creditsCost,
        `Slide Studio Generation: ${selectedModel.name} (${inTokens.toLocaleString()} In, ${outTokens.toLocaleString()} Out tokens)`,
        selectedModel.id,
        true
      );

      if (success) {
        addToast(
          `💳 Billed ${creditsCost} credits (${inTokens.toLocaleString()} in / ${outTokens.toLocaleString()} out tokens)`,
          'success'
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [selectedModel, deductCredits, addToast]);

  // Synchronize the selected model from Explore Models into Presenton
  const syncModelToPresenton = async (model = selectedModel) => {
    try {
      await fetch(`${API_BASE}/api/v1/presentation/sync-model`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model_id: model.id,
          model_name: model.name,
          provider: model.provider,
          is_local: !!model.isLocal,
          user_email: user?.email || 'Venkatesh'
        })
      });
    } catch {
      // Best effort background sync
    }
  };

  // Check connectivity to Presenton microservices
  const checkStatus = async () => {
    setStatus(prev => ({ ...prev, status: 'checking' }));
    try {
      const res = await fetch(`${API_BASE}/api/v1/presentation/status`);
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      } else {
        setStatus({ status: 'offline', fastapi_online: false, nextjs_online: false });
      }
    } catch {
      setStatus({ status: 'offline', fastapi_online: false, nextjs_online: false });
    }
  };

  useEffect(() => {
    syncModelToPresenton();
    checkStatus();
    const interval = setInterval(checkStatus, 25000);
    return () => clearInterval(interval);
  }, [selectedModel]);

  const handleReload = () => {
    setIsIframeLoading(true);
    setIframeKey(k => k + 1);
    syncModelToPresenton();
    checkStatus();
    addToast('Reloading Slide Studio...', 'info');
  };

  const handleSelectModel = (model: typeof selectedModel) => {
    setSelectedModel(model);
    setShowModelPicker(false);
    syncModelToPresenton(model);
    addToast(`Active generation engine switched to ${model.name}`, 'success');
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col min-w-0 bg-[#F8FAFC] dark:bg-[#090E1A] transition-colors ${
        isFullscreen
          ? 'fixed inset-0 z-50 p-2 bg-slate-900'
          : 'flex-1 h-full min-h-[380px] w-full p-2.5 sm:p-4 overflow-hidden flex flex-col gap-3'
      }`}
    >
      {/* Clean Studio Header Bar */}
      <div className="studio-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 dark:bg-blue-500/15 dark:border-blue-500/25 dark:text-blue-400">
            <Presentation className="w-4.5 h-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-[#0F172A] tracking-tight dark:text-white">
                AI Slide & Doc Studio
              </h1>
              <span
                onClick={checkStatus}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                  status.status === 'online'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : status.status === 'checking'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                }`}
                title="Click to refresh engine status"
              >
                <StatusPulse
                  status={status.status === 'online' ? 'online' : status.status === 'checking' ? 'busy' : 'offline'}
                  size="sm"
                />
                <span>
                  {status.status === 'online'
                    ? 'Engine Online'
                    : status.status === 'checking'
                    ? 'Connecting'
                    : 'Offline'}
                </span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Autonomous presentation & document builder • {selectedModel.name}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <AnimatedTabs
            layoutId="presenton-tabs"
            size="sm"
            tabs={[
              { id: 'create', label: 'Create Deck', icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: 'dashboard', label: 'My Presentations', icon: <FolderOpen className="w-3.5 h-3.5" /> }
            ]}
            activeTab={currentTab}
            onChange={(id) => {
              if (id !== currentTab) {
                setCurrentTab(id as 'create' | 'dashboard');
                setIsIframeLoading(true);
                setIframeKey(k => k + 1);
              }
            }}
          />

          <button
            type="button"
            onClick={() => setShowModelPicker(true)}
            className="studio-btn-secondary py-1.5 px-3"
            title="Switch active generation model"
          >
            <Cpu className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="max-w-[120px] truncate">{selectedModel.name}</span>
          </button>

          <button
            onClick={handleReload}
            className="studio-btn-secondary p-2"
            title="Reload Studio"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="studio-btn-primary py-1.5 px-3"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Studio Work Area */}
      <div
        className={`studio-card overflow-hidden relative flex flex-col ${
          isFullscreen
            ? 'flex-1 h-[calc(100vh-75px)]'
            : 'flex-1 min-h-0 w-full h-full'
        }`}
      >
        {/* Loading Overlay */}
        {isIframeLoading && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-xs z-10 flex flex-col items-center justify-center select-none py-6 px-4 dark:bg-slate-950/95">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-28 h-28 rounded-full bg-gradient-to-tr from-blue-500/25 via-rose-500/20 to-blue-400/20 blur-2xl animate-pulse pointer-events-none" />
              <div className="relative w-20 h-20 rounded-full border-2 border-transparent border-t-[#2563EB] border-r-[#F43F5E] animate-spin [animation-duration:2.5s] flex items-center justify-center">
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#2563EB] shadow-[0_0_8px_#3b82f6]" />
              </div>
              <div className="absolute w-14 h-14 rounded-full border-2 border-dashed border-rose-400/55 border-b-[#3B82F6] animate-spin [animation-duration:4s] [animation-direction:reverse] flex items-center justify-center">
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#F43F5E] shadow-[0_0_6px_#fb7185]" />
              </div>
              <div className="absolute flex items-center justify-center">
                <AuraLogo size={42} animated />
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center gap-1.5 text-center">
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-black tracking-wider bg-gradient-to-r from-[#1E3A8A] via-[#2563EB] to-[#F43F5E] dark:from-white dark:via-blue-300 dark:to-rose-400 bg-clip-text text-transparent">
                  AuraAI
                </span>
                <span className="text-xs font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#DBEAFE] text-[#2563EB] border border-[#BFDBFE] tracking-wider dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800">
                  SLIDE STUDIO
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>
                  {currentTab === 'create'
                    ? `Connecting Slide Studio (${selectedModel.name})`
                    : 'Loading Your Presentations'}
                </span>
                <span className="inline-flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F43F5E] animate-bounce [animation-delay:300ms]" />
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Offline Fallback */}
        {status.status === 'offline' && (
          <div className="absolute top-4 left-4 right-4 z-20 bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-4 shadow-sm dark:bg-rose-950/90 dark:border-rose-500/30">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 dark:text-rose-400" />
              <div>
                <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                  Slide Studio engine is currently offline or starting up
                </p>
                <p className="text-[11px] text-rose-600 dark:text-rose-300">
                  Click Retry Connection to reconnect once initialized.
                </p>
              </div>
            </div>
            <button
              onClick={handleReload}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition-all"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Embedded Studio */}
        <iframe
          key={iframeKey}
          src={currentTab === 'create' ? PRESENTON_UPLOAD_URL : PRESENTON_DASHBOARD_URL}
          title="AuraAI Slide & Doc Studio"
          className="w-full h-full border-0 flex-1 bg-white"
          onLoad={() => {
            setIsIframeLoading(false);
            try {
              const iframe = containerRef.current?.querySelector('iframe');
              if (iframe && iframe.contentDocument) {
                const style = iframe.contentDocument.createElement('style');
                style.textContent = 'nextjs-portal, [data-nextjs-dialog-overlay], [data-nextjs-toast-wrapper], [data-nextjs-portal], #nextjs-dev-overlay { display: none !important; opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }';
                iframe.contentDocument.head.appendChild(style);
              }
            } catch {
              // Best effort style suppression
            }
          }}
          allow="clipboard-write; clipboard-read; download; fullscreen"
        />
      </div>

      {/* Model Switcher Dialog */}
      <AnimatePresence>
      {showModelPicker && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setShowModelPicker(false)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 dark:bg-black/70"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={springTransition}
            onClick={(e) => e.stopPropagation()}
            className="studio-card p-5 max-w-md w-full shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4.5 h-4.5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-[#0F172A] text-sm dark:text-white">Select Generation Model</h3>
              </div>
              <button
                onClick={() => setShowModelPicker(false)}
                className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-500 dark:hover:bg-slate-800 dark:text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick a model for Slide & Doc generation.
            </p>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {models.map((m) => (
                <div
                  key={m.id}
                  onClick={() => handleSelectModel(m)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                    selectedModel.id === m.id
                      ? 'border-blue-500 bg-blue-50/60 font-semibold dark:bg-blue-500/15 dark:border-blue-400'
                      : 'border-[#E2E8F0] hover:border-slate-300 bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-100">{m.name}</p>
                    <p className="text-[10px] text-slate-400 capitalize dark:text-slate-500">
                      {m.provider} {m.isLocal ? '• Local Ollama' : '• Cloud Inference'}
                    </p>
                  </div>
                  {selectedModel.id === m.id && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};

export default PresentationStudioView;
