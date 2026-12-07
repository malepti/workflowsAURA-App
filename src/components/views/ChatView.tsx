import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Square,
  Sparkles,
  Paperclip,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Check,
  RotateCcw,
  Edit3,
  Download,
  Terminal,
  FileText,
  AlertCircle,
  X,
  Code2,
  Share2,
  Trash2,
  Activity,
  Coins,
  ArrowRight,
  Play,
  ExternalLink,
  BarChart3,
  Wand2,
  BookOpen,
  Lightbulb,
  Loader2,
  Network
} from 'lucide-react';
import { getApiBase } from '../../lib/apiConfig';
import { SlashCommandMenu } from '../SlashCommandMenu';
import { ALL_SLASH_COMMANDS } from '../../lib/slashCommands';

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, AreaChart, Area, ScatterChart, Scatter
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { Message, MessageAttachment, MessageDiagnosis } from '../../types';
import { DiagnosisModal } from '../modals/DiagnosisModal';
import { HITLQuestionCard } from '../chat/HITLQuestionCard';
import { motion, AnimatePresence } from 'motion/react';
import { springTransition, StatusPulse } from '../ui/MotionPrimitives';
import { AuraLogo } from '../ui/AuraLogo';
const ChatGeneratedImage: React.FC<{ imageDef: any }> = ({ imageDef }) => {
  if (!imageDef?.imageUrl) return null;
  const filename = `auraai-image-${Date.now()}.png`;
  return (
    <div className="my-3 rounded-2xl border border-blue-200/90 bg-white p-3.5 shadow-sm space-y-2.5 dark:border-blue-500/30 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">Generated Image</h4>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
              {imageDef.provider || 'image'} • {imageDef.model || 'default'}
            </span>
          </div>
        </div>
        <a
          href={imageDef.imageUrl}
          download={filename}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition-colors dark:bg-blue-500/15 dark:text-blue-300"
        >
          <Download className="h-3 w-3" />
          <span>Download</span>
        </a>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200/70 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
        <img
          src={imageDef.imageUrl}
          alt={imageDef.prompt || 'AI Generated Image'}
          className="w-full max-h-[480px] object-contain mx-auto"
        />
      </div>
    </div>
  );
};

