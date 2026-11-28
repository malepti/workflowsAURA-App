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
      className={`flex flex-col bg-slate-50 transition-all ${
        isFullscreen
          ? 'fixed inset-0 z-50 p-2 bg-slate-900'
          : 'flex-1 h-full min-h-0 w-full p-2.5 sm:p-3 overflow-hidden flex flex-col gap-2.5'
      }`}
    >
      {/* Studio Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-sm shadow-indigo-100 shrink-0">
            <Presentation className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                AI Slide & Doc Studio
              </h1>
              <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
                AURAai Microservice
              </span>
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                User: {user?.name || 'Venkatesh'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Autonomous presentation & document engine • Synced with <span className="font-semibold text-indigo-600">{selectedModel.name}</span>
            </p>
          </div>
        </div>

        {/* Action Controls & Model Switcher */}
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          {/* View Switcher: Create Deck vs My Presentations */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                if (currentTab !== 'create') {
                  setCurrentTab('create');
                  setIsIframeLoading(true);
                  setIframeKey(k => k + 1);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentTab === 'create'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>+ Create Deck</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentTab !== 'dashboard') {
                  setCurrentTab('dashboard');
                  setIsIframeLoading(true);
                  setIframeKey(k => k + 1);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                currentTab === 'dashboard'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>My Presentations</span>
            </button>
          </div>

          {/* Active Model Pill */}
          <div
            onClick={() => setShowModelPicker(true)}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition-all"
            title="Click to switch active generation model"
          >
            <Cpu className="w-3.5 h-3.5 text-indigo-600" />
            <span className="text-slate-500">Active Model:</span>
            <span className="text-slate-800 font-bold">{selectedModel.name}</span>
            <span className="text-[10px] text-indigo-600 underline font-bold">Switch</span>
          </div>

          {/* Microservice Health Pill */}
          <div
            onClick={checkStatus}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
              status.status === 'online'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : status.status === 'checking'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
            title="Click to refresh telemetry"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                status.status === 'online'
                  ? 'bg-emerald-500 animate-pulse'
                  : status.status === 'checking'
                  ? 'bg-amber-500 animate-spin'
                  : 'bg-rose-500'
              }`}
            />
            <span>
              {status.status === 'online'
                ? 'Studio Engine Online'
                : status.status === 'checking'
                ? 'Connecting...'
                : 'Engine Offline'}
            </span>
          </div>

          {/* Reload Studio */}
          <button
            onClick={handleReload}
            className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 rounded-xl transition-all cursor-pointer"
            title="Reload Studio"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen</span>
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

      {/* Main Studio Work Area: 100% Full Width & Height */}
      <div
        className={`bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs relative flex flex-col ${
          isFullscreen
            ? 'flex-1 h-[calc(100vh-75px)]'
            : 'flex-1 min-h-0 w-full h-full'
        }`}
      >
        {/* Loading Overlay */}
        {isIframeLoading && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-2xs z-10 flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-sm font-bold text-slate-800">
                {currentTab === 'create' ? 'Loading AI Slide & Doc Studio...' : 'Loading Your Presentations...'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Connecting to slide microservice with {selectedModel.name}
              </p>
            </div>
          </div>
        )}

        {/* Offline Fallback */}
        {status.status === 'offline' && (
          <div className="absolute top-4 left-4 right-4 z-20 bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <div>
                <p className="text-xs font-bold text-rose-800">
                  Slide Studio engine is currently starting up...
                </p>
                <p className="text-[11px] text-rose-600">
                  Click 'Retry Connection' below to reload once initialized.
                </p>
              </div>
            </div>
            <button
              onClick={handleReload}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg transition-all"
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
          className="w-full h-full border-0 flex-1"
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
      {showModelPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 max-w-md w-full shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">Select Active Generation Model</h3>
              </div>
              <button
                onClick={() => setShowModelPicker(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Pick any model from Explore Models. The Slide Studio will automatically use this model without asking for API keys.
            </p>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {models.map((m) => (
                <div
                  key={m.id}
                  onClick={() => handleSelectModel(m)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                    selectedModel.id === m.id
                      ? 'border-indigo-600 bg-indigo-50/50 font-semibold'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div>
                    <p className="font-bold text-slate-800">{m.name}</p>
                    <p className="text-[10px] text-slate-400 capitalize">{m.provider} {m.isLocal ? '• Local Ollama' : '• Cloud Inference'}</p>
                  </div>
                  {selectedModel.id === m.id && <Check className="w-4 h-4 text-indigo-600" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PresentationStudioView;
