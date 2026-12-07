import React, { useState } from 'react';
import {
  Boxes,
  Search,
  Globe,
  FileText,
  Terminal,
  Sparkles,
  HardDrive,
  Calendar,
  Database,
  BookOpen,
  GitBranch,
  Ticket,
  MessageSquare,
  Radar,
  KeyRound,
  Settings,
  Unplug,
  Loader2,
  MapPin,
  Network
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getApiBase } from '../../lib/apiConfig';
import { PluginItem } from '../../types';
import { AnimatedTabs, AnimatedModal, StaggerList, StaggerItem, StatusPulse } from '../ui/MotionPrimitives';

interface ConfigModalMeta {
  providers: string[];
  endpointLabel: string;
  endpointPlaceholder: string;
  keyLabel: string;
  keyPlaceholder: string;
  collectionLabel?: string;
  collectionPlaceholder?: string;
  extraLabel?: string;
  extraPlaceholder?: string;
}

const PLUGIN_FIELD_META: Record<string, ConfigModalMeta> = {
  plug_image: {
    providers: ['openrouter', 'openai', 'gemini', 'together', 'stability', 'huggingface', 'custom'],
    endpointLabel: 'Custom API Base URL (optional)',
    endpointPlaceholder: 'Leave blank for default (or custom OpenAI-compatible base URL)',
    keyLabel: 'Image Generation API Key',
    keyPlaceholder: 'sk-or-..., sk-..., AIza..., hf_..., or provider API key',
    collectionLabel: 'Selected Image Model',
    collectionPlaceholder: 'Click "Fetch Models for Key" to load models or type model ID',
  },
  plug_vectordb: {
    providers: ['qdrant', 'pinecone', 'pgvector'],
    endpointLabel: 'Cluster Endpoint URL / PostgreSQL URI',
    endpointPlaceholder: 'https://cluster.qdrant.io:6333, Pinecone host, or postgresql://user:pass@host:5432/db (blank = platform PG)',
    keyLabel: 'Vector DB API Access Key',
    keyPlaceholder: 'Paste Qdrant / Pinecone API key (optional for PostgreSQL pgvector URI)',
    collectionLabel: 'Collection / Namespace / Table',
    collectionPlaceholder: 'aura_documents (or rag_document_chunks for pgvector)',
  },
  plug_notion: {
    providers: ['notion', 'confluence'],
    endpointLabel: 'Workspace / Base URL (Confluence only)',
    endpointPlaceholder: 'https://your-domain.atlassian.net (leave blank for Notion)',
    keyLabel: 'Integration Token / API Key',
    keyPlaceholder: 'secret_... (Notion) or Atlassian API Token',
    collectionLabel: 'Space Key / Filter Query (optional)',
    collectionPlaceholder: 'ENG or leave blank for recent pages',
    extraLabel: 'Atlassian Account Email (Confluence only)',
    extraPlaceholder: 'you@company.com',
  },
  plug_github: {
    providers: ['github', 'gitlab'],
    endpointLabel: 'Custom Enterprise Base URL (optional)',
    endpointPlaceholder: 'https://api.github.com (leave blank for GitHub Cloud)',
    keyLabel: 'Personal Access Token (PAT)',
    keyPlaceholder: 'ghp_... or glpat-...',
  },
  plug_jira: {
    providers: ['linear', 'jira'],
    endpointLabel: 'Workspace / GraphQL Endpoint URL',
    endpointPlaceholder: 'https://api.linear.app/graphql or https://your-org.atlassian.net',
    keyLabel: 'API Access Key / Token',
    keyPlaceholder: 'lin_api_... or Jira API Token',
    collectionLabel: 'Team ID / Project Key',
    collectionPlaceholder: 'ENG (Jira project key or Linear team UUID)',
    extraLabel: 'Atlassian Email (Jira only)',
    extraPlaceholder: 'dev@company.com',
  },
  plug_slack: {
    providers: ['slack', 'discord', 'teams'],
    endpointLabel: 'Incoming Webhook URL',
    endpointPlaceholder: 'https://hooks.slack.com/services/...',
    keyLabel: 'Bot Token (optional if using Webhook URL)',
    keyPlaceholder: 'xoxb-...',
    collectionLabel: 'Default Channel (Bot Token mode)',
    collectionPlaceholder: '#engineering',
  },
  plug_tavily: {
    providers: ['tavily', 'firecrawl'],
    endpointLabel: 'API Endpoint Override (optional)',
    endpointPlaceholder: 'https://api.tavily.com/search',
    keyLabel: 'Search API Access Key',
    keyPlaceholder: 'tvly-... or fc-...',
  },
};

