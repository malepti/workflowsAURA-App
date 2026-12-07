import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Boxes,
  Copy,
  FileText,
  Loader2,
  MessageSquare,
  Network,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getApiBase } from '../../lib/apiConfig';

interface KBScopeSummary {
  scope: 'chat' | 'doc';
  docName: string;
  label: string;
  storageMode: string;
  qaCount: number;
  entityCount: number;
  factCount: number;
  edgeCount: number;
  updatedAt: number;
}

interface KBNode {
  id: string;
  type: 'document' | 'chat_hub' | 'entity' | 'qa' | 'fact';
  label: string;
  summary?: string;
  question?: string;
  answer?: string;
  text?: string;
  page?: number;
  mentions?: number;
  entities?: string[];
}

interface KBEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  weight?: number;
}

interface KBQaItem {
  id: string;
  question: string;
  answer: string;
  entities: string[];
  modelUsed?: string;
  queryIntent?: string;
  savedAt: number;
}

interface PositionedNode extends KBNode {
  x: number;
  y: number;
}

export const KnowledgeBaseView: React.FC = () => {
  const { plugins, setCurrentView, addToast, authToken } = useApp();
  const kbEnabled = plugins.some((p) => p.id === 'plug_knowledge_graph' && p.isEnabled);

  const [scopes, setScopes] = useState<KBScopeSummary[]>([]);
  const [selectedScope, setSelectedScope] = useState<{ scope: 'chat' | 'doc'; docName: string }>({
    scope: 'chat',
    docName: '',
  });
  const [graphData, setGraphData] = useState<{
    label: string;
    storageMode: string;
    summary: string;
    nodes: KBNode[];
    edges: KBEdge[];
    qas: KBQaItem[];
    stats: { totalNodes: number; totalEdges: number; qaCount: number; entityCount: number; factCount: number };
  } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const authHeaders = useCallback((): Record<string, string> => {
    const token = authToken || localStorage.getItem('aura_token') || localStorage.getItem('auraai_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [authToken]);

  const loadScopes = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/v1/knowledge-base/list`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.scopes)) {
        setScopes(data.scopes);
      }
    } catch {
      // ignore offline
    }
  }, [authHeaders]);

  const loadGraph = useCallback(
    async (scope: 'chat' | 'doc', docName: string) => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({ scope });
        if (docName) params.set('documentName', docName);
        const res = await fetch(`${getApiBase()}/api/v1/knowledge-base/graph?${params.toString()}`, {
          headers: authHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json();
        setGraphData({
          label: data.label || (scope === 'chat' ? 'Chat Knowledge Base' : docName),
          storageMode: data.storageMode || 'both',
          summary: data.summary || '',
          nodes: data.nodes || [],
          edges: data.edges || [],
          qas: data.qas || [],
          stats: data.stats || { totalNodes: 0, totalEdges: 0, qaCount: 0, entityCount: 0, factCount: 0 },
        });
        const firstHub = (data.nodes || []).find((n: KBNode) => n.type === 'document' || n.type === 'chat_hub');
        setSelectedNodeId(firstHub ? firstHub.id : data.nodes?.[0]?.id || null);
      } catch {
        addToast('Unable to load Knowledge Graph.', 'error');
      } finally {
        setIsLoading(false);
      }
    },
    [authHeaders, addToast]
  );

  useEffect(() => {
    if (kbEnabled) {
      loadScopes();
      loadGraph(selectedScope.scope, selectedScope.docName);
    }
  }, [kbEnabled, loadScopes, loadGraph, selectedScope.scope, selectedScope.docName]);

  const positionedNodes = useMemo<PositionedNode[]>(() => {
    const raw = graphData?.nodes || [];
    if (raw.length === 0) return [];
    const cx = 340;
    const cy = 200;

    const hubs = raw.filter((n) => n.type === 'document' || n.type === 'chat_hub');
    const qas = raw.filter((n) => n.type === 'qa');
    const entities = raw.filter((n) => n.type === 'entity');
    const facts = raw.filter((n) => n.type === 'fact');

    const placed: PositionedNode[] = [];
    hubs.forEach((n) => placed.push({ ...n, x: cx, y: cy }));

    const placeRing = (items: KBNode[], rx: number, ry: number, phaseOffset: number) => {
      items.forEach((n, idx) => {
        const angle = (2 * Math.PI * idx) / Math.max(1, items.length) + phaseOffset;
        placed.push({
          ...n,
          x: Math.round(cx + rx * Math.cos(angle)),
          y: Math.round(cy + ry * Math.sin(angle)),
        });
      });
    };

    placeRing(entities, 145, 95, -Math.PI / 6);
    placeRing(qas, 245, 148, 0.25);
    placeRing(facts, 275, 165, 0.75);
    return placed;
  }, [graphData]);

  const nodeLookup = useMemo(() => {
    const map: Record<string, PositionedNode> = {};
    positionedNodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [positionedNodes]);

  const selectedNode = selectedNodeId ? nodeLookup[selectedNodeId] || null : null;

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNodeId || !graphData) return set;
    set.add(selectedNodeId);
    graphData.edges.forEach((e) => {
      if (e.source === selectedNodeId) set.add(e.target);
      if (e.target === selectedNodeId) set.add(e.source);
    });
    return set;
  }, [selectedNodeId, graphData]);

  const filteredQas = useMemo(() => {
    const list = graphData?.qas || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.entities.some((e) => e.toLowerCase().includes(q))
    );
  }, [graphData, searchQuery]);

  const handleDeleteNode = async (nodeId: string) => {
    try {
      const params = new URLSearchParams({ scope: selectedScope.scope });
      if (selectedScope.docName) params.set('documentName', selectedScope.docName);
      const res = await fetch(
        `${getApiBase()}/api/v1/knowledge-base/node/${encodeURIComponent(nodeId)}?${params.toString()}`,
        { method: 'DELETE', headers: authHeaders() }
      );
      if (res.ok) {
        addToast('Removed entry from Knowledge Base.', 'info');
        loadScopes();
        loadGraph(selectedScope.scope, selectedScope.docName);
      }
    } catch {
      addToast('Failed to delete Knowledge Base entry.', 'error');
    }
  };

  if (!kbEnabled) {
    return (
      <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-6 dark:bg-[#090E1A] flex items-center justify-center">
        <div className="studio-card max-w-lg p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Network className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
            Neural Knowledge Base Plugin Is Disabled
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed dark:text-slate-400">
            Enable <strong>Neural Knowledge Base (Graphify)</strong> in Plugin Marketplace to unlock isolated per-PDF Knowledge Graphs, zero-token repeat Document Q&amp;A hits, and Chat <strong>Save to KB</strong> memory.
          </p>
          <button
            type="button"
            onClick={() => setCurrentView('plugins')}
            className="studio-btn-primary mx-auto"
          >
            <Boxes className="h-4 w-4" />
            <span>Open Plugin Marketplace</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6 lg:p-8 dark:bg-[#090E1A]">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-blue-600 font-semibold text-xs mb-1 dark:text-blue-400">
              <Network className="h-4 w-4" />
              <span>Graphify Second Brain • Strict Per-PDF &amp; Chat Isolation</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              Neural Knowledge Base Explorer
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
              Each uploaded document keeps its own separate Knowledge Base, and saved Chat Home Q&amp;As live in their own standalone Knowledge Base.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              loadScopes();
              loadGraph(selectedScope.scope, selectedScope.docName);
            }}
            className="studio-btn-secondary self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Graph</span>
          </button>
        </div>

        {/* Namespace Switcher */}
        <div className="studio-card p-3.5 flex flex-wrap items-center gap-2">
          {scopes.map((sc) => {
            const isActive =
              sc.scope === selectedScope.scope && (sc.docName || '') === (selectedScope.docName || '');
            return (
              <button
                key={`${sc.scope}:${sc.docName}`}
                type="button"
                onClick={() => setSelectedScope({ scope: sc.scope, docName: sc.docName })}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? 'border-blue-500 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20 dark:bg-blue-500/20 dark:border-blue-400 dark:text-blue-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {sc.scope === 'chat' ? (
                  <MessageSquare className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                ) : (
                  <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                )}
                <span className="max-w-[200px] truncate">{sc.label}</span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {sc.qaCount} Q&amp;A • {sc.entityCount} Nodes
                </span>
              </button>
            );
          })}
        </div>

        {/* Graph + Inspector Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive Neural Graph Canvas */}
          <div className="lg:col-span-7 studio-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-xs font-bold text-[#0F172A] dark:text-white">
                  {graphData?.label || 'Knowledge Graph'}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {graphData
                    ? `${graphData.stats.totalNodes} nodes • ${graphData.stats.totalEdges} neural links • Mode: ${graphData.storageMode}`
                    : 'Loading graph...'}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500 inline-block" /> Hub
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block" /> Saved Q&amp;A
                </span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500 inline-block" /> Entity
                </span>
              </div>
            </div>

            {isLoading ? (
              <div className="h-80 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading neural graph...
              </div>
            ) : positionedNodes.length === 0 ? (
              <div className="h-80 flex flex-col items-center justify-center text-center p-6 text-xs text-slate-400 space-y-2">
                <Sparkles className="h-6 w-6 text-blue-400" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">No nodes in this Knowledge Base yet.</p>
                <p>
                  {selectedScope.scope === 'chat'
                    ? 'Ask a question in Chat and click "+ Save to KB" next to Diagnosis to populate your Chat Knowledge Base.'
                    : 'Ask questions or upload a document in Graph KB / Hybrid mode to build its entity & Q&A graph.'}
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto rounded-xl bg-slate-50/70 border border-slate-200/70 dark:bg-slate-950/70 dark:border-slate-800">
                <svg viewBox="0 0 680 400" className="w-full h-auto min-w-[300px]">
                  {(graphData?.edges || []).map((edge) => {
                    const src = nodeLookup[edge.source];
                    const tgt = nodeLookup[edge.target];
                    if (!src || !tgt) return null;
                    const highlighted =
                      connectedNodeIds.has(edge.source) && connectedNodeIds.has(edge.target);
                    return (
                      <line
                        key={edge.id}
                        x1={src.x}
                        y1={src.y}
                        x2={tgt.x}
                        y2={tgt.y}
                        stroke={highlighted ? '#3B82F6' : '#cbd5e1'}
                        strokeOpacity={highlighted ? 0.9 : 0.45}
                        strokeWidth={highlighted ? 2 : 1}
                      />
                    );
                  })}

                  {positionedNodes.map((n) => {
                    const isSel = n.id === selectedNodeId;
                    const isConnected = connectedNodeIds.has(n.id);
                    const fill =
                      n.type === 'document' || n.type === 'chat_hub'
                        ? '#2563EB'
                        : n.type === 'qa'
                        ? '#10b981'
                        : n.type === 'fact'
                        ? '#F43F5E'
                        : '#f59e0b';
                    const radius = n.type === 'document' || n.type === 'chat_hub' ? 24 : n.type === 'qa' ? 16 : 12;
                    return (
                      <g
                        key={n.id}
                        onClick={() => setSelectedNodeId(n.id)}
                        className="cursor-pointer"
                        opacity={!selectedNodeId || isConnected ? 1 : 0.35}
                      >
                        <circle
                          cx={n.x}
                          cy={n.y}
                          r={radius}
                          fill={fill}
                          stroke={isSel ? '#0f172a' : '#ffffff'}
                          strokeWidth={isSel ? 3 : 1.5}
                        />
                        <text
                          x={n.x}
                          y={n.y + radius + 13}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={isSel ? '700' : '600'}
                          fill="currentColor"
                          className="text-slate-700 dark:text-slate-200 select-none"
                        >
                          {n.label.length > 22 ? `${n.label.slice(0, 20)}..` : n.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* Right Panel: Node Inspector & Saved Q&As */}
          <div className="lg:col-span-5 space-y-4">
            <div className="studio-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Selected Node Inspector
                </span>
                {selectedNode && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {selectedNode.type}
                  </span>
                )}
              </div>
              {selectedNode ? (
                <div className="text-xs space-y-1.5">
                  <div className="font-bold text-[#0F172A] dark:text-white">{selectedNode.label}</div>
                  {selectedNode.summary && (
                    <p className="text-slate-500 dark:text-slate-400">{selectedNode.summary}</p>
                  )}
                  {selectedNode.question && (
                    <p className="font-semibold text-slate-700 dark:text-slate-200">Q: {selectedNode.question}</p>
                  )}
                  {selectedNode.answer && (
                    <p className="text-slate-600 line-clamp-4 dark:text-slate-300">{selectedNode.answer}</p>
                  )}
                  {selectedNode.text && (
                    <p className="text-slate-600 line-clamp-4 dark:text-slate-300">
                      [Page {selectedNode.page || 1}] {selectedNode.text}
                    </p>
                  )}
                  {selectedNode.entities && selectedNode.entities.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {selectedNode.entities.map((ent) => (
                        <span
                          key={ent}
                          className="rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300"
                        >
                          {ent}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Click any node in the graph to inspect details.</p>
              )}
            </div>

            <div className="studio-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Saved Q&amp;A Memory ({filteredQas.length})</span>
                </h3>
                <div className="relative w-44">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter Q&A or entity..."
                    className="studio-input w-full pl-7 pr-2 py-1 text-[11px]"
                  />
                </div>
              </div>

              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {filteredQas.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No saved Q&amp;A entries match this view.</p>
                ) : (
                  filteredQas.map((qa) => (
                    <div
                      key={qa.id}
                      onClick={() => setSelectedNodeId(qa.id)}
                      className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-1.5 cursor-pointer hover:border-blue-400 transition-colors dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-[#0F172A] dark:text-white">{qa.question}</div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard.writeText(qa.answer);
                              addToast('Copied saved answer!', 'info');
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded"
                            title="Copy Answer"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteNode(qa.id);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            title="Remove from Knowledge Base"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-3 dark:text-slate-300">{qa.answer}</p>
                      {qa.entities.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {qa.entities.slice(0, 5).map((ent) => (
                            <span
                              key={ent}
                              className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                            >
                              {ent}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
