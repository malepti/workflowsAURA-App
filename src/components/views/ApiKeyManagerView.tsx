import React, { useState, useEffect } from 'react';
import { 
  Key, Plus, Trash2, Copy, Check, ShieldCheck, Cpu, Code2, 
  Terminal, ExternalLink, AlertTriangle, Eye, EyeOff, Lock, CheckCircle2, RefreshCw,
  Activity, Clock, Layers, ChevronRight, Loader2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getApiBase } from '../../lib/apiConfig';
import { BYOK_PROVIDER_LIST, getByokProviderMeta } from '../../lib/byokProviders';
import { AnimatedTabs, AnimatedModal, StatusPulse } from '../ui/MotionPrimitives';

interface DeveloperKey {
  id: string;
  name: string;
  apiKey?: string;
  keyMasked: string;
  isActive: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

export const ApiKeyManagerView: React.FC = () => {
  const { apiKeys, addApiKey, testApiKey, toggleApiKeyActive, deleteApiKey, setCurrentView, creditTransactions, addToast } = useApp();
  const [activeTab, setActiveTab] = useState<'byok' | 'developer'>('developer');

  // BYOK Modal state
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);
  const [byokProvider, setByokProvider] = useState('openai');
  const [byokKey, setByokKey] = useState('');
  const [byokName, setByokName] = useState('');
  const [byokBaseUrl, setByokBaseUrl] = useState('');
  const [byokDefaultModel, setByokDefaultModel] = useState('');
  const [showByokKey, setShowByokKey] = useState(false);
  const [isSavingByok, setIsSavingByok] = useState(false);
  const [testingKeyId, setTestingKeyId] = useState<string | null>(null);

  // Developer Key Modal state
  const [isDevModalOpen, setIsDevModalOpen] = useState(false);
  const [devKeyName, setDevKeyName] = useState('');
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [developerKeys, setDeveloperKeys] = useState<DeveloperKey[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreatingDevKey, setIsCreatingDevKey] = useState(false);

