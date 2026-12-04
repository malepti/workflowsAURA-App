import React, { useState } from 'react';
import {
  Compass,
  Search,
  Check,
  Server,
  Code2,
  Brain,
  Globe,
  Radio,
  Lock,
  Key,
  Eye
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AIModel } from '../../types';
import {
  AnimatedTabs,
  StaggerList,
  StaggerItem,
  StatusPulse
} from '../ui/MotionPrimitives';

export const ExploreModelsView: React.FC = () => {
  const {
    user,
    models,
    selectedModel,
    setSelectedModel,
    setExecutionMode,
    setCurrentView,
    addToast
  } = useApp();

  const [search, setSearch] = useState('');
  const [filterScope, setFilterScope] = useState<'live_only' | 'all'>('live_only');
  const [filterType, setFilterType] = useState<'all' | 'local' | 'cloud' | 'coding' | 'reasoning'>('all');

  const filteredModels = models.filter((m) => {
    if (filterScope === 'live_only' && !m.isLive) return false;

    const matchesSearch =
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.providerName.toLowerCase().includes(search.toLowerCase()) ||
      m.description.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'local') return m.isLocal;
    if (filterType === 'cloud') return !m.isLocal;
    if (filterType === 'coding') return m.capabilities.code;
    if (filterType === 'reasoning') return m.capabilities.reasoning;

    return true;
  });

  const liveModelsCount = models.filter((m) => m.isLive).length;

  const handleSelectModel = (model: AIModel) => {
    if (!model.isLive) {
      addToast(`${model.name} requires an API key. Redirecting to API Key Manager...`, 'warning');
      setCurrentView('api-keys');
      return;
    }

    setSelectedModel(model);
    if (model.isLocal) {
      setExecutionMode('platform_managed');
      addToast(`Selected ${model.name} via local Ollama cluster (0-Cost local inference).`, 'info');
    } else {
      addToast(`Selected ${model.name} (Live Cloud API).`, 'info');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Clean Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs mb-1 dark:text-indigo-400">
              <Compass className="h-4 w-4" />
              <span>Model Registry</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172554] dark:text-white">
              Explore AI Models
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
              Compare cloud LLMs and private local Ollama models, then activate one for your workspace.
            </p>
          </div>

          <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white px-3 py-2 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <StatusPulse status="online" size="sm" />
            <span className="text-xs text-slate-500 dark:text-slate-400">Active:</span>
            <span className="font-bold text-xs text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg dark:bg-indigo-500/15 dark:text-indigo-300">
              {selectedModel.name}
            </span>
            <button
              onClick={() => setCurrentView('chat')}
              className="studio-btn-primary py-1.5 px-3"
            >
              Chat Now
            </button>
          </div>
        </div>

        {/* Scope Bar */}
        <div className="studio-card flex flex-wrap items-center justify-between gap-3 p-3">
          <AnimatedTabs
            layoutId="explore-scope"
            tabs={[
              {
                id: 'live_only',
                label: 'Live & Ready',
                badge: liveModelsCount,
                icon: <StatusPulse status="online" size="sm" />
              },
              {
                id: 'all',
                label: 'Full Catalog',
                badge: models.length
              }
            ]}
            activeTab={filterScope}
            onChange={(id) => setFilterScope(id as 'live_only' | 'all')}
          />

          <p className="text-[11px] text-slate-500 px-2 dark:text-slate-400">
            {filterScope === 'live_only'
              ? 'Showing models connected to live API keys or local Ollama.'
              : 'Showing full catalog. Models without a live key require BYOK setup.'}
          </p>
        </div>

        {/* Search & Category Filters */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by model name, provider, or capability..."
              className="studio-input w-full py-2 pl-10 pr-4 text-xs"
            />
          </div>

          <div className="overflow-x-auto pb-1 md:pb-0">
            <AnimatedTabs
              layoutId="explore-type"
              size="sm"
              tabs={[
                { id: 'all', label: 'All' },
                { id: 'local', label: 'Ollama Local' },
                { id: 'cloud', label: 'Cloud' },
                { id: 'coding', label: 'Code' },
                { id: 'reasoning', label: 'Reasoning' }
              ]}
              activeTab={filterType}
              onChange={(id) => setFilterType(id as any)}
            />
          </div>
        </div>

        {/* Models Grid */}
        <StaggerList className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredModels.map((model) => {
            const isSelected = selectedModel.id === model.id;
            const isUserPlanAllowed = model.allowedPlans.includes(user.plan);

            return (
              <StaggerItem key={model.id}>
                <div
                  className={`studio-card studio-card-hover h-full p-5 flex flex-col justify-between ${
                    isSelected
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:ring-indigo-400/25'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <StatusPulse status={model.isOnline ? 'online' : 'offline'} size="sm" />
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {model.providerName}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {model.badge && (
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                            {model.badge}
                          </span>
                        )}
                        {model.isLocal ? (
                          <span className="flex items-center gap-1 rounded-md bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700 dark:bg-purple-500/15 dark:text-purple-300">
                            <Server className="h-3 w-3" /> Local
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                            <Radio className="h-3 w-3" /> Cloud
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-[#172554] mb-1 dark:text-white">{model.name}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed mb-4 min-h-[36px] dark:text-slate-400">
                      {model.description}
                    </p>

                    <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
                      <div className="studio-surface p-2.5">
                        <span className="text-[10px] text-slate-400 block dark:text-slate-500">Context</span>
                        <span className="text-slate-800 font-semibold tabular-nums dark:text-slate-200">
                          {model.contextWindow}
                        </span>
                      </div>
                      <div className="studio-surface p-2.5">
                        <span className="text-[10px] text-slate-400 block dark:text-slate-500">Latency</span>
                        <span className="text-slate-800 font-semibold tabular-nums dark:text-slate-200">
                          ~{model.latencyMs}ms
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {model.capabilities.code && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <Code2 className="h-3 w-3" /> Code
                        </span>
                      )}
                      {model.capabilities.reasoning && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-medium text-purple-700 dark:bg-purple-500/15 dark:text-purple-300">
                          <Brain className="h-3 w-3" /> Reasoning
                        </span>
                      )}
                      {model.capabilities.vision && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-pink-50 px-2 py-0.5 text-[10px] font-medium text-pink-700 dark:bg-pink-500/15 dark:text-pink-300">
                          <Eye className="h-3 w-3" /> Vision
                        </span>
                      )}
                      {model.capabilities.webSearch && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                          <Globe className="h-3 w-3" /> Web
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between dark:border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-400 block dark:text-slate-500">Platform Cost</span>
                      <span className="text-xs font-bold text-[#172554] tabular-nums dark:text-slate-200">
                        {model.creditsPerRequest} credits / req
                      </span>
                    </div>

                    {!model.isLive ? (
                      <button
                        onClick={() => {
                          addToast(`Configure your API key to activate ${model.name}.`, 'info');
                          setCurrentView('api-keys');
                        }}
                        className="studio-btn-secondary py-1.5 px-3"
                      >
                        <Key className="h-3 w-3 text-indigo-500" />
                        <span>Connect Key</span>
                      </button>
                    ) : isUserPlanAllowed ? (
                      <button
                        onClick={() => handleSelectModel(model)}
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-600 text-white shadow-sm flex items-center gap-1 dark:bg-emerald-500'
                            : 'studio-btn-primary py-1.5 px-3.5'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Selected
                          </>
                        ) : (
                          'Select Model'
                        )}
                      </button>
                    ) : (
                      <button
                        onClick={() => setCurrentView('subscription')}
                        className="flex items-center gap-1 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300"
                      >
                        <Lock className="h-3 w-3" /> Upgrade
                      </button>
                    )}
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerList>
      </div>
    </div>
  );
};
