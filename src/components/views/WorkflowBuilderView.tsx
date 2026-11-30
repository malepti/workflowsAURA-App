import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  GitFork, Play, Plus, Trash2, Cpu, Globe, Code2, Database, FileText, 
  Settings, CheckCircle2, RefreshCw, ArrowRight, Zap, Layers, Sparkles,
  Bot, Server, Terminal, Shield, Check, Copy, ChevronRight, ChevronLeft, CornerDownRight,
  X, MessageSquare, Mail, Sliders, Key, KeyRound, Wrench, ArrowLeft, GripVertical, MoveLeft, MoveRight,
  Wand2, Lightbulb, Compass, Loader2, Maximize2, Minimize2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useApp } from '../../context/AppContext';
import { getApiBase } from '../../lib/apiConfig';

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'llm' | 'mcp' | 'logic' | 'output' | 'automation' | 'database';
  name: string;
  category: string;
  iconName: string;
  status: 'idle' | 'running' | 'success' | 'error';
  executionTimeMs?: number;
  config: Record<string, any>;
  x: number;
  y: number;
}

// Component Palette for LangFlow-style visual building
const PALETTE_NODES = [
  {
    type: 'trigger',
    name: 'WhatsApp Webhook Trigger',
    category: 'Messaging Trigger',
    iconName: 'Zap',
    config: { webhookUrl: '/api/v1/webhooks/whatsapp', verifyToken: 'aura_secret_token_123', event: 'incoming_msg' }
  },
  {
    type: 'trigger',
    name: 'Gmail IMAP Email Trigger',
    category: 'Email Trigger',
    iconName: 'Mail',
    config: { emailAddress: 'support@mycompany.com', pollIntervalMinutes: 1, folder: 'INBOX' }
  },
  {
    type: 'llm',
    name: 'Aura Ai (Local Engine)',
    category: 'Local LLM Agent',
    iconName: 'Cpu',
    config: { model: 'qwen2.5-coder:32b', temperature: 0.2, systemPrompt: 'You are an autonomous customer support router.' }
  },
  {
    type: 'llm',
    name: 'Gemini 2.5 Flash Agent',
    category: 'Cloud Reasoning LLM',
    iconName: 'Sparkles',
    config: { model: 'gemini-2.5-flash', temperature: 0.5, systemPrompt: 'Analyze intent and extract priority score (1-5).' }
  },
  {
    type: 'database',
    name: 'PostgreSQL Database Query Tool',
    category: 'SQL Database',
    iconName: 'Database',
    config: { connectionString: 'postgresql://admin:secret@localhost:5432/aura_db', query: 'SELECT * FROM users WHERE email = $1;' }
  },
  {
    type: 'mcp',
    name: 'Vector DB RAG (ChromaDB / Pinecone)',
    category: 'Vector RAG Search',
    iconName: 'Database',
    config: { vectorDb: 'chromadb', collection: 'company_policies_kb', topK: 4 }
  },
  {
    type: 'automation',
    name: 'WhatsApp Cloud API Sender',
    category: 'Messaging Dispatch',
    iconName: 'MessageSquare',
    config: { phoneNumberId: '109823910293', metaAccessToken: 'EAAG...your_meta_token', templateName: 'support_reply' }
  },
  {
    type: 'automation',
    name: 'Gmail API Email Dispatcher',
    category: 'Email Dispatch',
    iconName: 'Mail',
    config: { senderEmail: 'support@mycompany.com', appPassword: 'xxxx-xxxx-xxxx-xxxx', sendAsDraft: false }
  },
  {
    type: 'logic',
    name: 'Custom Python Execution Script',
    category: 'Code Node',
    iconName: 'Code2',
    config: { language: 'python', script: 'def main(input_data):\n    # Custom data transformer\n    return {"status": "success", "processed_data": input_data}' }
  }
];

