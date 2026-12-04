import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Users,
  Activity,
  Coins,
  DollarSign,
  Server,
  Plus,
  Search,
  RefreshCw,
  ShieldCheck,
  Gauge,
  GitBranch
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getApiBase } from '../../lib/apiConfig';
import { AnimatedTabs, AnimatedModal, StatusPulse } from '../ui/MotionPrimitives';

interface LiveOllamaStatus {
  status: 'healthy' | 'degraded' | 'offline';
  modelsLoaded: number;
  loadedModelNames?: string[];
  avgLatencyMs: number;
  serverUrl: string;
  healthyNodes?: number;
  totalNodes?: number;
}

interface GatewayTelemetry {
  rateLimiter?: {
    enabled?: boolean;
    backend?: string;
    total_checked?: number;
    total_allowed?: number;
    total_blocked?: number;
  };
  guardrails?: {
    enabled?: boolean;
    inspected_inputs?: number;
    blocked_inputs?: number;
    redacted_inputs?: number;
    inspected_outputs?: number;
    redacted_outputs?: number;
  };
  loadBalancer?: {
    enabled?: boolean;
    dispatched?: number;
    failovers?: number;
    ollama_nodes?: string[];
    endpoints?: Array<{ endpoint_id: string; state: string; latency_ewma_ms: number }>;
  };
}

interface LiveAdminOverview {
  dbConnected: boolean;
  totalUsers: number;
  activeUsers: number;
  requestVolume: number;
  cloudRequests: number;
  localRequests: number;
  totalCreditsConsumed: number;
  providerCostsUsd: number;
  errorRatePercent: number;
  localOllamaStatus: LiveOllamaStatus;
  gateway?: GatewayTelemetry;
  refreshedAt?: string;
}

interface ManagedUserRow {
  id: string;
  name: string;
  email: string;
  plan: string;
  credits: number;
  status: 'active' | 'suspended';
  role: string;
}

interface AuditLogRow {
  id: string;
  time: string;
  actor: string;
  action: string;
  target: string;
  reason: string;
}

const API_BASE = getApiBase();

const formatCompact = (value: number): string => {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return value.toLocaleString();
};