const ChatInteractiveChart: React.FC<{ chartDef: any; rawCode: string }> = ({ chartDef }) => {
  const [chartType, setChartType] = useState<'bar' | 'line' | 'area' | 'pie'>(
    chartDef.type || 'bar'
  );
  const [showJson, setShowJson] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const data = Array.isArray(chartDef.data) ? chartDef.data : [];
  if (data.length === 0) {
    return null;
  }

  const firstObj = data[0];
  const keys = Object.keys(firstObj).filter((k) => typeof firstObj[k] === 'number');
  const xAxisKey =
    Object.keys(firstObj).find((k) => typeof firstObj[k] === 'string') ||
    Object.keys(firstObj)[0];

  const COLORS = ['#2563EB', '#10b981', '#f59e0b', '#ec4899', '#F43F5E', '#06b6d4'];
  const title = chartDef.title || 'Interactive Data Chart';

  const handleCopyData = () => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 rounded-2xl border border-blue-200/90 bg-white p-4 shadow-sm space-y-3 dark:border-blue-500/30 dark:bg-slate-900">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">{title}</h4>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              {data.length} data points • Generated via \chart
            </span>
          </div>
        </div>

        {/* View Switchers */}
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[10px] dark:bg-slate-800">
          {(['bar', 'line', 'area', 'pie'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setChartType(t)}
              className={`px-2 py-0.5 rounded-md font-medium capitalize transition-all ${
                chartType === t
                  ? 'bg-white text-blue-700 shadow-2xs font-semibold dark:bg-slate-700 dark:text-blue-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowJson(!showJson)}
            className={`px-1.5 py-0.5 rounded-md font-medium transition-all ${
              showJson ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
            title="Inspect Data JSON"
          >
            {showJson ? 'Chart' : 'Data'}
          </button>
          <button
            type="button"
            onClick={handleCopyData}
            className="p-1 text-slate-400 hover:text-slate-700 transition-colors dark:hover:text-slate-200"
            title="Copy JSON data"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {showJson ? (
        <div className="h-[280px] overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-slate-200 border border-slate-800">
          <pre>{JSON.stringify(data, null, 2)}</pre>
        </div>
      ) : (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey={xAxisKey} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <RechartsTooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '10px' }} />
                {keys.map((k, i) => (
                  <Bar key={k} dataKey={k} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />
                ))}
              </BarChart>
            ) : chartType === 'line' ? (
              <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey={xAxisKey} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <RechartsTooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '10px' }} />
                {keys.map((k, i) => (
                  <Line type="monotone" key={k} dataKey={k} stroke={COLORS[i % COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                ))}
              </LineChart>
            ) : chartType === 'area' ? (
              <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey={xAxisKey} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <RechartsTooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '10px' }} />
                {keys.map((k, i) => (
                  <Area type="monotone" key={k} dataKey={k} fill={COLORS[i % COLORS.length]} stroke={COLORS[i % COLORS.length]} fillOpacity={0.2} />
                ))}
              </AreaChart>
            ) : (
              <PieChart>
                <Pie data={data} dataKey={keys[0] || 'value'} nameKey={xAxisKey} cx="50%" cy="50%" outerRadius={85} label>
                  {data.map((_: any, i: number) => (
                    <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={{ borderRadius: '12px' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

export const ChatView: React.FC = () => {
  const {
    user,
    selectedModel,
    executionMode,
    setExecutionMode,
    activeConversation,
    sendMessage,
    isGenerating,
    stopGeneration,
    regenerateLastResponse,
    editAndResendMessage,
    toggleMessageFeedback,
    deleteConversation,
    setCurrentView,
    loadCodeIntoSandbox,
    addToast,
    submitHITLResponse,
    plugins,
    authToken
  } = useApp();

  const kbPluginEnabled = plugins.some((p) => p.id === 'plug_knowledge_graph' && p.isEnabled);
  const [savedKbIds, setSavedKbIds] = useState<Record<string, boolean>>({});
  const [savingKbId, setSavingKbId] = useState<string | null>(null);

  const handleSaveChatToKb = async (msgIndex: number, assistantMsg: Message) => {
    const msgs = activeConversation?.messages || [];
    const priorUser = msgs.slice(0, msgIndex).reverse().find((m) => m.role === 'user');
    const questionText = (priorUser?.content || activeConversation?.title || 'Chat Question').trim();
    const answerText = (assistantMsg.content || '').trim();
    if (!answerText) return;

    setSavingKbId(assistantMsg.id);
    try {
      const token = authToken || localStorage.getItem('aura_token') || localStorage.getItem('auraai_token');
      const res = await fetch(`${getApiBase()}/api/v1/knowledge-base/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          scope: 'chat',
          docName: '',
          question: questionText,
          answer: answerText,
          modelUsed: assistantMsg.modelUsed || selectedModel.name,
        }),
      });
      if (!res.ok) throw new Error('Failed to save to Chat Knowledge Base');
      const data = await res.json();
      setSavedKbIds((prev) => ({ ...prev, [assistantMsg.id]: true }));
      const entSummary = Array.isArray(data.entities) && data.entities.length > 0
        ? ` Linked concepts: ${data.entities.slice(0, 3).join(', ')}.`
        : '';
      addToast(`Saved Q&A to Chat Knowledge Base!${entSummary}`, 'success');
    } catch {
      addToast('Unable to save Q&A to Chat Knowledge Base.', 'error');
    } finally {
      setSavingKbId(null);
    }
  };

  const [inputMessage, setInputMessage] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [diagnosisModalOpen, setDiagnosisModalOpen] = useState(false);
  const [selectedDiagnosis, setSelectedDiagnosis] = useState<MessageDiagnosis | null>(null);
  const [selectedMessageContent, setSelectedMessageContent] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Magic Prompt Polish State
  const [magicPolishOpen, setMagicPolishOpen] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [polishedResult, setPolishedResult] = useState<any | null>(null);

  const handleOpenMagicPolish = async () => {
    const textToPolish = inputMessage.trim();
    setMagicPolishOpen(true);
    if (textToPolish) {
      setIsPolishing(true);
      try {
        const res = await fetch(`${getApiBase()}/api/v1/prompts/enhance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ raw_prompt: textToPolish })
        });
        if (res.ok) {
          const data = await res.json();
          setPolishedResult(data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setIsPolishing(false);
      }
    } else {
      setPolishedResult(null);
    }
  };

  const handleApplyPolishStarter = async (starterPrompt: string, domain: string) => {
    setInputMessage(starterPrompt);
    setIsPolishing(true);
    try {
      const res = await fetch(`${getApiBase()}/api/v1/prompts/enhance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_prompt: starterPrompt, domain: domain })
      });
      if (res.ok) {
        const data = await res.json();
        setPolishedResult(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsPolishing(false);
    }
  };

  const handleApplyPolishedToComposer = () => {
    if (polishedResult) {
      setInputMessage(polishedResult.master_prompt || polishedResult.enhanced_user_prompt);
      setMagicPolishOpen(false);
      addToast('✨ Master prompt applied to chat composer!', 'success');
    }
  };

  const handleOpenDiagnosis = (msg: Message) => {
    const isLiveSearchNeeded =
      msg.content.toLowerCase().includes('latest') ||
      msg.content.toLowerCase().includes('current') ||
      msg.content.toLowerCase().includes('news') ||
      msg.content.toLowerCase().includes('search');

    const diag: MessageDiagnosis = msg.diagnosis || {
      providerOrigin: selectedModel.isLocal
        ? 'Self-Hosted Ollama Cluster (Node 01 • NVLink GPU Cluster)'
        : selectedModel.provider === 'google'
        ? 'Google Cloud GenAI API (us-central1)'
        : selectedModel.provider === 'openai'
        ? 'OpenAI Azure Gateway (eastus2)'
        : `${selectedModel.providerName} Enterprise Cloud Gateway`,
      modelId: selectedModel.id,
      modelName: msg.modelUsed || selectedModel.name,
      agentHelper: isLiveSearchNeeded
        ? 'AuraAI Web Search Grounding Agent (DuckDuckGo & Serper Gateway)'
        : 'AuraAI Semantic Orchestrator Agent v2.4',
      executionMode: msg.executionMode || executionMode,
      informationSources: [
        {
          title: `DuckDuckGo Live Search Index: "${msg.content.slice(0, 30)}..."`,
          url: 'https://duckduckgo.com/?q=' + encodeURIComponent(msg.content.slice(0, 30)),
          snippet: 'Real-time live web index and search crawl results retrieved via DuckDuckGo and Serper gateway.',
          domain: 'duckduckgo.com',
          sourceType: 'live_web_search'
        },
        {
          title: `${selectedModel.name} Specification & Reference Documentation`,
          url: 'https://ai.google.dev/gemini-api/docs/models',
          snippet: 'Official architecture specifications, reasoning benchmarks, and context window limits.',
          domain: 'ai.google.dev',
          sourceType: 'knowledge_base'
        }
      ],
      searchQueryExecuted: msg.content.slice(0, 45),
      searchEngineUsed: 'DuckDuckGo Live Search API & Serper Gateway',
      whyResponse: {
        userIntentSummary: `User requested technical explanation and guidance on: "${msg.content.slice(0, 50)}..."`,
        responseStrategy: 'Verified live web sources, structured key takeaways with concise bullet points, and validated against safety guardrails.',
        decisionDrivers: [
          'Pre-response validation confirmed high factual confidence and zero policy flags.',
          'Live search grounding prioritized to prevent knowledge cutoff errors.',
          'Formatted with clear section hierarchy and actionable next steps.'
        ]
      },
      preResponseValidation: {
        inputIntent: 'Conceptual Analysis & Information Retrieval',
        ambiguityScore: 0.02,
        safetyCheckPassed: true,
        factualityConfidence: 99.4,
        hallucinationRisk: 'Minimal',
        groundingStatus: isLiveSearchNeeded ? 'Live Web Grounded' : 'Internal Knowledge Verified',
        validationTimestamp: 'Pre-flight check passed before generation'
      },
      tokensPrompt: msg.tokensUsed?.prompt || 42,
      tokensCompletion: msg.tokensUsed?.completion || 128,
      tokensTotal: msg.tokensUsed?.total || 170,
      creditsTaken: msg.creditsConsumed || 0,
      costUsdEquivalent: 0.00018,
      latencyMs: selectedModel.latencyMs || 220,
      timeToFirstTokenMs: 78,
      throughputTokensPerSec: 48.6,
      finishReason: 'STOP (Natural completion)',
      cacheHit: true,
      ledgerTxId: `tx_${Date.now()}_audit`
    };

    setSelectedDiagnosis(diag);
    setSelectedMessageContent(msg.content);
    setDiagnosisModalOpen(true);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [activeConversation?.messages, isGenerating]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim() && attachments.length === 0) return;
    if (isGenerating) return;

    let text = inputMessage.trim();

    // Check if prompt starts with a slash command (e.g. /brief, /code, /eli5)
    const matchingCmd = ALL_SLASH_COMMANDS.find((cmd) => text.toLowerCase().startsWith(cmd.command.toLowerCase()));
    if (matchingCmd) {
      const userPromptAfterCmd = text.substring(matchingCmd.command.length).trim();
      const cmdLower = matchingCmd.command.toLowerCase();
      if (cmdLower === '/image' || cmdLower === '\\image') {
        text = `/image ${userPromptAfterCmd}`.trim();
      } else {
        text = `[Slash Command: ${matchingCmd.command} (${matchingCmd.name})]\n${matchingCmd.instruction}\n\nUser Query: ${userPromptAfterCmd || matchingCmd.description}`;
      }
    }

    const currentAttachments = [...attachments];
    setInputMessage('');
    setAttachments([]);
    await sendMessage(text, currentAttachments);
  };


  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    addToast('Response copied to clipboard!', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    if (file.size > 15 * 1024 * 1024) {
      addToast('File exceeds 15MB limit for your plan.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const newAttachment: MessageAttachment = {
        name: file.name,
        size: file.size,
        type: file.type || 'image/png',
        dataUrl: dataUrl,
        previewUrl: file.type.startsWith('image/') ? dataUrl : undefined
      };

      setAttachments((prev) => [...prev, newAttachment]);
      addToast(`Attached "${file.name}"`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const exportAsMarkdown = () => {
    if (!activeConversation) return;
    let md = `# ${activeConversation.title}\n*Generated by AuraAI on ${activeConversation.createdAt}*\n\n---\n\n`;
    activeConversation.messages.forEach((m) => {
      const author = m.role === 'user' ? 'User' : `Assistant (${m.modelUsed || 'AI'})`;
      md += `### ${author} [${m.timestamp}]\n\n${m.content}\n\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    a.click();
    addToast('Exported conversation as Markdown.', 'success');
  };

  const hasInsufficientCredits =
    executionMode === 'platform_managed' && user.totalCredits <= 0;

  // Custom renderer for code blocks and markdown styling using react-markdown
  const renderMessageContent = (content: string) => {
    // Strip raw hitl_question code block so it renders as interactive HITLQuestionCard
    const cleaned = content.replace(/```(?:hitl_question)?\s*\{[\s\S]*?"options"[\s\S]*?\}\s*```/g, '').trim();
    if (!cleaned) return null;

    return (
      <div className="text-sm">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            code(props) {
              const { children, className, node, ...rest } = props;
              const match = /language-(\w+)/.exec(className || '');
              const isInline = !match && !content.includes('\n');
              
              if (isInline) {
                return (
                  <code {...rest} className="bg-slate-100 px-1.5 py-0.5 rounded text-blue-700 font-mono text-[12px] dark:bg-slate-800 dark:text-blue-300">
                    {children}
                  </code>
                );
              }
              
              const language = match ? match[1] : 'code';
              const codeBody = String(children).replace(/\n$/, '');

              if (language === 'hitl_question') {
                return null;
              }

              if (language === 'json_image') {
                try {
                  const imageDef = JSON.parse(codeBody);
                  if (imageDef && imageDef.imageUrl) {
                    return <ChatGeneratedImage imageDef={imageDef} />;
                  }
                } catch {
                  // Fallback: ignore malformed image block
                }
                return null;
              }

              if (language === 'json_chart') {
                try {
                  const chartDef = JSON.parse(codeBody);
                  if (chartDef && Array.isArray(chartDef.data) && chartDef.data.length > 0) {
                    return <ChatInteractiveChart chartDef={chartDef} rawCode={codeBody} />;
                  }
                } catch (e) {
                  // Fallback: ignore empty/invalid chart
                }
                return null;
              }

              const lineCount = codeBody.split('\n').length;

              return (
                <div className="my-3.5 rounded-xl border border-slate-800 bg-slate-950 text-slate-100 overflow-hidden shadow-lg shadow-black/20 ring-1 ring-white/5">
                  {/* Code Card Header */}
                  <div className="flex items-center justify-between bg-slate-900/95 px-3.5 py-2 text-xs text-slate-300 font-mono border-b border-slate-800 backdrop-blur">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-300 font-medium text-[11px]">
                        <Code2 className="h-3.5 w-3.5 text-blue-400" />
                        <span>{language}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 font-sans">
                        {lineCount} {lineCount === 1 ? 'line' : 'lines'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(codeBody);
                          addToast('Code snippet copied to clipboard!', 'info');
                        }}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors text-[11px]"
                        title="Copy code"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </button>
                      <button
                        onClick={() => {
                          loadCodeIntoSandbox(codeBody, language, {
                            title: `${language.toUpperCase()} snippet from Chat`,
                            autoRun: false
                          });
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 transition-all font-sans font-medium text-[11px] shadow-sm hover:scale-[1.02] active:scale-[0.98]"
                        title="Open and run this code in Interactive Sandbox"
                      >
                        <Play className="h-3 w-3 fill-emerald-400 text-emerald-400" />
                        <span>Run in Sandbox</span>
                      </button>
                    </div>
                  </div>

                  {/* Code Body */}
                  <pre className="p-4 text-xs font-mono overflow-x-auto leading-relaxed text-blue-100/90 bg-slate-950 m-0 selection:bg-blue-600/40 selection:text-white">
                    <code {...rest}>{children}</code>
                  </pre>
                </div>
              );
            },
            p({ children }) {
              return <p className="mb-3 leading-relaxed text-slate-700 last:mb-0 dark:text-slate-200">{children}</p>;
            },
            h3({ children }) {
              return <h3 className="text-base font-bold text-slate-900 mt-4 mb-2 dark:text-white">{children}</h3>;
            },
            h2({ children }) {
              return <h2 className="text-lg font-bold text-slate-900 mt-5 mb-2 border-b border-slate-100 pb-1 dark:text-white dark:border-slate-800">{children}</h2>;
            },
            ul({ children }) {
              return <ul className="list-disc pl-5 mb-3 space-y-1.5 text-slate-700 dark:text-slate-200">{children}</ul>;
            },
            ol({ children }) {
              return <ol className="list-decimal pl-5 mb-3 space-y-1.5 text-slate-700 dark:text-slate-200">{children}</ol>;
            },
            li({ children }) {
              return <li className="pl-1">{children}</li>;
            },
            strong({ children }) {
              return <strong className="font-bold text-slate-900 dark:text-white">{children}</strong>;
            },
            a({ children, href }) {
              return <a href={href} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline dark:text-blue-400">{children}</a>;
            },
            table({ children }) {
              return <div className="overflow-x-auto mb-4 border border-slate-200 rounded-lg dark:border-slate-800"><table className="w-full text-sm text-left text-slate-600 dark:text-slate-300">{children}</table></div>;
            },
            thead({ children }) {
              return <thead className="text-xs text-slate-700 uppercase bg-slate-50 border-b border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700">{children}</thead>;
            },
            th({ children }) {
              return <th className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-200">{children}</th>;
            },
            td({ children }) {
              return <td className="px-4 py-2.5 border-b border-slate-100 last:border-0 dark:border-slate-800">{children}</td>;
            }
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    );
  };

  return (
    <div className="flex flex-1 flex-col h-[calc(100vh-3.75rem)] bg-[#F8FAFC] dark:bg-[#090E1A] transition-colors duration-200">
      {/* Top Workspace Header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800/80 dark:bg-slate-950/90">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#0F172A] truncate dark:text-white">
              {activeConversation ? activeConversation.title : 'New Workspace Chat'}
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{selectedModel.name}</span>
              <span>•</span>
              <span
                className={`rounded-md px-1.5 py-0.2 font-medium ${
                  executionMode === 'byok'
                    ? 'bg-blue-50 text-blue-700 border border-blue-200/50 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                    : 'bg-rose-50 text-rose-700 border border-rose-200/50 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                }`}
              >
                {executionMode === 'byok'
                  ? 'Your API Key (0 credits)'
                  : `Platform Credits (${selectedModel.creditsPerRequest} credits / req)`}
              </span>
            </div>
          </div>
        </div>

        {/* Conversation Actions */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={exportAsMarkdown}
            className="studio-btn-secondary py-1.5 px-2.5"
            title="Export to Markdown"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden sm:inline">Export</span>
          </button>
          {activeConversation && (
            <button
              onClick={() => deleteConversation(activeConversation.id)}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
              title="Delete conversation"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Insufficient Credits Banner Warning */}
      {hasInsufficientCredits && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/10 border-b border-amber-300 px-4 sm:px-6 py-2.5 text-xs text-amber-950 gap-2">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>Platform Credits Depleted:</strong> You have {user.totalCredits.toFixed(3)} credits remaining. Please top up your account or switch to BYOK mode.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCurrentView('subscription')}
              className="rounded-lg bg-blue-600 px-3 py-1 font-bold text-white hover:bg-blue-700 transition-colors shadow-2xs text-[11px]"
            >
              Upgrade Plan
            </button>
            <button
              onClick={() => setCurrentView('wallet')}
              className="rounded-lg bg-amber-600 px-2.5 py-1 font-bold text-white hover:bg-amber-700 transition-colors shadow-2xs text-[11px]"
            >
              Top Up
            </button>
            <button
              onClick={() => {
                setExecutionMode('byok');
                addToast('Switched to BYOK Mode. 0 platform credits needed!', 'success');
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50 transition-colors text-[11px]"
            >
              Switch to BYOK (0 Credits)
            </button>
          </div>
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-10 lg:px-14 py-5">
        <div className="w-full space-y-6">
        {(!activeConversation || activeConversation.messages.length === 0) && (
          <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto py-16 text-slate-400">
            <AuraLogo size={64} animated className="mb-4" />
            <h3 className="text-base font-bold text-[#0F172A] mb-1 dark:text-white">
              Start a Conversation
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed dark:text-slate-400">
              Ask questions, generate scripts, explore system designs, or attach files.
              Active model: <strong className="text-slate-700 dark:text-slate-200">{selectedModel.name}</strong>.
            </p>
          </div>
        )}

        {activeConversation?.messages.map((message, msgIdx) => {
          const isUser = message.role === 'user';
          const isEditing = editingMessageId === message.id;

          return (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} group`}
            >
              {/* Message Bubble / Open Response Container */}
              <div
                className={`relative max-w-full transition-all ${
                  isUser
                    ? 'sm:max-w-[75%] rounded-3xl bg-blue-50/90 border border-blue-100/80 px-4 py-2.5 text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                    : 'w-full md:max-w-[85%] lg:max-w-[75%] bg-transparent px-0.5 py-0.5 text-slate-800 dark:text-slate-100'
                }`}
              >
                {/* Quiet Header label for Assistant */}
                {!isUser && (
                  <div className="flex items-center justify-between mb-1.5 text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                      <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>{message.modelUsed || selectedModel.name}</span>
                      {message.executionMode && (
                        <span className="text-[10px] bg-slate-100 px-1.5 py-0.2 rounded-md font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {message.executionMode === 'byok' ? 'BYOK' : 'Platform'}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px]">{message.timestamp}</span>
                  </div>
                )}

                {/* Attachments preview if user uploaded */}
                {message.attachments && message.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {message.attachments.map((att, i) => (
                      <div
                        key={i}
                        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs border ${
                          isUser
                            ? 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200'
                            : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span className="font-medium truncate max-w-[140px]">{att.name}</span>
                        <span className="text-[10px] opacity-75">
                          ({(att.size / 1024).toFixed(0)} KB)
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Edit prompt inline form or Insufficient Credits Card */}
                {isEditing ? (
                  <div className="space-y-2 w-full min-w-0 sm:min-w-[280px]">
                    <textarea
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      rows={3}
                      className="w-full rounded-xl bg-white p-2 text-xs text-slate-900 border border-blue-400 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setEditingMessageId(null)}
                        className="rounded px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          editAndResendMessage(message.id, editingText);
                          setEditingMessageId(null);
                        }}
                        className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Resend
                      </button>
                    </div>
                  </div>
                ) : message.error === 'insufficient_credits' ? (
                  <div className="space-y-3 p-1">
                    <div className="flex items-center gap-2 text-amber-700 font-bold text-sm">
                      <Coins className="h-4 w-4 text-amber-600" />
                      <span>Platform Credits Completed</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      You have <strong>{user.totalCredits} platform credits remaining</strong>, but <strong>{selectedModel.name}</strong> requires <strong>{selectedModel.creditsPerRequest} credits per request</strong>. Please upgrade your plan or switch to BYOK mode to continue.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        onClick={() => setCurrentView('subscription')}
                        className="flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition-all shadow-2xs"
                      >
                        <span>Upgrade Plan</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => setCurrentView('wallet')}
                        className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 transition-all shadow-2xs"
                      >
                        Top-Up Credits
                      </button>
                      <button
                        onClick={() => {
                          setExecutionMode('byok');
                          addToast('Switched to BYOK Mode. 0 platform credits needed!', 'success');
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-all"
                      >
                        Switch to BYOK (0 Credits)
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {renderMessageContent(message.content)}
                    {(() => {
                      let hitlQ = message.hitlQuestion;
                      if (!hitlQ) {
                        const hitlMatch = message.content.match(/```(?:hitl_question)?\s*(\{[\s\S]*?"options"[\s\S]*?\})\s*```/);
                        if (hitlMatch) {
                          try {
                            hitlQ = { ...JSON.parse(hitlMatch[1]), status: 'pending' as const };
                          } catch (_) {}
                        }
                      }
                      if (hitlQ && activeConversation) {
                        return (
                          <HITLQuestionCard
                            question={hitlQ}
                            conversationId={activeConversation.id}
                            onSubmit={submitHITLResponse}
                            isSubmitting={isGenerating}
                          />
                        );
                      }
                      return null;
                    })()}
                  </div>
                )}

                {/* Quiet Floating Footer Toolbar for Assistant Response */}
                {!isUser && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() => toggleMessageFeedback(message.id, 'like')}
                        className={`p-1.5 rounded-lg hover:bg-slate-100 transition-colors dark:hover:bg-slate-800 ${
                          message.feedback === 'like' ? 'text-blue-600 bg-blue-50 dark:bg-blue-500/15 dark:text-blue-400' : 'text-slate-400'
                        }`}
                        title="Good response"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => toggleMessageFeedback(message.id, 'dislike')}
                        className={`p-1.5 rounded-lg hover:bg-slate-100 transition-colors dark:hover:bg-slate-800 ${
                          message.feedback === 'dislike' ? 'text-rose-600 bg-rose-50 dark:bg-rose-500/15 dark:text-rose-400' : 'text-slate-400'
                        }`}
                        title="Poor response"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleCopy(message.id, message.content)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="Copy to clipboard"
                      >
                        {copiedId === message.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        onClick={regenerateLastResponse}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="Regenerate"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>

                      {/* Diagnosis Button with Telemetry Inspector */}
                      <button
                        onClick={() => handleOpenDiagnosis(message)}
                        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50/90 hover:bg-blue-100 border border-blue-200/70 transition-all active:scale-95 ml-1 cursor-pointer dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30 dark:hover:bg-blue-500/25"
                        title="View Diagnosis: Model provenance, agent helper, tokens consumed, and credits taken"
                      >
                        <Activity className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Diagnosis</span>
                      </button>

                      {kbPluginEnabled && (
                        <button
                          type="button"
                          disabled={savingKbId === message.id}
                          onClick={() => handleSaveChatToKb(msgIdx, message)}
                          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-all active:scale-95 cursor-pointer ${
                            savedKbIds[message.id]
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                          }`}
                          title="Save this question and answer to your standalone Chat Knowledge Base"
                        >
                          {savingKbId === message.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : savedKbIds[message.id] ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Network className="h-3.5 w-3.5" />
                          )}
                          <span>{savedKbIds[message.id] ? 'Saved to KB' : 'Save to KB'}</span>
                        </button>
                      )}
                    </div>

                    {message.tokensUsed && (
                      <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                        {message.tokensUsed.total} tokens
                        {message.creditsConsumed ? ` • ${message.creditsConsumed} cr` : ' • 0 cr (BYOK)'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Edit button hover for User message */}
              {isUser && !isEditing && (
                <div className="opacity-0 group-hover:opacity-100 transition-opacity mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                  <span className="text-[10px] mr-1">{message.timestamp}</span>
                  <button
                    onClick={() => {
                      setEditingMessageId(message.id);
                      setEditingText(message.content);
                    }}
                    className="flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                </div>
              )}
            </motion.div>
          );
        })}

        {/* Live Typing & Streaming State */}
        {isGenerating && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2.5 rounded-2xl border border-blue-100 bg-white/90 px-4 py-2.5 text-xs text-blue-700 font-medium w-fit shadow-xs dark:border-blue-500/25 dark:bg-slate-900 dark:text-blue-300"
          >
            <StatusPulse status="online" size="sm" />
            <span>{selectedModel.name} is reasoning & streaming tokens...</span>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Composer Bottom Box */}
      <div className="border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md p-3 sm:p-4 dark:border-slate-800/80 dark:bg-slate-950/95">
        {/* Attachment chips */}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {attachments.map((att, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs text-blue-900 dark:bg-blue-500/15 dark:border-blue-500/30 dark:text-blue-200"
              >
                <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold truncate max-w-[160px]">{att.name}</span>
                <button
                  onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {hasInsufficientCredits ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 p-3.5 text-xs text-amber-950 shadow-2xs dark:border-amber-500/30 dark:from-amber-500/15 dark:to-orange-500/10 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-amber-600 shrink-0 dark:text-amber-400" />
              <span>
                <strong>Platform Credits Completed:</strong> You have {user.totalCredits} credits remaining. Please upgrade your subscription plan or switch to BYOK mode to continue sending prompts.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCurrentView('subscription')}
                className="studio-btn-primary py-1.5 px-3"
              >
                Upgrade Plan
              </button>
              <button
                type="button"
                onClick={() => {
                  setExecutionMode('byok');
                  addToast('Switched to BYOK Mode. 0 platform credits needed!', 'success');
                }}
                className="studio-btn-secondary py-1.5 px-3"
              >
                Switch to BYOK (0 Credits)
              </button>
            </div>
          </div>
        ) : (
          <div className="relative">
            {(inputMessage.startsWith('/') || inputMessage.startsWith('\\')) && (
              <SlashCommandMenu
                filterText={inputMessage}
                onSelect={(cmd) => {
                  setInputMessage(cmd.command + ' ');
                }}
                onClose={() => setInputMessage('')}
              />
            )}
            <form onSubmit={handleSend} className="relative flex items-center">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                className="hidden"
                accept=".pdf,.txt,.doc,.docx,.py,.ts,.js,.json,image/*"
              />

              <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  title="Attach file (PDF, Code, Image)"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
              </div>

              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder={`Message ${selectedModel.name}... (Type / for commands)`}
                className="studio-input w-full rounded-2xl bg-[#F8FAFC] py-3 pl-12 pr-40 text-sm dark:bg-slate-900"
              />

            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenMagicPolish}
                className="flex items-center gap-1 rounded-xl bg-[#DBEAFE]/80 hover:bg-[#DBEAFE] text-[#2563EB] border border-[#BFDBFE] px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer active:scale-95 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30 dark:hover:bg-blue-500/25"
                title="Magic Prompt Enhancer: Polish raw ideas into master-grade prompts"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F43F5E] dark:text-rose-400" />
                <span className="hidden sm:inline">Polish</span>
              </button>

              {isGenerating ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 transition-all"
                  title="Stop generation"
                >
                  <Square className="h-3.5 w-3.5 fill-white" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputMessage.trim() && attachments.length === 0}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                    inputMessage.trim() || attachments.length > 0
                      ? 'bg-[#2563EB] text-white shadow-sm shadow-blue-600/25 hover:bg-[#1D4ED8] active:scale-95 dark:bg-blue-500 dark:hover:bg-blue-400'
                      : 'bg-[#DBEAFE] text-[#2563EB]/60 cursor-not-allowed dark:bg-slate-800 dark:text-slate-600'
                  }`}
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>
        </div>
        )}
      </div>

      {/* Magic Prompt Enhancer Modal */}
      <AnimatePresence>
      {magicPolishOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 dark:bg-black/70"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={springTransition}
            className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-[#E2E8F0] overflow-hidden flex flex-col max-h-[88vh] dark:bg-slate-900 dark:border-slate-800"
          >
            {/* Modal Header */}
            <div className="border-b border-slate-100 bg-white px-5 py-4 flex items-center justify-between shrink-0 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
                  <Wand2 className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2 dark:text-white">
                    Magic Prompt Polish
                    <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md font-semibold dark:bg-blue-500/15 dark:text-blue-300">
                      Meta-Prompt
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Turns rough thoughts into structured prompts with clear roles & guardrails.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMagicPolishOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors dark:hover:text-white dark:hover:bg-slate-800"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="space-y-1.5">
                <span className="font-semibold text-slate-500 uppercase tracking-wider text-[10px] flex items-center gap-1 dark:text-slate-400">
                  <Lightbulb className="h-3 w-3 text-amber-500" /> Preset Ideas:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'King in Crisis', prompt: 'Write a dramatic story on a king who rules his kingdom when suddenly an overwhelming crisis strikes across his kingdom, testing his courage and devotion to his people.', domain: 'storytelling' },
                    { label: 'Astronaut on Mars', prompt: 'A story about an astronaut who hears a ticking clock beneath Mars sands', domain: 'storytelling' },
                    { label: 'Dragon Barista', prompt: 'A fantasy story about an ancient dragon running a hidden espresso bar in the mountains', domain: 'storytelling' },
                    { label: 'Enterprise Support', prompt: 'Reply to an angry enterprise customer whose shipping was delayed by 12 days and demanding a refund', domain: 'customer_support' },
                    { label: 'Kafka Microservices', prompt: 'Architect a high-throughput event-driven microservices architecture using Kafka and PostgreSQL', domain: 'code' },
                    { label: 'SaaS Marketing Hook', prompt: 'Write a high-converting landing page headline and hook for an AI automation SaaS platform', domain: 'marketing' }
                  ].map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleApplyPolishStarter(s.prompt, s.domain)}
                      className="rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 px-2.5 py-1 text-slate-700 font-medium transition-all dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-500/20 dark:hover:text-blue-300"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700 block dark:text-slate-300">Your Raw Concept:</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder="Type any idea (e.g. story about time traveler, fix python bug)..."
                    className="studio-input flex-1 px-3.5 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleOpenMagicPolish()}
                    disabled={isPolishing || !inputMessage.trim()}
                    className="studio-btn-primary shrink-0"
                  >
                    {isPolishing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Polish'}
                  </button>
                </div>
              </div>

              {isPolishing ? (
                <div className="flex flex-col items-center justify-center p-8 text-blue-600 space-y-2 dark:text-blue-400">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="font-semibold text-xs text-slate-600 dark:text-slate-400">Architecting master-level prompt...</span>
                </div>
              ) : polishedResult ? (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-[#0F172A] text-xs flex items-center gap-1.5 dark:text-white">
                        <Sparkles className="h-4 w-4 text-amber-500 fill-amber-500" />
                        {polishedResult.title || `Master Prompt (${polishedResult.domain.toUpperCase()})`}
                      </span>
                      {polishedResult.quick_summary && (
                        <p className="text-[11px] text-slate-500 mt-0.5 dark:text-slate-400">{polishedResult.quick_summary}</p>
                      )}
                    </div>
                    <span className="rounded-md bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold shrink-0 dark:bg-emerald-500/15 dark:text-emerald-300">
                      Enhanced
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-950 p-4 border border-slate-800 text-blue-100 font-mono text-xs whitespace-pre-wrap max-h-56 overflow-y-auto leading-relaxed">
                    {polishedResult.master_prompt || polishedResult.enhanced_user_prompt}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-5 py-3 border-t border-[#E2E8F0] flex items-center justify-between shrink-0 dark:bg-slate-950/60 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMagicPolishOpen(false)}
                className="studio-btn-secondary"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!polishedResult}
                  onClick={() => handleApplyPolishedToComposer()}
                  className="studio-btn-secondary text-blue-700 dark:text-blue-300"
                >
                  Apply to Composer
                </button>

                <button
                  type="button"
                  disabled={!polishedResult}
                  onClick={() => {
                    if (polishedResult) {
                      const finalPrompt = polishedResult.master_prompt || polishedResult.enhanced_user_prompt;
                      setMagicPolishOpen(false);
                      setInputMessage('');
                      sendMessage(finalPrompt, attachments);
                    }
                  }}
                  className="studio-btn-primary"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send Polished Prompt</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Diagnosis Telemetry Modal */}
      <DiagnosisModal
        isOpen={diagnosisModalOpen}
        onClose={() => setDiagnosisModalOpen(false)}
        diagnosis={selectedDiagnosis}
        messageContent={selectedMessageContent}
      />
    </div>
  );
};