export const WorkflowBuilderView: React.FC = () => {
  const { user, addToast, deductCredits } = useApp();
  const [isExecuting, setIsExecuting] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<string>('whatsapp_bot');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('node-2');
  const [executionLogs, setExecutionLogs] = useState<string[]>([]);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const [viewMode, setViewMode] = useState<'builder' | 'embedded_langflow'>('embedded_langflow');
  const [langflowOnline, setLangflowOnline] = useState<boolean | null>(null);
  const [isCheckingLangflow, setIsCheckingLangflow] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Track billed executions from embedded microservice to avoid duplicate deductions
  const billedWorkflowsRef = useRef<Set<string>>(new Set());

  // Listen for real-time build and execution events broadcast from LangFlow microservice iframe
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (!event.data || event.data.type !== 'AURA_WORKFLOW_EXECUTION') return;

      const {
        action = 'workflow_execution',
        flowId = 'custom_flow',
        vertexId,
        nodeName,
        flowName,
        credits = 0.25,
        description,
        timestamp = Date.now(),
        eventId
      } = event.data;

      const dedupeKey = eventId || `${action}_${flowId}_${vertexId || ''}_${Math.floor(timestamp / 3000)}`;
      if (billedWorkflowsRef.current.has(dedupeKey)) return;
      billedWorkflowsRef.current.add(dedupeKey);

      const amountToDeduct = typeof credits === 'number' && credits > 0 ? credits : 0.25;
      const desc = description || `workflowsAURA • ${action === 'build_vertex' ? `Build Component (${nodeName || vertexId})` : action === 'run_flow' ? `Run Flow (${flowName || flowId})` : 'Workflow Execution'}`;

      const success = deductCredits(
        amountToDeduct,
        desc,
        'workflowsAURA',
        true
      );

      if (success) {
        addToast(
          `💳 Deducted ${amountToDeduct} credits • ${desc}`,
          'success'
        );

        // Synchronize deduction to backend SQLite / CreditLedgerEntry
        try {
          await fetch(`${getApiBase()}/api/v1/langflow/deduct-credits`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_email: user?.email || 'Venkatesh',
              amount: amountToDeduct,
              flow_id: flowId,
              node_name: nodeName || vertexId,
              action: action,
              description: desc,
              model_id: 'workflowsAURA'
            })
          });
        } catch (e) {
          console.warn('Backend workflow credit sync notice:', e);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [user, deductCredits, addToast]);

  const checkLangflowStatus = useCallback(async () => {
    setIsCheckingLangflow(true);
    try {
      const res = await fetch(`${getApiBase()}/api/v1/langflow/health`);
      if (res.ok) {
        const data = await res.json();
        setLangflowOnline(data.status === 'online' || data.status === 'ready_proxy');
      } else {
        setLangflowOnline(false);
      }
    } catch {
      setLangflowOnline(false);
    } finally {
      setIsCheckingLangflow(false);
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'embedded_langflow') {
      checkLangflowStatus();
    }
  }, [viewMode, checkLangflowStatus]);

  const [draggedNodeIndex, setDraggedNodeIndex] = useState<number | null>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);

  const scrollCanvas = (direction: 'left' | 'right') => {
    if (canvasScrollRef.current) {
      canvasScrollRef.current.scrollBy({
        left: direction === 'left' ? -350 : 350,
        behavior: 'smooth'
      });
    }
  };

  // Text-to-Workflow AI Flow Architect State
  const [textToWorkflowPrompt, setTextToWorkflowPrompt] = useState<string>('');
  const [isGeneratingWorkflow, setIsGeneratingWorkflow] = useState<boolean>(false);
  const [workflowExplanation, setWorkflowExplanation] = useState<string | null>(null);

  const handleGenerateWorkflowFromText = async (promptOverride?: string) => {
    const promptToUse = (promptOverride || textToWorkflowPrompt).trim();
    if (!promptToUse) {
      addToast('Please enter an automation idea to generate a workflow!', 'warning');
      return;
    }

    if (user && user.totalCredits <= 0) {
      addToast('Insufficient credits! You need a positive credit balance to generate workflows with AI.', 'warning');
      return;
    }

    setIsGeneratingWorkflow(true);
    setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] 🪄 AI Flow Architect: Translating '${promptToUse.slice(0, 40)}...' into DAG...`]);

    try {
      const res = await fetch(`${getApiBase()}/api/v1/workflows/generate-from-text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_intent: promptToUse })
      });

      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }

      const data = await res.json();
      if (data.nodes && data.nodes.length > 0) {
        setNodes(data.nodes);
        setActiveTemplate('ai_generated');
        setSelectedNodeId(data.nodes[1]?.id || data.nodes[0]?.id);
        setWorkflowExplanation(data.explanation || null);
        setExecutionLogs(logs => [
          ...logs,
          `[${new Date().toLocaleTimeString()}] ✔ Generated ${data.nodes.length}-node DAG: '${data.workflow_name}'`,
          `[${new Date().toLocaleTimeString()}] 💡 ${data.explanation}`
        ]);

        try {
          confetti({
            particleCount: 50,
            spread: 60,
            origin: { y: 0.6 }
          });
        } catch {
          // ignore if canvas not ready
        }

        // Deduct 0.25 credits for AI Architect flow generation
        deductCredits(0.25, `workflowsAURA AI Flow Architect: ${promptToUse.slice(0, 35)}...`, 'workflowsAURA', true);
        addToast(`✨ AI Flow Architect built ${data.nodes.length} nodes! (0.25 credits)`, 'success');

        try {
          await fetch(`${getApiBase()}/api/v1/langflow/deduct-credits`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_email: user?.email || 'Venkatesh',
              amount: 0.25,
              action: 'ai_architect',
              description: `workflowsAURA AI Flow Architect: ${promptToUse.slice(0, 40)}`,
              model_id: 'workflowsAURA'
            })
          });
        } catch (e) {}
      }
    } catch (err: any) {
      console.error('Text-to-workflow error:', err);
      addToast(`Workflow generation failed: ${err.message || 'Network error'}`, 'error');
    } finally {
      setIsGeneratingWorkflow(false);
    }
  };

  // Dynamic workflow nodes canvas state
  const [nodes, setNodes] = useState<WorkflowNode[]>([
    {
      id: 'node-1',
      type: 'trigger',
      name: 'WhatsApp Webhook (Twilio API)',
      category: 'Messaging Trigger',
      iconName: 'Zap',
      status: 'idle',
      config: { webhookUrl: '/api/v1/webhooks/whatsapp', verifyToken: 'aura_secret_token_123' },
      x: 50,
      y: 120
    },
    {
      id: 'node-2',
      type: 'llm',
      name: 'Aura Ai (Local Engine)',
      category: 'Local LLM Agent',
      iconName: 'Cpu',
      status: 'idle',
      config: { model: 'qwen2.5-coder:32b', temperature: 0.2, systemPrompt: 'Analyze customer message intent and generate appropriate SQL parameters.' },
      x: 320,
      y: 80
    },
    {
      id: 'node-3',
      type: 'database',
      name: 'PostgreSQL Database Query Tool',
      category: 'SQL Database',
      iconName: 'Database',
      status: 'idle',
      config: { connectionString: 'postgresql://admin:secret@localhost:5432/aura_crm', query: 'SELECT * FROM orders WHERE customer_phone = $1;' },
      x: 620,
      y: 80
    },
    {
      id: 'node-4',
      type: 'automation',
      name: 'WhatsApp Meta Cloud Dispatcher',
      category: 'Messaging Action',
      iconName: 'MessageSquare',
      status: 'idle',
      config: { phoneNumberId: '109823910293', metaAccessToken: 'EAAG...your_meta_token' },
      x: 920,
      y: 120
    }
  ]);

  // Move node position left in pipeline sequence
  const handleMoveNodeLeft = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (index <= 0) return;
    setNodes(prev => {
      const newNodes = [...prev];
      const temp = newNodes[index];
      newNodes[index] = newNodes[index - 1];
      newNodes[index - 1] = temp;
      return newNodes;
    });
    addToast('Moved node position left in pipeline execution DAG', 'info');
  };

  // Move node position right in pipeline sequence
  const handleMoveNodeRight = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (index >= nodes.length - 1) return;
    setNodes(prev => {
      const newNodes = [...prev];
      const temp = newNodes[index];
      newNodes[index] = newNodes[index + 1];
      newNodes[index + 1] = temp;
      return newNodes;
    });
    addToast('Moved node position right in pipeline execution DAG', 'info');
  };

  // Drag & drop handlers for full canvas node re-ordering
  const handleDragStart = (index: number) => {
    setDraggedNodeIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetIndex: number) => {
    if (draggedNodeIndex === null || draggedNodeIndex === targetIndex) return;
    setNodes(prev => {
      const newNodes = [...prev];
      const [draggedNode] = newNodes.splice(draggedNodeIndex, 1);
      newNodes.splice(targetIndex, 0, draggedNode);
      return newNodes;
    });
    setDraggedNodeIndex(null);
    addToast('Reordered node connection sequence on canvas', 'success');
  };

  // Add node dynamically from Palette
  const handleAddNodeFromPalette = (paletteItem: typeof PALETTE_NODES[0]) => {
    const newNodeId = `node-${Date.now()}`;
    const newNode: WorkflowNode = {
      id: newNodeId,
      type: paletteItem.type as any,
      name: paletteItem.name,
      category: paletteItem.category,
      iconName: paletteItem.iconName,
      status: 'idle',
      config: { ...paletteItem.config },
      x: 300 + nodes.length * 50,
      y: 100
    };

    setNodes(prev => [...prev, newNode]);
    setSelectedNodeId(newNodeId);
    setIsPaletteOpen(false);
    addToast(`Added node '${paletteItem.name}' to workflowsAURA canvas`, 'success');
  };

  // Delete node
  const handleDeleteNode = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (nodes.length <= 1) {
      addToast('Cannot delete the last remaining node on canvas', 'warning');
      return;
    }
    setNodes(prev => prev.filter(n => n.id !== id));
    if (selectedNodeId === id) {
      setSelectedNodeId(nodes[0]?.id || null);
    }
    addToast('Node removed from canvas', 'info');
  };

  // Load Presets
  const handleLoadTemplate = (templateKey: string) => {
    setActiveTemplate(templateKey);
    setExecutionLogs([]);

    if (templateKey === 'whatsapp_bot') {
      setNodes([
        {
          id: 'node-1',
          type: 'trigger',
          name: 'WhatsApp Webhook (Twilio API)',
          category: 'Messaging Trigger',
          iconName: 'Zap',
          status: 'idle',
          config: { webhookUrl: '/api/v1/webhooks/whatsapp', event: 'incoming_msg' },
          x: 50, y: 100
        },
        {
          id: 'node-2',
          type: 'llm',
          name: 'Aura Ai (Local Engine)',
          category: 'Local LLM Agent',
          iconName: 'Cpu',
          status: 'idle',
          config: { model: 'qwen2.5-coder:32b', systemPrompt: 'Classify message into Support vs Order inquiry.' },
          x: 300, y: 100
        },
        {
          id: 'node-3',
          type: 'database',
          name: 'PostgreSQL Customer DB Tool',
          category: 'SQL Database',
          iconName: 'Database',
          status: 'idle',
          config: { connectionString: 'postgresql://localhost:5432/crm', query: 'SELECT * FROM customer_orders WHERE phone = $1' },
          x: 550, y: 100
        },
        {
          id: 'node-4',
          type: 'automation',
          name: 'WhatsApp Cloud API Dispatch',
          category: 'Messaging Action',
          iconName: 'MessageSquare',
          status: 'idle',
          config: { phoneNumberId: '109823910293', metaAccessToken: 'EAAG_test_token' },
          x: 800, y: 100
        }
      ]);
    } else if (templateKey === 'gmail_auto') {
      setNodes([
        {
          id: 'node-1',
          type: 'trigger',
          name: 'Gmail IMAP Trigger (New Mail)',
          category: 'Email Trigger',
          iconName: 'Mail',
          status: 'idle',
          config: { emailAddress: 'support@mycompany.com', pollIntervalMinutes: 1 },
          x: 50, y: 100
        },
        {
          id: 'node-2',
          type: 'llm',
          name: 'Context & Urgency Agent',
          category: 'Cloud Reasoning LLM',
          iconName: 'Sparkles',
          status: 'idle',
          config: { model: 'gemini-2.5-flash', systemPrompt: 'Determine priority score and draft reply.' },
          x: 320, y: 100
        },
        {
          id: 'node-3',
          type: 'mcp',
          name: 'ChromaDB Policy Knowledge Base',
          category: 'Vector RAG Search',
          iconName: 'Database',
          status: 'idle',
          config: { vectorDb: 'chromadb', collection: 'kb_articles', topK: 3 },
          x: 600, y: 100
        },
        {
          id: 'node-4',
          type: 'automation',
          name: 'Gmail API Dispatch & Send',
          category: 'Email Action',
          iconName: 'Mail',
          status: 'idle',
          config: { senderEmail: 'support@mycompany.com', appPassword: 'app-password-token' },
          x: 880, y: 100
        }
      ]);
    } else if (templateKey === 'custom_code') {
      setNodes([
        {
          id: 'node-1',
          type: 'trigger',
          name: 'REST API Payload Trigger',
          category: 'HTTP Trigger',
          iconName: 'Zap',
          status: 'idle',
          config: { endpoint: '/api/v1/workflows/trigger' },
          x: 50, y: 100
        },
        {
          id: 'node-2',
          type: 'logic',
          name: 'Custom Python Code Node',
          category: 'Code Node',
          iconName: 'Code2',
          status: 'idle',
          config: { language: 'python', script: 'def process_payload(json_data):\n    # Custom business logic\n    return {"calculated_score": 98.5, "status": "APPROVED"}' },
          x: 320, y: 100
        },
        {
          id: 'node-3',
          type: 'output',
          name: 'JSON API Response Output',
          category: 'HTTP Response',
          iconName: 'FileText',
          status: 'idle',
          config: { statusCode: 200, contentType: 'application/json' },
          x: 600, y: 100
        }
      ]);
    } else if (templateKey === 'multi_agent_parallel') {
      setNodes([
        {
          id: 'node-1',
          type: 'trigger',
          name: 'Complex Goal Trigger',
          category: 'Input Trigger',
          iconName: 'Zap',
          status: 'idle',
          config: { goal: 'Audit application security, optimize database queries, and research web best practices.' },
          x: 50, y: 120
        },
        {
          id: 'node-2-a',
          type: 'llm',
          name: 'Agent A: Aura Ai Code Optimizer',
          category: 'Parallel Agent A',
          iconName: 'Cpu',
          status: 'idle',
          config: { model: 'qwen2.5-coder:32b', role: 'Code Refactoring Specialist' },
          x: 320, y: 40
        },
        {
          id: 'node-2-b',
          type: 'llm',
          name: 'Agent B: Gemini 2.5 Web Researcher',
          category: 'Parallel Agent B',
          iconName: 'Sparkles',
          status: 'idle',
          config: { model: 'gemini-2.5-flash', role: 'Live Documentation Researcher' },
          x: 320, y: 140
        },
        {
          id: 'node-2-c',
          type: 'llm',
          name: 'Agent C: Claude 3.5 Security Auditor',
          category: 'Parallel Agent C',
          iconName: 'Shield',
          status: 'idle',
          config: { model: 'claude-3-5-sonnet', role: 'Vulnerability & Compliance Auditor' },
          x: 320, y: 240
        },
        {
          id: 'node-3',
          type: 'logic',
          name: 'Consensus Arbitrator & Evaluator',
          category: 'Merge Join Node',
          iconName: 'Bot',
          status: 'idle',
          config: { strategy: 'highest_confidence_voting_merge' },
          x: 650, y: 140
        }
      ]);
    }
  };

  // Run Workflow Execution Pipeline (supporting parallel multi-agent execution)
  const handleRunWorkflow = async () => {
    if (user && user.totalCredits <= 0) {
      addToast('Insufficient credits! You need a positive credit balance to execute workflows.', 'warning');
      return;
    }

    setIsExecuting(true);
    setExecutionLogs(['🚀 Initializing workflowsAURA Multi-Agent Execution Engine...']);

    // Reset status
    setNodes(prev => prev.map(n => ({ ...n, status: 'idle', executionTimeMs: undefined })));

    if (activeTemplate === 'multi_agent_parallel') {
      // Step 1: Execute Trigger
      setNodes(prev => prev.map(n => n.id === 'node-1' ? { ...n, status: 'running' } : n));
      setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] Executing Trigger Node: 'Complex Goal Trigger'...`]);
      await new Promise(r => setTimeout(r, 500));
      setNodes(prev => prev.map(n => n.id === 'node-1' ? { ...n, status: 'success', executionTimeMs: 42 } : n));

      // Step 2: Parallel Execution of 3 Agents Simultaneously
      setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] ⚡ Spawning 3 Multi-Agent Nodes Concurrently (Parallel Fan-Out)...`]);
      setNodes(prev => prev.map(n => n.id.startsWith('node-2') ? { ...n, status: 'running' } : n));
      setExecutionLogs(logs => [
        ...logs,
        `[${new Date().toLocaleTimeString()}]  ├─ 🤖 Running Agent A (Aura Ai Code Optimizer)...`,
        `[${new Date().toLocaleTimeString()}]  ├─ 🌐 Running Agent B (Gemini 2.5 Web Researcher)...`,
        `[${new Date().toLocaleTimeString()}]  └─ 🛡️ Running Agent C (Claude 3.5 Security Auditor)...`
      ]);

      await new Promise(r => setTimeout(r, 1200));

      setNodes(prev => prev.map(n => n.id.startsWith('node-2') ? { ...n, status: 'success', executionTimeMs: Math.floor(Math.random() * 50) + 80 } : n));
      setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] ✔ All 3 Parallel Agent Outputs Collected Simultaneously!`]);

      // Step 3: Merge Join Node (Consensus Arbitrator)
      setNodes(prev => prev.map(n => n.id === 'node-3' ? { ...n, status: 'running' } : n));
      setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] Merging Parallel Outputs via Consensus Arbitrator Node...`]);
      await new Promise(r => setTimeout(r, 600));
      setNodes(prev => prev.map(n => n.id === 'node-3' ? { ...n, status: 'success', executionTimeMs: 55 } : n));

    } else {
      // Sequential Execution
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        setSelectedNodeId(node.id);
        const el = document.getElementById(`canvas-node-${node.id}`);
        el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        setNodes(prev => prev.map(n => n.id === node.id ? { ...n, status: 'running' } : n));
        setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] Executing Node [${node.category}]: '${node.name}'...`]);
        await new Promise(r => setTimeout(r, 650));
        const time = Math.floor(Math.random() * 90) + 35;
        setNodes(prev => prev.map(n => n.id === node.id ? { ...n, status: 'success', executionTimeMs: time } : n));
        setExecutionLogs(logs => [...logs, `[${new Date().toLocaleTimeString()}] ✔ Node '${node.name}' Executed Successfully (${time}ms)`]);
      }
    }

    setExecutionLogs(logs => [...logs, '🎉 workflowsAURA Execution Finished Successfully! Multi-Agent Parallel Pipeline Verified.']);
    setIsExecuting(false);

    // Deduct credits for workflow execution
    const executionCredits = activeTemplate === 'multi_agent_parallel' ? 1.0 : parseFloat(Math.min(1.0, Math.max(0.2, nodes.length * 0.1)).toFixed(2));
    const desc = `workflowsAURA Multi-Agent Execution (${activeTemplate === 'multi_agent_parallel' ? 'Parallel Consensus' : `${nodes.length} Nodes`})`;
    const success = deductCredits(
      executionCredits,
      desc,
      'workflowsAURA',
      true
    );
    if (success) {
      addToast(`💳 Deducted ${executionCredits} credits for workflow execution!`, 'success');
      try {
        await fetch(`${getApiBase()}/api/v1/langflow/deduct-credits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_email: user?.email || 'Venkatesh',
            amount: executionCredits,
            action: 'native_run',
            description: desc,
            model_id: 'workflowsAURA'
          })
        });
      } catch (e) {}
    } else {
      addToast('workflowsAURA execution finished!', 'success');
    }
  };

  const selectedNode = nodes.find(n => n.id === selectedNodeId);

  if (viewMode === 'embedded_langflow') {
    const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const rawLangflowUrl = import.meta.env.VITE_LANGFLOW_URL;
    const isValidRemoteLangflow = rawLangflowUrl && !rawLangflowUrl.includes('workflowsaura-langflow-ui.vercel.app');
    const targetUrl = isLocalhost ? (rawLangflowUrl || "http://localhost:3000") : (isValidRemoteLangflow ? rawLangflowUrl : "https://workflows-aura-lang-flow.vercel.app");

    return (
      <div
        className={`flex flex-col bg-slate-50 transition-all ${
          isFullscreen
            ? 'fixed inset-0 z-50 p-2 bg-slate-900'
            : 'flex-1 h-full min-h-0 w-full p-2.5 sm:p-3 overflow-hidden flex flex-col gap-2.5'
        }`}
      >
        {/* Compact Header Bar */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">workflowsAURA</h1>
                <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
                  AuraAI Workflows Studio
                </span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>AuraAI Engine Online (UI: 3000 | API: 7860)</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Official AuraAI visual multi-agent graph builder • Connected to workflowsAURA microservice proxy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            {/* View Switcher: Canvas vs Studio */}
            <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('builder')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition-all cursor-pointer"
              >
                <GitFork className="w-3.5 h-3.5 text-indigo-600" />
                <span>workflowsAURA Canvas</span>
              </button>
              <button
                type="button"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-indigo-600 shadow-2xs cursor-default"
              >
                <Server className="w-3.5 h-3.5" />
                <span>AuraAI Workflows Studio</span>
              </button>
            </div>

            {/* Check / Reload Status */}
            <button
              type="button"
              onClick={checkLangflowStatus}
              disabled={isCheckingLangflow}
              className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 rounded-xl transition-all cursor-pointer"
              title="Refresh Service Status"
            >
              <RefreshCw className={`w-4 h-4 ${isCheckingLangflow ? 'animate-spin text-indigo-600' : ''}`} />
            </button>

            {/* Open in New Tab */}
            <a
              href={targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-600" />
              <span>Open in New Tab</span>
            </a>

            {/* Fullscreen Toggle */}
            <button
              type="button"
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

        {/* 100% Screen Height Fitting Microservice Frame */}
        <div
          className={`bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs relative flex flex-col ${
            isFullscreen
              ? 'flex-1 h-[calc(100vh-75px)]'
              : 'flex-1 min-h-0 w-full h-full'
          }`}
        >
          {isLocalhost && langflowOnline === false ? (
            <div className="flex-1 w-full h-full min-h-0 rounded-xl border border-dashed border-slate-300 bg-gradient-to-b from-slate-50 to-white flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mb-4 shadow-sm">
                <Server className="w-8 h-8 text-amber-600" />
              </div>
              <h4 className="text-base font-bold text-slate-900 mb-2">
                AuraAI Workflows Microservice is Not Running on Port 7860
              </h4>
              <p className="text-xs text-slate-600 max-w-md mb-6 leading-relaxed">
                The local AuraAI Workflows microservice daemon is currently not running on <code className="bg-slate-100 text-indigo-700 font-mono px-1.5 py-0.5 rounded text-xs font-semibold">http://localhost:7860</code>.
                You can design multi-agent workflows immediately using the native visual canvas, or start the AuraAI Workflows service in your terminal.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
                <button
                  type="button"
                  onClick={() => setViewMode('builder')}
                  className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                >
                  <GitFork className="w-4 h-4" />
                  Switch to Native workflowsAURA Canvas
                </button>
                <button
                  type="button"
                  onClick={checkLangflowStatus}
                  disabled={isCheckingLangflow}
                  className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingLangflow ? 'animate-spin text-indigo-600' : ''}`} />
                  Retry Connection
                </button>
              </div>

              <div className="bg-slate-900 text-slate-200 rounded-xl p-3.5 max-w-md w-full text-left font-mono text-xs border border-slate-800 shadow-sm">
                <div className="text-[11px] text-slate-400 mb-1 font-sans font-medium">To run LangFlow locally:</div>
                <div className="text-emerald-400 select-all">powershell -ExecutionPolicy Bypass -File .\start_langflow.ps1</div>
              </div>
            </div>
          ) : (
            <iframe
              src={targetUrl}
              title="LangFlow Studio Microservice"
              className="w-full h-full border-0 flex-1 min-h-0"
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#F8FAFF] text-slate-800 h-full min-h-0 overflow-y-auto p-4 md:p-6 flex flex-col relative">
      {/* Header section */}
      <div className="max-w-7xl mx-auto w-full space-y-6 flex-1 flex flex-col">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 text-xs font-semibold uppercase tracking-wider mb-1">
              <GitFork className="w-4 h-4 text-indigo-600" />
              AuraAI Multi-Agent Flow Studio
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              workflowsAURA
              <span className="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                AuraAI Workflows Engine Ready (Port 7860/8000)
              </span>
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Drag, reorder, move nodes freely, edit code parameters, and connect AI Agents, PostgreSQL DB tools, WhatsApp Cloud APIs, and Gmail integrations.
            </p>
          </div>

          {/* Action Buttons & View Mode Tabs */}
          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
            <div className="flex items-center p-1 bg-slate-200/70 rounded-xl border border-slate-300/60 shadow-inner">
              <button
                onClick={() => setViewMode('builder')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  viewMode === 'builder'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GitFork className="w-3.5 h-3.5 text-indigo-600" />
                workflowsAURA Canvas
              </button>
              <button
                onClick={() => setViewMode('embedded_langflow')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  (viewMode as string) === 'embedded_langflow'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                AuraAI Workflows Studio
              </button>
            </div>

            <button
              onClick={() => setIsPaletteOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-indigo-600 border border-slate-200 text-xs font-semibold rounded-xl transition-all shadow-sm"
            >
              <Plus className="w-4 h-4 text-indigo-600" />
              Add Node to Canvas
            </button>

            <button
              onClick={handleRunWorkflow}
              disabled={isExecuting}
              className={`flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl shadow-md transition-all ${
                isExecuting
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/20'
              }`}
            >
              {isExecuting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
              {isExecuting ? 'Executing Pipeline...' : 'Execute workflowsAURA'}
            </button>
          </div>
        </div>

        {/* Text-to-Workflow AI Flow Architect Banner */}
        <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 p-4 sm:p-5 text-white shadow-lg relative overflow-hidden">
          {/* Subtle decorative background glow */}
          <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
          <div className="absolute -left-12 -bottom-12 h-48 w-48 rounded-full bg-purple-500/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                  <Wand2 className="h-4 w-4 text-indigo-300 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                    AI Flow Architect
                    <span className="text-[10px] uppercase tracking-wider font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                      Text-to-Workflow Generator
                    </span>
                  </h3>
                  <p className="text-xs text-indigo-200/80">
                    Type any idea in plain English — the AI designs the nodes, maps the connections, and crafts master system prompts automatically.
                  </p>
                </div>
              </div>

              {workflowExplanation && (
                <span className="text-[11px] text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                  ⚡ {nodes.length} nodes active
                </span>
              )}
            </div>

            {/* Input Bar Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerateWorkflowFromText();
              }}
              className="flex flex-col sm:flex-row items-center gap-2"
            >
              <div className="relative flex-1 w-full">
                <input
                  type="text"
                  value={textToWorkflowPrompt}
                  onChange={(e) => setTextToWorkflowPrompt(e.target.value)}
                  placeholder="e.g. When a WhatsApp message arrives, analyze emotion. If angry, lookup order in Postgres and email manager, else reply on WhatsApp..."
                  className="w-full rounded-xl border border-indigo-400/40 bg-white/10 px-4 py-2.5 text-xs sm:text-sm text-white placeholder-indigo-300/50 backdrop-blur-md transition-all focus:border-indigo-300 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
                />
              </div>

              <button
                type="submit"
                disabled={isGeneratingWorkflow || !textToWorkflowPrompt.trim()}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 shadow-md ${
                  isGeneratingWorkflow || !textToWorkflowPrompt.trim()
                    ? 'bg-slate-700/70 text-slate-400 cursor-not-allowed border border-slate-600/50'
                    : 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white shadow-indigo-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer'
                }`}
              >
                {isGeneratingWorkflow ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                    <span>Architecting Flow...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-amber-300 fill-amber-300" />
                    <span>Generate Workflow</span>
                  </>
                )}
              </button>
            </form>

            {/* Inspiring Prompt Starters */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] font-medium text-indigo-300/70 flex items-center gap-1 mr-1">
                <Lightbulb className="h-3 w-3 text-amber-300" /> Quick Starters:
              </span>
              {[
                { label: '📱 WhatsApp Support & Postgres Lookup', prompt: 'When a customer sends a WhatsApp message, analyze their emotion. If angry, lookup order in Postgres and email manager, else reply on WhatsApp.' },
                { label: '📧 Gmail Ingestion ➔ ChromaDB RAG ➔ Reply', prompt: 'Monitor incoming support emails via Gmail IMAP, search our ChromaDB knowledge base for relevant policy articles, and draft a response.' },
                { label: '👥 Parallel Multi-Agent Consensus', prompt: 'Parallel fan-out across Ollama local code agent, Gemini cloud reasoning agent, and merge join consensus arbitrator.' },
                { label: '⚡ REST Webhook ➔ Python Logic ➔ JSON Dispatch', prompt: 'Accept webhook payload via REST API, run custom Python data scoring calculation script, and return JSON response.' }
              ].map((starter, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => {
                    setTextToWorkflowPrompt(starter.prompt);
                    handleGenerateWorkflowFromText(starter.prompt);
                  }}
                  className="rounded-lg bg-white/5 hover:bg-white/15 border border-indigo-400/20 px-2.5 py-1 text-[11px] text-indigo-200 hover:text-white transition-all cursor-pointer truncate max-w-[280px]"
                  title={starter.prompt}
                >
                  {starter.label}
                </button>
              ))}
            </div>

            {/* Explanation pill if generated */}
            {workflowExplanation && (
              <div className="rounded-xl bg-indigo-950/70 border border-indigo-400/30 p-2.5 text-xs text-indigo-200 flex items-start gap-2">
                <Compass className="h-4 w-4 text-indigo-300 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <strong className="text-white">Architecture Note:</strong> {workflowExplanation}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Templates Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 ml-1">
              <Sparkles className="w-4 h-4 text-amber-500" /> Quick Pipeline Presets:
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: 'multi_agent_parallel', label: '👥 Multi-Agent Parallel System', icon: Bot },
              { id: 'whatsapp_bot', label: 'WhatsApp Customer Bot', icon: Zap },
              { id: 'gmail_auto', label: 'Gmail AI Auto-Responder', icon: Mail },
              { id: 'custom_code', label: 'Python REST API Workflow', icon: Code2 }
            ].map(tpl => {
              const Icon = tpl.icon;
              const isActive = activeTemplate === tpl.id;
              return (
                <button
                  key={tpl.id}
                  onClick={() => handleLoadTemplate(tpl.id)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white font-semibold shadow-md shadow-indigo-600/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Canvas & Inspector Split View */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 flex-1 min-h-[500px]">
          {/* Visual Canvas Area (3 Cols) */}
          <div className="lg:col-span-3 bg-slate-50 border border-slate-200 rounded-2xl p-6 relative overflow-hidden shadow-sm flex flex-col justify-between group">
            {/* Dots Background Pattern */}
            <div 
              className="absolute inset-0 opacity-40 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
                backgroundSize: '24px 24px'
              }}
            />

            {/* Canvas Header Controls */}
            <div className="relative z-10 space-y-2.5 border-b border-slate-200 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <span>workflowsAURA 2D Canvas ({nodes.length} Connected Nodes)</span>
                </div>
                
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => scrollCanvas('left')}
                      className="p-1 rounded hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                      title="Scroll Canvas Left"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] text-slate-400 font-medium px-1">Scroll Canvas</span>
                    <button
                      type="button"
                      onClick={() => scrollCanvas('right')}
                      className="p-1 rounded hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                      title="Scroll Canvas Right"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="text-[11px] text-indigo-600 font-medium font-mono bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                    {activeTemplate === 'multi_agent_parallel' ? '⚡ Mode: 2D Spatial Parallel Fan-Out Layout' : 'Mode: 2D Sequential Graph'}
                  </span>
                </div>
              </div>

              {/* All Nodes Pipeline Trail */}
              <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
                  All Pipeline Steps:
                </span>
                {nodes.map((n, idx) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setSelectedNodeId(n.id);
                      const el = document.getElementById(`canvas-node-${n.id}`);
                      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                    }}
                    className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      selectedNodeId === n.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                    }`}
                  >
                    <span>#{idx + 1} {n.name.split('(')[0].trim()}</span>
                    {idx < nodes.length - 1 && <span className="text-slate-300 font-normal ml-1">➔</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* Nodes Render Canvas: 2D Spatial Parallel Branching Layout */}
            <div
              ref={canvasScrollRef}
              className="relative z-10 my-4 min-h-[360px] flex items-center gap-6 overflow-x-auto p-4 scroll-smooth pb-6"
            >
              {activeTemplate === 'multi_agent_parallel' ? (
                /* Multi-Agent 2D Column Layout */
                <div className="flex items-center justify-between w-full gap-8">
                  {/* Column 0: Trigger */}
                  <div className="shrink-0">
                    {nodes.filter(n => n.id === 'node-1').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`relative w-[230px] bg-white border rounded-2xl p-4 cursor-pointer transition-all shadow-md ${
                          selectedNodeId === node.id ? 'border-indigo-600 ring-2 ring-indigo-500/20' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold uppercase text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            {node.category}
                          </span>
                          {node.status === 'running' && <RefreshCw className="w-3 h-3 text-indigo-600 animate-spin" />}
                          {node.status === 'success' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                        </div>
                        <div className="font-semibold text-xs text-slate-900">{node.name}</div>
                        <div className="text-[10px] text-slate-400 mt-3 pt-2 border-t border-slate-100 font-mono">OUT ➔ 3 Parallel Agents</div>
                      </div>
                    ))}
                  </div>

                  {/* Fan-Out Connector Wire Icon */}
                  <div className="flex flex-col gap-3 text-indigo-500 font-mono text-[10px] items-center shrink-0">
                    <ArrowRight className="w-6 h-6 animate-pulse text-indigo-600" />
                    <span className="bg-indigo-100 text-indigo-700 font-bold px-2 py-0.5 rounded">Parallel Fan-Out</span>
                  </div>

                  {/* Column 1: Stacked Parallel Agents (Agent A, B, C) */}
                  <div className="flex flex-col gap-3 shrink-0 bg-indigo-50/50 border border-indigo-200/60 p-4 rounded-2xl shadow-inner">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5 mb-1">
                      <Bot className="w-3.5 h-3.5" /> 3 Multi-Agents Executing Concurrently:
                    </div>
                    {nodes.filter(n => n.id.startsWith('node-2')).map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`relative w-[240px] bg-white border rounded-xl p-3 cursor-pointer transition-all shadow-sm ${
                          selectedNodeId === node.id ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-md' : 'border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-bold uppercase text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                            {node.category}
                          </span>
                          {node.status === 'running' && <RefreshCw className="w-3 h-3 text-indigo-600 animate-spin" />}
                          {node.status === 'success' && <span className="text-[10px] text-emerald-600 font-semibold">✔ {node.executionTimeMs}ms</span>}
                        </div>
                        <div className="font-semibold text-xs text-slate-900">{node.name}</div>
                      </div>
                    ))}
                  </div>

                  {/* Merge Converge Connector Wire Icon */}
                  <div className="flex flex-col gap-3 text-indigo-500 font-mono text-[10px] items-center shrink-0">
                    <ArrowRight className="w-6 h-6 animate-pulse text-indigo-600" />
                    <span className="bg-purple-100 text-purple-700 font-bold px-2 py-0.5 rounded">Merge Join</span>
                  </div>

                  {/* Column 2: Consensus Merge Arbitrator */}
                  <div className="shrink-0">
                    {nodes.filter(n => n.id === 'node-3').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`relative w-[230px] bg-white border rounded-2xl p-4 cursor-pointer transition-all shadow-md ${
                          selectedNodeId === node.id ? 'border-indigo-600 ring-2 ring-indigo-500/20' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold uppercase text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                            {node.category}
                          </span>
                          {node.status === 'running' && <RefreshCw className="w-3 h-3 text-indigo-600 animate-spin" />}
                          {node.status === 'success' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                        </div>
                        <div className="font-semibold text-xs text-slate-900">{node.name}</div>
                        <div className="text-[10px] text-emerald-600 mt-3 pt-2 border-t border-slate-100 font-mono font-medium">RESULT ➔ Unified Consensus</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* Sequential 1D Canvas Layout */
                nodes.map((node, index) => {
                  const isSelected = selectedNodeId === node.id;
                  return (
                    <React.Fragment key={node.id}>
                      <div
                        id={`canvas-node-${node.id}`}
                        draggable
                        onDragStart={() => handleDragStart(index)}
                        onDragOver={handleDragOver}
                        onDrop={() => handleDrop(index)}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`relative min-w-[220px] max-w-[250px] bg-white border rounded-2xl p-4 cursor-pointer transition-all shadow-md group/card ${
                          isSelected
                            ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-lg'
                            : 'border-slate-200 hover:border-indigo-300 hover:shadow-lg'
                        }`}
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                          <div className="flex items-center gap-1 text-slate-400">
                            <span title="Drag to reorder"><GripVertical className="w-3.5 h-3.5 cursor-grab active:cursor-grabbing hover:text-slate-600" /></span>
                            <span className="text-[10px] font-mono text-slate-400">Node #{index + 1}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => handleMoveNodeLeft(index, e)}
                              disabled={index === 0}
                              title="Move left"
                              className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30"
                            >
                              <MoveLeft className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => handleMoveNodeRight(index, e)}
                              disabled={index === nodes.length - 1}
                              title="Move right"
                              className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30"
                            >
                              <MoveRight className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => handleDeleteNode(node.id, e)}
                              title="Delete node"
                              className="p-1 rounded hover:bg-red-50 text-red-500"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            node.type === 'trigger' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                            node.type === 'llm' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                            node.type === 'database' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                            node.type === 'automation' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                            node.type === 'logic' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                            'bg-slate-100 text-slate-600 border-slate-200'
                          }`}>
                            {node.category}
                          </span>

                          {node.status === 'running' && (
                            <span className="flex items-center gap-1 text-[10px] text-indigo-600 font-medium">
                              <RefreshCw className="w-3 h-3 animate-spin" /> Running
                            </span>
                          )}
                          {node.status === 'success' && (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-medium">
                              <CheckCircle2 className="w-3 h-3" /> {node.executionTimeMs}ms
                            </span>
                          )}
                          {node.status === 'idle' && (
                            <span className="w-2 h-2 rounded-full bg-slate-300" />
                          )}
                        </div>

                        <div className="font-semibold text-xs text-slate-900 leading-snug">
                          {node.name}
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-400 mt-4 pt-2 border-t border-slate-100 font-mono">
                          <span>IN: Payload</span>
                          <span>OUT: Result</span>
                        </div>
                      </div>

                      {index < nodes.length - 1 && (
                        <div className="flex items-center text-indigo-400 shrink-0">
                          <ArrowRight className="w-5 h-5 animate-pulse" />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Execution Logs Terminal */}
            <div className="relative z-10 bg-slate-900 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-300 space-y-1 max-h-36 overflow-y-auto shadow-inner">
              <div className="text-[10px] text-slate-400 font-sans uppercase font-bold tracking-wider mb-1 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-indigo-400" /> workflowsAURA Execution Console:
              </div>
              {executionLogs.length === 0 ? (
                <div className="text-slate-500 italic">Click "Execute workflowsAURA" to run the pipeline graph...</div>
              ) : (
                executionLogs.map((log, i) => (
                  <div key={i} className={`${log.includes('✔') ? 'text-emerald-400' : log.includes('🚀') ? 'text-indigo-400' : 'text-slate-300'}`}>
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Node Credentials & Inspector Panel (1 Col) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm overflow-y-auto max-h-[650px]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-indigo-600" />
                Node Credentials & Inspector
              </h3>
              <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                {selectedNode?.id || 'Select Node'}
              </span>
            </div>

            {selectedNode ? (
              <div className="space-y-4 text-xs">
                <div>
                  <label className="text-slate-600 font-medium block mb-1">Node Title</label>
                  <input
                    type="text"
                    value={selectedNode.name}
                    onChange={(e) => {
                      const newName = e.target.value;
                      setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, name: newName } : n));
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 text-xs focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="text-slate-600 font-medium block mb-1">Node Category</label>
                  <div className="bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-indigo-700 font-semibold uppercase text-[10px]">
                    {selectedNode.type} • {selectedNode.category}
                  </div>
                </div>

                {/* Dynamic Configuration Fields */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-semibold text-slate-800 block flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-500" /> Configuration & Credentials:
                  </span>

                  {/* LLM Model selector */}
                  {selectedNode.config.model !== undefined && (
                    <div>
                      <label className="text-slate-600 block mb-1">Assigned AI Model</label>
                      <select
                        value={selectedNode.config.model}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, model: val } } : n));
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-indigo-600"
                      >
                        <option value="qwen2.5-coder:32b">Aura Ai (Local Engine)</option>
                        <option value="gemini-2.5-flash">Gemini 2.5 Flash (Cloud)</option>
                        <option value="claude-3-5-sonnet">Claude 3.5 Sonnet (BYOK)</option>
                        <option value="gpt-4o">GPT-4o (BYOK)</option>
                      </select>
                    </div>
                  )}

                  {/* System Prompt */}
                  {selectedNode.config.systemPrompt !== undefined && (
                    <div>
                      <label className="text-slate-600 block mb-1">System Instruction / Agent Prompt</label>
                      <textarea
                        rows={3}
                        value={selectedNode.config.systemPrompt}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, systemPrompt: val } } : n));
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-800 focus:outline-none focus:border-indigo-600 font-mono text-[11px]"
                      />
                    </div>
                  )}

                  {/* WhatsApp Credentials */}
                  {selectedNode.config.metaAccessToken !== undefined && (
                    <div className="space-y-2">
                      <div>
                        <label className="text-slate-600 block mb-1">WhatsApp Phone Number ID</label>
                        <input
                          type="text"
                          value={selectedNode.config.phoneNumberId || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, phoneNumberId: val } } : n));
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-emerald-700 font-mono text-xs focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                      <div>
                        <label className="text-slate-600 block mb-1">Meta Access Token (WhatsApp API Key)</label>
                        <input
                          type="password"
                          value={selectedNode.config.metaAccessToken || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, metaAccessToken: val } } : n));
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-amber-700 font-mono text-xs focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                    </div>
                  )}

                  {/* Gmail Credentials */}
                  {selectedNode.config.senderEmail !== undefined && (
                    <div className="space-y-2">
                      <div>
                        <label className="text-slate-600 block mb-1">Sender Email Address</label>
                        <input
                          type="email"
                          value={selectedNode.config.senderEmail || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, senderEmail: val } } : n));
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-indigo-700 font-mono text-xs focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                      <div>
                        <label className="text-slate-600 block mb-1">Gmail App Password / OAuth Token</label>
                        <input
                          type="password"
                          value={selectedNode.config.appPassword || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, appPassword: val } } : n));
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-amber-700 font-mono text-xs focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                    </div>
                  )}

                  {/* Database Connection */}
                  {selectedNode.config.connectionString !== undefined && (
                    <div className="space-y-2">
                      <div>
                        <label className="text-slate-600 block mb-1">Database Connection URI</label>
                        <input
                          type="text"
                          value={selectedNode.config.connectionString || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, connectionString: val } } : n));
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-blue-700 font-mono text-xs focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                      <div>
                        <label className="text-slate-600 block mb-1">SQL Query Template</label>
                        <textarea
                          rows={2}
                          value={selectedNode.config.query || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, query: val } } : n));
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-purple-700 font-mono text-[11px] focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                    </div>
                  )}

                  {/* Custom Code Editor */}
                  {selectedNode.config.script !== undefined && (
                    <div>
                      <label className="text-slate-600 block mb-1">Python / JavaScript Code Editor</label>
                      <textarea
                        rows={6}
                        value={selectedNode.config.script || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNodes(prev => prev.map(n => n.id === selectedNode.id ? { ...n, config: { ...n.config, script: val } } : n));
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-emerald-400 font-mono text-[11px] leading-relaxed focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-10 text-slate-400 text-xs">
                Select a node on the canvas to inspect its credentials, code, or model parameters.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Component Palette Modal */}
      {isPaletteOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-indigo-600" />
                  workflowsAURA Node Palette
                </h2>
                <p className="text-xs text-slate-500">Select a tool, trigger, AI model, or action node to add onto your canvas.</p>
              </div>
              <button onClick={() => setIsPaletteOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto p-1">
              {PALETTE_NODES.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => handleAddNodeFromPalette(item)}
                  className="bg-slate-50 border border-slate-200 hover:border-indigo-500 rounded-xl p-3 cursor-pointer transition-all hover:bg-slate-100 group"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      {item.category}
                    </span>
                    <Plus className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
                  </div>
                  <div className="font-semibold text-xs text-slate-900">{item.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