export const AdminConsoleView: React.FC = () => {
  const {
    models,
    updateModelPricing,
    addToast
  } = useApp();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'models' | 'users' | 'audit'>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [overview, setOverview] = useState<LiveAdminOverview>({
    dbConnected: true,
    totalUsers: 0,
    activeUsers: 0,
    requestVolume: 0,
    cloudRequests: 0,
    localRequests: 0,
    totalCreditsConsumed: 0,
    providerCostsUsd: 0,
    errorRatePercent: 0,
    localOllamaStatus: {
      status: 'offline',
      modelsLoaded: 0,
      loadedModelNames: [],
      avgLatencyMs: 0,
      serverUrl: 'http://localhost:11434',
      healthyNodes: 0,
      totalNodes: 1
    }
  });

  const [managedUsers, setManagedUsers] = useState<ManagedUserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [grantCreditsModal, setGrantCreditsModal] = useState<{ open: boolean; userId: string; userEmail: string }>({
    open: false,
    userId: '',
    userEmail: ''
  });
  const [creditAmount, setCreditAmount] = useState(100);
  const [auditReason, setAuditReason] = useState('Customer Support Compensation');

  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('aura_token');
    return token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      : { 'Content-Type': 'application/json' };
  };

  const fetchAdminData = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const headers = getAuthHeaders();
      const [overviewRes, usersRes, logsRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/admin/overview`, { headers }),
        fetch(`${API_BASE}/api/v1/admin/users`, { headers }),
        fetch(`${API_BASE}/api/v1/admin/audit-logs`, { headers })
      ]);

      if (overviewRes.ok) {
        const data: LiveAdminOverview = await overviewRes.json();
        setOverview(data);
      }
      if (usersRes.ok) {
        const uData = await usersRes.json();
        if (Array.isArray(uData.users)) {
          setManagedUsers(uData.users);
        }
      }
      if (logsRes.ok) {
        const lData = await logsRes.json();
        if (Array.isArray(lData.logs)) {
          setAuditLogs(lData.logs);
        }
      }
    } catch (err) {
      if (!silent) {
        addToast('Unable to reach backend admin telemetry endpoint.', 'warning');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchAdminData(true);
    const interval = setInterval(() => {
      fetchAdminData(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchAdminData]);

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantCreditsModal.userId || creditAmount <= 0) return;

    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/users/${grantCreditsModal.userId}/grant-credits`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ amount: creditAmount, reason: auditReason })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to grant credits');
      }

      const result = await res.json();
      setManagedUsers((prev) =>
        prev.map((u) =>
          u.id === grantCreditsModal.userId ? { ...u, credits: result.newBalance } : u
        )
      );
      addToast(`Granted +${creditAmount} credits to ${grantCreditsModal.userEmail}.`, 'success');
      setGrantCreditsModal({ open: false, userId: '', userEmail: '' });
      fetchAdminData(true);
    } catch (err: any) {
      addToast(err.message || 'Failed to persist credit grant.', 'error');
    }
  };

  const handleToggleUserStatus = async (userId: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/users/${userId}/toggle-status`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Failed to update user status');
      const data = await res.json();
      setManagedUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status: data.userStatus } : u))
      );
      addToast(`User account is now ${data.userStatus}.`, data.userStatus === 'suspended' ? 'warning' : 'success');
      fetchAdminData(true);
    } catch (err: any) {
      addToast(err.message || 'Unable to toggle user status.', 'error');
    }
  };

  const handleModelUpdate = async (modelId: string, nextCredits: number, nextOnline: boolean) => {
    updateModelPricing(modelId, nextCredits, nextOnline);
    try {
      await fetch(`${API_BASE}/api/v1/admin/models/${encodeURIComponent(modelId)}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ creditsPerRequest: nextCredits, isOnline: nextOnline })
      });
      fetchAdminData(true);
    } catch {
      // UI state already updated via context
    }
  };

  const cluster = overview.localOllamaStatus;
  const loadedModelsText =
    cluster.loadedModelNames && cluster.loadedModelNames.length > 0
      ? cluster.loadedModelNames.join(', ')
      : cluster.status === 'offline'
        ? 'No models reachable (Ollama offline)'
        : 'No local models installed';

  const clusterBadge =
    cluster.status === 'healthy'
      ? {
          text: 'Cluster Healthy',
          pulse: 'online' as const,
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
        }
      : cluster.status === 'degraded'
        ? {
            text: 'Cluster Degraded',
            pulse: 'busy' as const,
            cls: 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
          }
        : {
            text: 'Cluster Offline',
            pulse: 'offline' as const,
            cls: 'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
          };

  const rl = overview.gateway?.rateLimiter;
  const gr = overview.gateway?.guardrails;
  const lb = overview.gateway?.loadBalancer;

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Admin Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-purple-700 font-semibold text-xs mb-1 dark:text-purple-400">
              <ShieldAlert className="h-4 w-4" />
              <span>Administration Console</span>
              {!overview.dbConnected && !isLoading && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                  DB Offline Fallback
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172554] dark:text-white">Platform Admin &amp; Governance</h1>
            <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
              Live database telemetry, local inference probes, credit ledger controls, and gateway metrics.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => fetchAdminData(false)}
              disabled={isRefreshing}
              className="studio-btn-secondary py-1.5 px-3 text-xs"
              title="Refresh live platform stats"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`} />
              Refresh
            </button>

            <AnimatedTabs
              layoutId="admin-console-tabs"
              size="sm"
              tabs={[
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'models', label: 'Models' },
                { id: 'users', label: `Users (${managedUsers.length})` },
                { id: 'audit', label: `Audit Logs (${auditLogs.length})` }
              ]}
              activeTab={activeTab}
              onChange={(id) => setActiveTab(id as any)}
            />
          </div>
        </div>

        {/* TAB 1: DASHBOARD METRICS */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Users</span>
                  <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <span className="text-3xl font-bold text-[#172554] tabular-nums dark:text-white">
                  {isLoading ? '—' : overview.totalUsers.toLocaleString()}
                </span>
                <p className="text-[11px] text-emerald-600 mt-1 dark:text-emerald-400">
                  {overview.activeUsers.toLocaleString()} active in last 24h
                </p>
              </div>

              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Request Volume</span>
                  <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                <span className="text-3xl font-bold text-[#172554] tabular-nums dark:text-white">
                  {isLoading ? '—' : overview.requestVolume.toLocaleString()}
                </span>
                <p className="text-[11px] text-slate-400 mt-1 dark:text-slate-500">
                  {formatCompact(overview.cloudRequests)} cloud • {formatCompact(overview.localRequests)} local
                </p>
              </div>

              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Credit Consumption</span>
                  <Coins className="h-4 w-4 text-amber-500" />
                </div>
                <span className="text-3xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
                  {isLoading ? '—' : `${overview.totalCreditsConsumed.toLocaleString()} cr`}
                </span>
                <p className="text-[11px] text-slate-400 mt-1 dark:text-slate-500">Settled on ledger</p>
              </div>

              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Provider API Costs</span>
                  <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-3xl font-bold text-[#172554] tabular-nums dark:text-white">
                  {isLoading ? '—' : `$${overview.providerCostsUsd.toFixed(2)}`}
                </span>
                <p className="text-[11px] text-slate-400 mt-1 dark:text-slate-500">Excludes user BYOK queries</p>
              </div>
            </div>

            {/* Live Local Ollama Cluster Health Monitor */}
            <div className="rounded-3xl border border-indigo-100 bg-gradient-to-r from-purple-50/60 to-indigo-50/50 p-6 dark:border-indigo-500/20 dark:from-purple-500/10 dark:to-indigo-500/10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-purple-700 border border-purple-100 dark:bg-slate-900 dark:border-purple-500/30 dark:text-purple-400">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#172554] dark:text-white">Admin-Managed Local Ollama Cluster</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Live health probe across {cluster.healthyNodes ?? 0}/{cluster.totalNodes ?? 1} configured node(s)
                    </p>
                  </div>
                </div>

                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold border ${clusterBadge.cls}`}>
                  <StatusPulse status={clusterBadge.pulse} size="sm" />
                  {clusterBadge.text}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-purple-100 text-xs dark:bg-slate-900 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 block text-[10px] dark:text-slate-500">
                    Loaded Models ({cluster.modelsLoaded})
                  </span>
                  <span className="font-bold text-[#172554] dark:text-slate-100 break-words">{loadedModelsText}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] dark:text-slate-500">Cluster Endpoint</span>
                  <span className="font-mono text-purple-700 font-semibold dark:text-purple-300">{cluster.serverUrl}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] dark:text-slate-500">Avg Probe Latency</span>
                  <span className="font-bold text-[#172554] tabular-nums dark:text-slate-100">
                    {cluster.status === 'offline' ? 'Unreachable' : `~${cluster.avgLatencyMs} ms`}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Gateway Protections Telemetry */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Rate Limiter</span>
                  <Gauge className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <p className="text-lg font-bold text-[#172554] tabular-nums dark:text-white">
                  {(rl?.total_checked ?? 0).toLocaleString()} checked
                </p>
                <p className="text-[11px] text-slate-500 mt-1 dark:text-slate-400">
                  {(rl?.total_blocked ?? 0).toLocaleString()} blocked • {rl?.backend === 'redis_sliding_window' ? 'Redis Active' : 'Memory Fallback'}
                </p>
              </div>

              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Input &amp; Output Guardrails</span>
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="text-lg font-bold text-[#172554] tabular-nums dark:text-white">
                  {(gr?.inspected_inputs ?? 0).toLocaleString()} inputs scanned
                </p>
                <p className="text-[11px] text-slate-500 mt-1 dark:text-slate-400">
                  {(gr?.blocked_inputs ?? 0).toLocaleString()} blocked • {((gr?.redacted_inputs ?? 0) + (gr?.redacted_outputs ?? 0)).toLocaleString()} redacted
                </p>
              </div>

              <div className="studio-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">LLM Load Balancer</span>
                  <GitBranch className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                </div>
                <p className="text-lg font-bold text-[#172554] tabular-nums dark:text-white">
                  {(lb?.dispatched ?? 0).toLocaleString()} dispatched
                </p>
                <p className="text-[11px] text-slate-500 mt-1 dark:text-slate-400">
                  {(lb?.failovers ?? 0).toLocaleString()} failovers • Error rate {overview.errorRatePercent}%
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MODEL GOVERNANCE */}
        {activeTab === 'models' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Model Credit Pricing &amp; Endpoint Governance</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Control platform credit deductions per request and enable/disable models.</p>
              </div>
              <button
                onClick={() => addToast('New custom models can be registered via ModelRegistry or OLLAMA_NODES.', 'info')}
                className="studio-btn-primary"
              >
                <Plus className="h-4 w-4" /> Add Model
              </button>
            </div>

            <div className="studio-card overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFF] text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-100 dark:bg-slate-950/60 dark:text-slate-400 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Model Name</th>
                    <th className="py-3 px-4 font-semibold">Provider / Source</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Credit Price</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                  {models.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-bold text-[#172554] dark:text-white">{m.name}</td>
                      <td className="py-3 px-4">{m.providerName}</td>
                      <td className="py-3 px-4">
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          m.isLocal ? 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300' : 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                        }`}>
                          {m.isLocal ? 'Ollama Local' : 'Cloud API'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#172554] tabular-nums dark:text-slate-100">
                        {m.creditsPerRequest} cr / req
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          m.isOnline ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {m.isOnline ? 'Online' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleModelUpdate(m.id, m.creditsPerRequest + 1, m.isOnline)}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 mr-2 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                        >
                          +1 cr
                        </button>
                        <button
                          onClick={() => handleModelUpdate(m.id, m.creditsPerRequest, !m.isOnline)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                            m.isOnline ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15' : 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/15'
                          }`}
                        >
                          {m.isOnline ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: USER MANAGEMENT */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">User Account Administration</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Live PostgreSQL user records — search, toggle status, or grant ledger credits.</p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name or email..."
                  className="studio-input w-full py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
            </div>

            <div className="studio-card overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFF] text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-100 dark:bg-slate-950/60 dark:text-slate-400 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">User</th>
                    <th className="py-3 px-4 font-semibold">Role</th>
                    <th className="py-3 px-4 font-semibold">Plan</th>
                    <th className="py-3 px-4 font-semibold">Credits</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                  {managedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-400 dark:text-slate-500">
                        {overview.dbConnected ? 'No registered users found yet.' : 'PostgreSQL database is currently unreachable.'}
                      </td>
                    </tr>
                  ) : (
                    managedUsers
                      .filter((u) => u.name.toLowerCase().includes(userSearch.toLowerCase()) || u.email.toLowerCase().includes(userSearch.toLowerCase()))
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <span className="font-bold text-[#172554] block dark:text-white">{u.name}</span>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">{u.email}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              u.role === 'admin' ? 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}>
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="capitalize font-semibold text-indigo-700 dark:text-indigo-400">{u.plan}</span>
                          </td>
                          <td className="py-3 px-4 font-bold text-[#172554] tabular-nums dark:text-white">{u.credits.toLocaleString()} cr</td>
                          <td className="py-3 px-4">
                            <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              u.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                            }`}>
                              {u.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => setGrantCreditsModal({ open: true, userId: u.id, userEmail: u.email })}
                              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 mr-1.5 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                            >
                              Grant Credits
                            </button>
                            <button
                              onClick={() => handleToggleUserStatus(u.id)}
                              className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                                u.status === 'active' ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15' : 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/15'
                              }`}
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Privileged System Audit Logs</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Live ledger and administrative events stored in PostgreSQL.</p>
            </div>

            <div className="studio-card overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFF] text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-100 dark:bg-slate-950/60 dark:text-slate-400 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Action</th>
                    <th className="py-3 px-4 font-semibold">Actor</th>
                    <th className="py-3 px-4 font-semibold">Target</th>
                    <th className="py-3 px-4 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-400 dark:text-slate-500">
                        {overview.dbConnected ? 'No audit events recorded yet.' : 'PostgreSQL database is currently unreachable.'}
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 text-slate-400 whitespace-nowrap dark:text-slate-500">{log.time}</td>
                        <td className="py-3 px-4 font-bold text-[#172554] dark:text-white">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-purple-700 dark:text-purple-400">{log.actor}</td>
                        <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">{log.target}</td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{log.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Grant Credits Modal */}
        <AnimatedModal
          isOpen={grantCreditsModal.open}
          onClose={() => setGrantCreditsModal({ open: false, userId: '', userEmail: '' })}
          maxWidth="max-w-md"
        >
          <div className="p-6">
            <h3 className="text-base font-bold text-[#172554] mb-1 dark:text-white">
              Grant Platform Credits
            </h3>
            <p className="text-xs text-slate-500 mb-4 dark:text-slate-400">
              Recipient: <strong className="text-slate-800 dark:text-slate-200">{grantCreditsModal.userEmail}</strong>
            </p>

            <form onSubmit={handleGrantCredits} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                  Credit Quantity
                </label>
                <input
                  type="number"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(parseInt(e.target.value, 10) || 0)}
                  className="studio-input w-full px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 dark:text-slate-300">
                  Mandatory Audit Reason
                </label>
                <input
                  type="text"
                  value={auditReason}
                  onChange={(e) => setAuditReason(e.target.value)}
                  placeholder="e.g. VIP promotion or incident compensation"
                  className="studio-input w-full px-3 py-2 text-xs"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGrantCreditsModal({ open: false, userId: '', userEmail: '' })}
                  className="studio-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="studio-btn-primary bg-purple-600 hover:bg-purple-700 dark:bg-purple-500 dark:hover:bg-purple-400"
                >
                  Confirm Ledger Credit
                </button>
              </div>
            </form>
          </div>
        </AnimatedModal>
      </div>
    </div>
  );
};