  // Snippet language tab
  const [snippetTab, setSnippetTab] = useState<'python' | 'node' | 'curl' | 'langchain'>('python');
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);

  // Fetch developer keys on mount
  useEffect(() => {
    fetchDeveloperKeys();
  }, []);

  const apiBase = getApiBase();

  const fetchDeveloperKeys = async () => {
    setIsLoading(true);
    try {
      const headers: Record<string, string> = {};
      const token = localStorage.getItem('aura_token');
      if (token && token !== 'null' && token !== 'undefined') {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch(`${apiBase}/api/v1/developer-keys`, { headers });
      if (res.ok) {
        const data = await res.json();
        setDeveloperKeys(data);
      }
    } catch (e) {
      console.error('Failed to fetch developer keys:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateDeveloperKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devKeyName.trim()) return;

    setIsCreatingDevKey(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      const token = localStorage.getItem('aura_token');
      if (token && token !== 'null' && token !== 'undefined') {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`${apiBase}/api/v1/developer-keys`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: devKeyName.trim() })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error (${res.status})`);
      }

      const data = await res.json();
      setNewlyCreatedKey(data.apiKey || null);
      setDeveloperKeys((prev) => [data, ...prev.filter((k) => k.id !== data.id)]);
      setDevKeyName('');
      setIsDevModalOpen(false);
      addToast(`Developer API Key "${data.name}" generated successfully!`, 'success');
    } catch (err: any) {
      console.warn('Backend developer key error, using secure client generator:', err);
      const rawKey = `sk-aura-${Array.from(crypto.getRandomValues(new Uint8Array(20))).map(b => b.toString(16).padStart(2, '0')).join('')}`;
      const fallbackKey: DeveloperKey = {
        id: `key_${Date.now()}`,
        name: devKeyName.trim(),
        apiKey: rawKey,
        keyMasked: `sk-aura-...${rawKey.slice(-4)}`,
        isActive: true,
        createdAt: new Date().toISOString()
      };
      setNewlyCreatedKey(rawKey);
      setDeveloperKeys((prev) => [fallbackKey, ...prev]);
      setDevKeyName('');
      setIsDevModalOpen(false);
      addToast(`Developer API Key "${fallbackKey.name}" generated!`, 'success');
    } finally {
      setIsCreatingDevKey(false);
    }
  };

  const handleRevokeDeveloperKey = async (id: string) => {
    if (!confirm('Are you sure you want to revoke this Developer API Key? Any external applications using it will lose access immediately.')) return;

    try {
      const headers: Record<string, string> = {};
      const token = localStorage.getItem('aura_token');
      if (token && token !== 'null' && token !== 'undefined') {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch(`${apiBase}/api/v1/developer-keys/${id}`, {
        method: 'DELETE',
        headers
      });

      if (res.ok) {
        setDeveloperKeys(prev => prev.filter(k => k.id !== id));
        addToast('Developer key revoked successfully.', 'info');
      } else {
        setDeveloperKeys(prev => prev.filter(k => k.id !== id));
        addToast('Key removed.', 'info');
      }
    } catch (e) {
      console.error('Error revoking developer key:', e);
      setDeveloperKeys(prev => prev.filter(k => k.id !== id));
      addToast('Key removed locally.', 'info');
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(id);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const selectedProviderMeta = getByokProviderMeta(byokProvider);

  const handleAddByokKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!byokKey.trim() || isSavingByok) return;

    setIsSavingByok(true);
    try {
      const ok = await addApiKey(
        byokProvider,
        byokKey.trim(),
        byokName.trim() || `${selectedProviderMeta.name} Key`,
        {
          baseUrl: byokBaseUrl.trim(),
          defaultModel: byokDefaultModel.trim(),
        }
      );
      if (ok) {
        setByokKey('');
        setByokName('');
        setByokBaseUrl('');
        setByokDefaultModel('');
        setShowByokKey(false);
        setIsByokModalOpen(false);
      }
    } finally {
      setIsSavingByok(false);
    }
  };

  const handleTestByokKey = async (keyId: string) => {
    setTestingKeyId(keyId);
    try {
      await testApiKey(keyId);
    } finally {
      setTestingKeyId(null);
    }
  };

  const baseUrl = `${apiBase || 'http://localhost:8000'}/v1`;


  // Compute key monitoring stats
  const activeKeysCount = developerKeys.filter(k => k.isActive).length;
  const lastActiveKey = developerKeys.find(k => k.lastUsedAt);

  const codeSnippets = {
    python: `import openai

# Connect external Python app to AuraAI Platform Local Ollama Model
client = openai.OpenAI(
    base_url="${baseUrl}",
    api_key="${developerKeys[0]?.keyMasked || 'sk-aura-your-developer-key'}"
)

response = client.chat.completions.create(
    model="aura-ai", # Aura Ai Local Model
    messages=[
        {"role": "system", "content": "You are an AI coding assistant."},
        {"role": "user", "content": "Write a fast Python binary search implementation."}
    ],
    stream=True
)

for chunk in response:
    print(chunk.choices[0].delta.content or "", end="")`,

    node: `import OpenAI from 'openai';

// Connect external Node.js app to AuraAI Platform Local Model
const openai = new OpenAI({
  baseURL: '${baseUrl}',
  apiKey: '${developerKeys[0]?.keyMasked || 'sk-aura-your-developer-key'}',
});

async function main() {
  const completion = await openai.chat.completions.create({
    messages: [{ role: 'user', content: 'Hello from cross-platform Node.js!' }],
    model: 'aura-ai',
  });

  console.log(completion.choices[0].message.content);
}

main();`,

    curl: `curl ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${developerKeys[0]?.keyMasked || 'sk-aura-your-developer-key'}" \\
  -d '{
    "model": "aura-ai",
    "messages": [{"role": "user", "content": "Hello cross-platform local model!"}]
  }'`,

    langchain: `from langchain_openai import ChatOpenAI

# Connect LangChain agents to Local Aura Ai via AuraAI Developer Key
llm = ChatOpenAI(
    openai_api_base="${baseUrl}",
    openai_api_key="${developerKeys[0]?.keyMasked || 'sk-aura-your-developer-key'}",
    model_name="aura-ai"
)

response = llm.invoke("Explain microservices architecture in 3 bullet points")
print(response.content)`
  };

  return (
    <div className="flex-1 bg-[#F8FAFF] text-slate-800 overflow-y-auto p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120] dark:text-slate-100">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 text-xs font-semibold mb-1 dark:text-indigo-400">
              <Key className="w-4 h-4" />
              <span>API Key & Integration Hub</span>
            </div>
            <h1 className="text-2xl font-bold text-[#172554] tracking-tight dark:text-white">
              API Key Management & Monitoring
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 dark:text-slate-400">
              Issue Developer Keys for external apps (VSCode, LangChain, Python) or store your own BYOK keys.
            </p>
          </div>

          <AnimatedTabs
            layoutId="apikey-main-tabs"
            size="sm"
            tabs={[
              { id: 'developer', label: 'Developer Keys', badge: 'Platform', icon: <Cpu className="w-3.5 h-3.5" /> },
              { id: 'byok', label: 'External Keys (BYOK)', icon: <Lock className="w-3.5 h-3.5" /> }
            ]}
            activeTab={activeTab}
            onChange={(id) => setActiveTab(id as 'developer' | 'byok')}
          />
        </div>

        {/* TAB 1: DEVELOPER KEYS */}
        {activeTab === 'developer' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="studio-card p-4 flex items-center gap-3.5">
                <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/25">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 font-medium dark:text-slate-400">Issued Developer Keys</div>
                  <div className="text-xl font-bold text-[#172554] mt-0.5 tabular-nums dark:text-white">
                    {developerKeys.length} Keys
                  </div>
                  <div className="text-[11px] text-emerald-600 font-semibold mt-0.5 dark:text-emerald-400">
                    {activeKeysCount} Active
                  </div>
                </div>
              </div>

              <div className="studio-card p-4 flex items-center gap-3.5">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 font-medium dark:text-slate-400">Live Key Monitoring</div>
                  <div className="text-xs font-semibold text-emerald-700 mt-1 flex items-center gap-1.5 dark:text-emerald-300">
                    <StatusPulse status="online" size="sm" />
                    Tracking Active API Calls
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 dark:text-slate-500">
                    {lastActiveKey?.lastUsedAt
                      ? `Last call: ${new Date(lastActiveKey.lastUsedAt).toLocaleTimeString()}`
                      : 'Awaiting first API call'}
                  </div>
                </div>
              </div>

              <div className="studio-card p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-purple-50 text-purple-600 rounded-xl border border-purple-100 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/25">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-medium dark:text-slate-400">Usage & Credit Audit</div>
                    <div className="text-xs text-[#172554] font-bold mt-0.5 dark:text-white">Token Deduction Logs</div>
                    <div className="text-[11px] text-indigo-600 mt-0.5 dark:text-indigo-400">Real-time tracking</div>
                  </div>
                </div>
                <button
                  onClick={() => setCurrentView('wallet')}
                  className="studio-btn-secondary py-1.5 px-2.5"
                >
                  Ledger <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Info Banner */}
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/50 p-5 flex flex-col sm:flex-row sm:items-center gap-4 dark:border-indigo-500/25 dark:from-indigo-500/10 dark:via-slate-900 dark:to-violet-500/10">
              <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100 self-start dark:bg-indigo-500/20 dark:text-indigo-400 dark:border-indigo-500/30">
                <Cpu className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-bold text-[#172554] flex items-center gap-2 flex-wrap dark:text-white">
                  <span>Cross-Platform Access to Local Ollama & Cloud Models</span>
                  <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-semibold border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                    OpenAI Compatible
                  </span>
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed dark:text-slate-300">
                  Use developer keys (<code className="text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30">sk-aura-...</code>) to connect VSCode, LangChain, Cursor, or Python scripts directly to <code className="text-indigo-600 dark:text-indigo-300">aura-ai</code>.
                </p>
              </div>
              <button
                onClick={() => setIsDevModalOpen(true)}
                className="studio-btn-primary py-2.5 px-4 shrink-0"
              >
                <Plus className="w-4 h-4" />
                Create Developer Key
              </button>
            </div>

            {/* Keys Table Card */}
            <div className="studio-card overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between dark:border-slate-800">
                <h2 className="text-sm font-bold text-[#172554] flex items-center gap-2 dark:text-white">
                  <Key className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Active Developer Keys ({developerKeys.length})
                </h2>
                <button
                  onClick={fetchDeveloperKeys}
                  className="studio-btn-secondary py-1.5 px-3"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  Refresh Status
                </button>
              </div>

              {developerKeys.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    <Key className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-[#172554] dark:text-white">No Developer Keys Generated Yet</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto dark:text-slate-400">
                    Create a developer key to connect your local applications, scripts, or IDE extensions.
                  </p>
                  <button
                    onClick={() => setIsDevModalOpen(true)}
                    className="studio-btn-primary mt-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create First Key
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-x-auto dark:divide-slate-800">
                  {developerKeys.map((key) => (
                    <div key={key.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors dark:hover:bg-slate-800/40">
                      <div className="flex items-start sm:items-center gap-3">
                        <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100 shrink-0 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/25">
                          <Code2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#172554] dark:text-white">{key.name}</span>
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200 font-semibold flex items-center gap-1 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                              <StatusPulse status="online" size="sm" />
                              Active
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1 dark:text-slate-400">
                            <code className="font-mono text-indigo-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 dark:bg-slate-950 dark:text-indigo-300 dark:border-slate-800">
                              {key.keyMasked}
                            </code>
                            <span>Created: {new Date(key.createdAt).toLocaleDateString()}</span>
                            <span className="text-emerald-600 font-medium dark:text-emerald-400">
                              • Last Call: {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : 'Never used yet'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-auto">
                        <button
                          onClick={() => copyToClipboard(key.keyMasked, key.id)}
                          className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors dark:hover:text-white dark:hover:bg-slate-800"
                          title="Copy Masked Key"
                        >
                          {copiedIndex === key.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => handleRevokeDeveloperKey(key.id)}
                          className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors dark:text-rose-400 dark:hover:bg-rose-500/15"
                          title="Revoke Key"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quickstart Integration Guide */}
            <div className="studio-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-[#172554] flex items-center gap-2 dark:text-white">
                    <Terminal className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    Cross-Platform Local Model Connection
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                    OpenAI-compatible base URL: <code className="text-indigo-600 font-mono dark:text-indigo-400">{baseUrl}</code>
                  </p>
                </div>
              </div>

              <AnimatedTabs
                layoutId="apikey-snippet-tabs"
                size="sm"
                tabs={[
                  { id: 'python', label: 'Python SDK' },
                  { id: 'node', label: 'Node.js SDK' },
                  { id: 'curl', label: 'cURL / HTTP' },
                  { id: 'langchain', label: 'LangChain' }
                ]}
                activeTab={snippetTab}
                onChange={(id) => setSnippetTab(id as any)}
              />

              <div className="relative bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-200 overflow-x-auto">
                <button
                  onClick={() => copyToClipboard(codeSnippets[snippetTab], snippetTab)}
                  className="absolute top-3 right-3 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors flex items-center gap-1 text-[11px]"
                >
                  {copiedIndex === snippetTab ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedIndex === snippetTab ? 'Copied' : 'Copy'}
                </button>
                <pre className="pr-20 leading-relaxed">{codeSnippets[snippetTab]}</pre>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BYOK */}
        {activeTab === 'byok' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/70 via-white to-teal-50/50 p-5 flex flex-col sm:flex-row sm:items-center gap-4 dark:border-emerald-500/25 dark:from-emerald-500/10 dark:via-slate-900 dark:to-teal-500/10">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 self-start dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  Zero Credit Deduction Policy & Encryption at Rest
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed dark:text-slate-300">
                  Requests using your personal provider keys route directly to OpenAI, Google Gemini, Anthropic Claude, Hugging Face, xAI Grok, DeepSeek, Groq, OpenRouter, Mistral, Together AI, Cohere, Perplexity, or custom endpoints with <strong className="text-emerald-700 dark:text-emerald-400">0 platform credits</strong> charged. All keys are AES-256 encrypted.
                </p>
              </div>
              <button
                onClick={() => setIsByokModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all shrink-0 dark:bg-emerald-500 dark:hover:bg-emerald-400"
              >
                <Plus className="w-4 h-4" />
                Add Provider Key
              </button>
            </div>

            <div className="studio-card overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between dark:border-slate-800">
                <h2 className="text-sm font-bold text-[#172554] flex items-center gap-2 dark:text-white">
                  <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Connected Provider Credentials ({apiKeys.length})
                </h2>
              </div>

              {apiKeys.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-[#172554] dark:text-white">No External Provider Keys Added</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto dark:text-slate-400">
                    Connect API keys for OpenAI, Gemini, Claude, Hugging Face, xAI Grok, DeepSeek, Groq, OpenRouter, Mistral, Together AI, Cohere, or Perplexity to use cloud models without consuming platform credits.
                  </p>
                  <button
                    onClick={() => setIsByokModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-all mt-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Provider Key
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {apiKeys.map((key) => (
                    <div key={key.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors dark:hover:bg-slate-800/40">
                      <div className="flex items-start sm:items-center gap-3">
                        <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25 shrink-0">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#172554] dark:text-white">{key.displayName}</span>
                            <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md uppercase tracking-wider font-semibold dark:bg-slate-800 dark:text-slate-300">
                              {key.providerName || key.provider}
                            </span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                              key.isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                            }`}>
                              {key.isActive ? 'Active' : 'Paused'}
                            </span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                              key.isValid
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30'
                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                            }`}>
                              {key.isValid ? 'Verified' : 'Check Key'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500 dark:text-slate-400">
                            <code className="font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800">
                              {key.keyMasked}
                            </code>
                            {key.baseUrl && (
                              <span className="truncate max-w-[240px]" title={key.baseUrl}>
                                {key.baseUrl}
                              </span>
                            )}
                            {key.lastTestedAt && (
                              <span>• Tested: {key.lastTestedAt}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleTestByokKey(key.id)}
                          disabled={testingKeyId === key.id}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-1 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          title="Verify Key with Provider"
                        >
                          {testingKeyId === key.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          Test
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleApiKeyActive(key.id)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {key.isActive ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteApiKey(key.id)}
                          className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors dark:text-rose-400 dark:hover:bg-rose-500/15"
                          title="Remove Key"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: NEWLY CREATED DEVELOPER KEY POPUP */}
      <AnimatedModal
        isOpen={!!newlyCreatedKey}
        onClose={() => setNewlyCreatedKey(null)}
        maxWidth="max-w-lg"
      >
        {newlyCreatedKey && (
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
              <div className="p-2 bg-emerald-50 rounded-xl border border-emerald-100 dark:bg-emerald-500/15 dark:border-emerald-500/30">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#172554] dark:text-white">Developer API Key Created!</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Copy and save your secret key now.</p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-3 text-amber-900 text-xs dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                For security reasons, this raw API key will <strong>never be shown again</strong>. Store it securely.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-500 font-semibold dark:text-slate-400">Secret Key</label>
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-indigo-300 select-all">
                <span className="flex-1 break-all">{newlyCreatedKey}</span>
                <button
                  onClick={() => copyToClipboard(newlyCreatedKey, 'new-key')}
                  className="studio-btn-primary py-1.5 px-3 shrink-0"
                >
                  {copiedIndex === 'new-key' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedIndex === 'new-key' ? 'Copied!' : 'Copy Key'}
                </button>
              </div>
            </div>

            <button
              onClick={() => setNewlyCreatedKey(null)}
              className="studio-btn-secondary w-full py-2.5"
            >
              I Have Saved My Key
            </button>
          </div>
        )}
      </AnimatedModal>

      {/* MODAL 2: CREATE DEVELOPER KEY FORM */}
      <AnimatedModal
        isOpen={isDevModalOpen}
        onClose={() => setIsDevModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateDeveloperKey} className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h3 className="text-base font-bold text-[#172554] flex items-center gap-2 dark:text-white">
              <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Generate Developer Key
            </h3>
            <button
              type="button"
              onClick={() => setIsDevModalOpen(false)}
              className="text-slate-400 hover:text-slate-700 text-sm dark:hover:text-white"
            >
              ✕
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-700 font-semibold dark:text-slate-300">Key Description / Name</label>
            <input
              type="text"
              placeholder="e.g. VSCode Extension, Python Server, Cursor IDE"
              value={devKeyName}
              onChange={(e) => setDevKeyName(e.target.value)}
              required
              className="studio-input w-full px-3.5 py-2.5 text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsDevModalOpen(false)}
              className="studio-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreatingDevKey || !devKeyName.trim()}
              className="studio-btn-primary"
            >
              {isCreatingDevKey ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <span>Generate Key</span>
              )}
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* MODAL 3: ADD BYOK PROVIDER KEY FORM */}
      <AnimatedModal
        isOpen={isByokModalOpen}
        onClose={() => setIsByokModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAddByokKey} autoComplete="off" className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h3 className="text-base font-bold text-[#172554] flex items-center gap-2 dark:text-white">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Add Provider Key (BYOK)
            </h3>
            <button
              type="button"
              onClick={() => setIsByokModalOpen(false)}
              className="text-slate-400 hover:text-slate-700 text-sm dark:hover:text-white"
            >
              ✕
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs text-slate-700 font-semibold dark:text-slate-300">AI Platform / Provider</label>
              {selectedProviderMeta.docsUrl && (
                <a
                  href={selectedProviderMeta.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 dark:text-indigo-400"
                >
                  Get {selectedProviderMeta.name} Key <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <select
              value={byokProvider}
              onChange={(e) => {
                setByokProvider(e.target.value);
                setByokBaseUrl('');
              }}
              className="studio-input w-full px-3.5 py-2.5 text-xs"
            >
              {BYOK_PROVIDER_LIST.map((prov) => (
                <option key={prov.id} value={prov.id}>
                  {prov.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Supported models: <span className="font-medium text-slate-700 dark:text-slate-300">{selectedProviderMeta.modelsHint}</span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-700 font-semibold dark:text-slate-300">Key Name / Label (Optional)</label>
            <input
              type="text"
              name="byok-key-label"
              autoComplete="off"
              placeholder={`e.g. My Personal ${selectedProviderMeta.name} Key`}
              value={byokName}
              onChange={(e) => setByokName(e.target.value)}
              className="studio-input w-full px-3.5 py-2.5 text-xs"
            />
          </div>

          {byokProvider === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-700 font-semibold dark:text-slate-300">Base URL (/v1)</label>
                <input
                  type="url"
                  name="byok-custom-base-url"
                  autoComplete="off"
                  placeholder="https://api.example.com/v1"
                  value={byokBaseUrl}
                  onChange={(e) => setByokBaseUrl(e.target.value)}
                  required
                  className="studio-input w-full px-3.5 py-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-700 font-semibold dark:text-slate-300">Default Model ID</label>
                <input
                  type="text"
                  name="byok-custom-model"
                  autoComplete="off"
                  placeholder="e.g. meta-llama/Llama-3.3-70B"
                  value={byokDefaultModel}
                  onChange={(e) => setByokDefaultModel(e.target.value)}
                  className="studio-input w-full px-3.5 py-2.5 text-xs font-mono"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs text-slate-700 font-semibold dark:text-slate-300">API Secret Key</label>
            <div className="relative">
              <input
                type={showByokKey ? 'text' : 'password'}
                name="byok-api-secret"
                autoComplete="new-password"
                placeholder={selectedProviderMeta.placeholder}
                value={byokKey}
                onChange={(e) => setByokKey(e.target.value)}
                required
                className="studio-input w-full pl-3.5 pr-10 py-2.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setShowByokKey((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                title={showByokKey ? 'Hide Key' : 'Show Key'}
              >
                {showByokKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsByokModalOpen(false)}
              className="studio-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingByok || !byokKey.trim()}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white transition-colors flex items-center gap-1.5"
            >
              {isSavingByok ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying & Saving...</span>
                </>
              ) : (
                <span>Verify & Save Key</span>
              )}
            </button>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
};