export const PluginMarketplaceView: React.FC = () => {
  const { plugins, togglePlugin, configurePlugin, disconnectPlugin, authToken } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');

  const [configPluginItem, setConfigPluginItem] = useState<PluginItem | null>(null);
  const [provider, setProvider] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [collectionOrProject, setCollectionOrProject] = useState('');
  const [extra, setExtra] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<{ id: string; name: string }[]>([]);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [modelLookupStatus, setModelLookupStatus] = useState<string>('');

  const categories = ['All', 'Developer', 'Search', 'Data', 'Productivity', 'Creative'];

  const filteredPlugins = plugins.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase()) ||
      (p.whereUsed || '').toLowerCase().includes(search.toLowerCase());
    const matchesCat = category === 'All' || p.category === category;
    return matchesSearch && matchesCat;
  });

  const getPluginIcon = (name: string) => {
    switch (name) {
      case 'Globe':
        return Globe;
      case 'FileText':
        return FileText;
      case 'Terminal':
        return Terminal;
      case 'Sparkles':
        return Sparkles;
      case 'HardDrive':
        return HardDrive;
      case 'Calendar':
        return Calendar;
      case 'Database':
        return Database;
      case 'BookOpen':
        return BookOpen;
      case 'GitBranch':
        return GitBranch;
      case 'Ticket':
        return Ticket;
      case 'MessageSquare':
        return MessageSquare;
      case 'Radar':
        return Radar;
      case 'Network':
        return Network;
      default:
        return Boxes;
    }
  };

  const handleDiscoverImageModels = async (provOverride?: string, keyOverride?: string, urlOverride?: string) => {
    setIsFetchingModels(true);
    setModelLookupStatus('');
    try {
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      };
      const res = await fetch(`${getApiBase()}/api/v1/plugins/plug_image/models`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider: provOverride ?? provider,
          endpointUrl: urlOverride ?? endpointUrl,
          apiKey: keyOverride ?? apiKey,
        }),
      });
      const data = await res.json();
      const models: { id: string; name: string }[] = Array.isArray(data.models) ? data.models : [];
      setDiscoveredModels(models);
      setModelLookupStatus(data.message || (data.success ? `Found ${models.length} models.` : 'Unable to fetch models.'));
      if (models.length > 0 && !models.some((m) => m.id === collectionOrProject)) {
        setCollectionOrProject(models[0].id);
      }
    } catch (err: any) {
      setModelLookupStatus(err?.message || 'Failed to query provider models.');
    } finally {
      setIsFetchingModels(false);
    }
  };

  const openConfigModal = (plugin: PluginItem) => {
    const meta = PLUGIN_FIELD_META[plugin.id];
    const initProv = plugin.configSummary?.provider || meta?.providers?.[0] || '';
    const initEndpoint = plugin.configSummary?.endpointUrl || '';
    setConfigPluginItem(plugin);
    setProvider(initProv);
    setEndpointUrl(initEndpoint);
    setApiKey('');
    setCollectionOrProject(plugin.configSummary?.collectionOrProject || '');
    setExtra(plugin.configSummary?.extra || '');
    setDiscoveredModels([]);
    setModelLookupStatus('');
    if (plugin.id === 'plug_image' && plugin.status === 'connected') {
      handleDiscoverImageModels(initProv, '', initEndpoint);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configPluginItem) return;
    setIsSaving(true);
    const ok = await configurePlugin(configPluginItem.id, {
      provider,
      endpointUrl,
      apiKey,
      collectionOrProject,
      extra,
    });
    setIsSaving(false);
    if (ok) {
      setConfigPluginItem(null);
    }
  };

  const activeMeta = configPluginItem
    ? PLUGIN_FIELD_META[configPluginItem.id] || {
        providers: configPluginItem.providers || ['oauth'],
        endpointLabel: 'Endpoint / Workspace URL (optional)',
        endpointPlaceholder: 'https://...',
        keyLabel: 'API Access Key / OAuth Token',
        keyPlaceholder: 'Paste your access token',
      }
    : null;

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6 lg:p-8 dark:bg-[#090E1A]">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div>
          <div className="flex items-center gap-2 text-blue-600 font-semibold text-xs mb-1 dark:text-blue-400">
            <Boxes className="h-4 w-4" />
            <span>Tool Ecosystem &amp; External Integrations</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
            Plugin &amp; Tools Marketplace
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
            Connect external Vector DBs (Qdrant/Pinecone), Notion/Confluence wikis, GitHub, Jira, Slack, and Deep Search APIs directly into AuraAI features.
          </p>
        </div>

        {/* Search & Category Tabs */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plugins by name, capabilities, or where used..."
              className="studio-input w-full py-2 pl-10 pr-4 text-xs"
            />
          </div>

          <div className="overflow-x-auto pb-1 md:pb-0">
            <AnimatedTabs
              layoutId="plugins-cat-tabs"
              size="sm"
              tabs={categories.map((c) => ({ id: c, label: c }))}
              activeTab={category}
              onChange={setCategory}
            />
          </div>
        </div>

        {/* Plugins Grid */}
        <StaggerList className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPlugins.map((plugin) => {
            const Icon = getPluginIcon(plugin.iconName);

            return (
              <StaggerItem key={plugin.id}>
                <div className="studio-card studio-card-hover h-full p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">{plugin.name}</h3>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium dark:text-slate-500">
                            <span>{plugin.author}</span>
                            <span>•</span>
                            <span>{plugin.category}</span>
                          </div>
                        </div>
                      </div>

                      <div>
                        {plugin.isBuiltIn ? (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Built-in
                          </span>
                        ) : (
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                            External API
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed mb-3 min-h-[36px] dark:text-slate-400">
                      {plugin.description}
                    </p>

                    {plugin.whereUsed && (
                      <div className="flex items-center gap-1.5 text-[11px] text-blue-700 font-semibold mb-3 dark:text-blue-300">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>Used in: {plugin.whereUsed}</span>
                      </div>
                    )}

                    {plugin.configSummary?.keyMasked || plugin.configSummary?.endpointUrl ? (
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2 mb-3 text-[11px] text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-300">
                        <div className="font-semibold capitalize">
                          {plugin.configSummary.provider || 'Configured'} • {plugin.configSummary.collectionOrProject || 'Active'}
                        </div>
                        {plugin.configSummary.keyMasked && (
                          <div className="font-mono text-[10px] opacity-80 mt-0.5">
                            Key: {plugin.configSummary.keyMasked}
                          </div>
                        )}
                      </div>
                    ) : null}

                    <div className="studio-surface p-2.5 mb-4">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5 dark:text-slate-500">
                        Required Permissions
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {plugin.permissions.map((perm, pIdx) => (
                          <span
                            key={pIdx}
                            className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200/70 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between dark:border-slate-800">
                    <div className="flex items-center gap-2 text-xs">
                      <StatusPulse
                        status={plugin.status === 'connected' ? 'online' : plugin.status === 'needs_auth' ? 'busy' : 'offline'}
                        size="sm"
                      />
                      <span className="text-[11px] font-medium text-slate-500 capitalize dark:text-slate-400">
                        {plugin.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {!plugin.isBuiltIn && (
                        <button
                          onClick={() => openConfigModal(plugin)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                            plugin.status === 'connected'
                              ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                              : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300'
                          }`}
                        >
                          {plugin.status === 'connected' ? (
                            <>
                              <Settings className="h-3 w-3" />
                              Configure
                            </>
                          ) : (
                            <>
                              <KeyRound className="h-3 w-3" />
                              Connect Key
                            </>
                          )}
                        </button>
                      )}

                      <button
                        onClick={() => togglePlugin(plugin.id)}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                          plugin.isEnabled ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                        title={plugin.isEnabled ? 'Disable Plugin' : 'Enable Plugin'}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            plugin.isEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerList>

        {/* Plugin API Configuration Modal */}
        <AnimatedModal
          isOpen={Boolean(configPluginItem)}
          onClose={() => setConfigPluginItem(null)}
          maxWidth="max-w-lg"
        >
          {configPluginItem && activeMeta && (
            <div className="p-6">
              <div className="flex items-start justify-between mb-1">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                    Configure {configPluginItem.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Credentials are encrypted with AES-256-GCM before storage.
                    {configPluginItem.whereUsed ? ` Used in: ${configPluginItem.whereUsed}.` : ''}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveConfig} autoComplete="off" className="space-y-3.5 mt-4">
                {activeMeta.providers.length > 1 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                      Provider
                    </label>
                    <select
                      name="plugin_provider"
                      value={provider}
                      onChange={(e) => {
                        setProvider(e.target.value);
                        setDiscoveredModels([]);
                        setModelLookupStatus('');
                      }}
                      className="studio-input w-full px-3 py-2 text-xs font-semibold capitalize"
                    >
                      {activeMeta.providers.map((prov) => (
                        <option key={prov} value={prov}>
                          {prov}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                    {activeMeta.endpointLabel}
                  </label>
                  <input
                    type="text"
                    name="plugin_endpoint_url"
                    autoComplete="off"
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    placeholder={activeMeta.endpointPlaceholder}
                    className="studio-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                    {activeMeta.keyLabel}
                  </label>
                  <input
                    type="password"
                    name="plugin_api_secret"
                    autoComplete="new-password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      configPluginItem.configSummary?.keyMasked
                        ? `Saved (${configPluginItem.configSummary.keyMasked}) — leave blank to keep`
                        : activeMeta.keyPlaceholder
                    }
                    className="studio-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>

                {activeMeta.collectionLabel && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {activeMeta.collectionLabel}
                      </label>
                      {configPluginItem.id === 'plug_image' && (
                        <button
                          type="button"
                          disabled={isFetchingModels}
                          onClick={() => handleDiscoverImageModels()}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30"
                        >
                          {isFetchingModels && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>Fetch Models for Key</span>
                        </button>
                      )}
                    </div>

                    {configPluginItem.id === 'plug_image' && discoveredModels.length > 0 && (
                      <select
                        value={collectionOrProject}
                        onChange={(e) => setCollectionOrProject(e.target.value)}
                        className="studio-input w-full px-3 py-2 text-xs font-mono mb-2"
                      >
                        {discoveredModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.id})
                          </option>
                        ))}
                      </select>
                    )}

                    <input
                      type="text"
                      name="plugin_collection_name"
                      autoComplete="off"
                      value={collectionOrProject}
                      onChange={(e) => setCollectionOrProject(e.target.value)}
                      placeholder={activeMeta.collectionPlaceholder}
                      className="studio-input w-full px-3 py-2 text-xs font-mono"
                    />

                    {configPluginItem.id === 'plug_image' && modelLookupStatus && (
                      <p className="mt-1 text-[11px] text-blue-700 dark:text-blue-300">
                        {modelLookupStatus}
                      </p>
                    )}
                  </div>
                )}

                {activeMeta.extraLabel && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                      {activeMeta.extraLabel}
                    </label>
                    <input
                      type="text"
                      value={extra}
                      onChange={(e) => setExtra(e.target.value)}
                      placeholder={activeMeta.extraPlaceholder}
                      className="studio-input w-full px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  {configPluginItem.status === 'connected' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await disconnectPlugin(configPluginItem.id);
                        setConfigPluginItem(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400"
                    >
                      <Unplug className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfigPluginItem(null)}
                      className="studio-btn-secondary"
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={isSaving} className="studio-btn-primary">
                      {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Test &amp; Save
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </AnimatedModal>
      </div>
    </div>
  );
};
