import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  TrendingUp,
  Cpu,
  Coins,
  Zap,
  Clock,
  Calendar,
  Layers,
  ShieldCheck,
  Activity
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { motion } from 'motion/react';
import { AnimatedTabs, StaggerList, StaggerItem } from '../ui/MotionPrimitives';

export const AnalyticsView: React.FC = () => {
  const { user, conversations, creditTransactions, models } = useApp();
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('7d');

  // Compute dynamic stats from real conversations and credit transactions
  const analyticsData = useMemo(() => {
    let totalRequests = 0;
    let totalTokens = 0;
    let byokRequests = 0;
    let platformRequests = 0;
    const modelCounts: Record<string, number> = {};

    const formatModelName = (id: string): string => {
      if (!id) return 'Unknown Model';
      const clean = id.trim();
      const lower = clean.toLowerCase();

      // Normalize all variations of Qwen / local Aura engine to 'Aura Ai'
      if (
        lower.includes('qwen') ||
        lower === 'auraai' ||
        lower === 'aura-ai' ||
        lower === 'aura ai' ||
        lower.startsWith('aura ai') ||
        lower.startsWith('aura-ai')
      ) {
        return 'Aura Ai';
      }

      // Check models catalog
      const found = models.find(
        (m) =>
          m.id.toLowerCase() === lower ||
          m.name.toLowerCase() === lower ||
          m.id.toLowerCase().replace(/[-_:]/g, '') === lower.replace(/[-_:]/g, '')
      );
      if (found) return found.name;

      if (lower.includes('gemini')) return 'Gemini 2.5 Flash';
      if (lower.includes('gpt-4')) return 'GPT-4o';
      if (lower.includes('claude')) return 'Claude 3.5 Sonnet';
      if (lower.includes('llama')) return 'Llama 3.3 70B';
      if (lower.includes('deepseek')) return 'DeepSeek R1';

      return clean;
    };

    // 1. Process UI Conversations
    conversations.forEach((conv) => {
      conv.messages.forEach((msg) => {
        if (msg.role === 'assistant') {
          totalRequests += 1;
          
          const tokens = msg.tokensUsed?.total || Math.ceil((msg.content?.length || 0) / 4);
          totalTokens += tokens;

          if (msg.executionMode === 'byok') {
            byokRequests += 1;
          } else {
            platformRequests += 1;
          }

          const rawModel = msg.modelUsed || conv.modelId;
          if (rawModel) {
            const name = formatModelName(rawModel);
            modelCounts[name] = (modelCounts[name] || 0) + 1;
          }
        }
      });
    });

    // 2. Process External API Key Transactions (Developer Keys & Platform Calls)
    creditTransactions.forEach((t) => {
      if (t.amount < 0) {
        totalRequests += 1;
        platformRequests += 1;
        totalTokens += 35;

        if (t.modelId) {
          const name = formatModelName(t.modelId);
          modelCounts[name] = (modelCounts[name] || 0) + 1;
        }
      }
    });

    // Calculate Platform Credits Burned from ledger entries
    const creditsBurned = creditTransactions
      .filter((t) => t.amount < 0)
      .reduce((acc, t) => acc + Math.abs(t.amount), 0);

    // Calculate model volume shares dynamically (no hardcoded fallback array!)
    const displayModels = Object.entries(modelCounts).map(([name, count]) => {
      const share = totalRequests > 0 ? Math.round((count / totalRequests) * 100) : 0;
      return { modelId: name, name, count, share };
    }).sort((a, b) => b.count - a.count);



    const colorPalette = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500', 'bg-indigo-500'];

    // Execution mode percentages
    const byokPercent = totalRequests > 0 ? Math.round((byokRequests / totalRequests) * 100) : 0;
    const platformPercent = totalRequests > 0 ? 100 - byokPercent : 0;

    // Daily Credit Consumption (Last 7 Days)
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const todayIdx = new Date().getDay();
    const dayLabels = [...days.slice(todayIdx), ...days.slice(0, todayIdx)];

    // Aggregate debits per day
    const dailyCredits: Record<string, number> = {};
    creditTransactions.forEach((t) => {
      if (t.amount < 0) {
        const d = new Date(t.timestamp || Date.now());
        const dayName = days[d.getDay() === 0 ? 6 : d.getDay() - 1];
        dailyCredits[dayName] = (dailyCredits[dayName] || 0) + Math.abs(t.amount);
      }
    });

    const dailyBars = dayLabels.map((day) => ({
      day,
      credits: Math.round((dailyCredits[day] || 0) * 100) / 100
    }));

    const maxCredits = Math.max(...dailyBars.map((d) => d.credits), 1);
    const estByokSavings = (byokRequests * 0.002).toFixed(2);

    return {
      totalRequests,
      totalTokens,
      creditsBurned: Math.round(creditsBurned * 100) / 100,
      byokRequests,
      platformRequests,
      byokPercent,
      platformPercent,
      displayModels,
      colorPalette,
      dailyBars,
      maxCredits,
      estByokSavings
    };
  }, [conversations, creditTransactions, models]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs mb-1 dark:text-indigo-400">
            <BarChart3 className="h-4 w-4" />
            <span>Real-Time Telemetry</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172554] dark:text-white">Usage Analytics</h1>
          <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
            Dynamic telemetry breakdown calculated live from your prompt requests and credit ledger.
          </p>
        </div>

        {/* Time range switcher */}
        <AnimatedTabs
          layoutId="analytics-timerange"
          size="sm"
          tabs={[
            { id: '7d', label: '7D' },
            { id: '30d', label: '30D' },
            { id: '90d', label: '90D' }
          ]}
          activeTab={timeRange}
          onChange={(id) => setTimeRange(id as '7d' | '30d' | '90d')}
        />
      </div>

      {/* KPI Cards */}
      <StaggerList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StaggerItem>
          <div className="studio-card p-4">
            <span className="text-[11px] font-semibold text-slate-400 block mb-1 dark:text-slate-500">Total Requests</span>
            <span className="text-2xl font-bold text-[#172554] tabular-nums dark:text-white">{analyticsData.totalRequests.toLocaleString()}</span>
            <span className="text-[10px] text-emerald-600 block mt-1 font-medium dark:text-emerald-400">Live Telemetry Count</span>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="studio-card p-4">
            <span className="text-[11px] font-semibold text-slate-400 block mb-1 dark:text-slate-500">Total Tokens Processed</span>
            <span className="text-2xl font-bold text-[#172554] tabular-nums dark:text-white">{analyticsData.totalTokens.toLocaleString()}</span>
            <span className="text-[10px] text-slate-400 block mt-1 dark:text-slate-500">Prompt + Completion</span>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="studio-card p-4">
            <span className="text-[11px] font-semibold text-slate-400 block mb-1 dark:text-slate-500">Platform Credits Burned</span>
            <span className="text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">{analyticsData.creditsBurned} cr</span>
            <span className="text-[10px] text-slate-400 block mt-1 dark:text-slate-500">
              {analyticsData.totalRequests > 0 
                ? `Avg ${(analyticsData.creditsBurned / analyticsData.totalRequests).toFixed(2)} cr / request` 
                : '0 cr / request'}
            </span>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="studio-card p-4">
            <span className="text-[11px] font-semibold text-slate-400 block mb-1 dark:text-slate-500">Estimated Cost Savings (BYOK)</span>
            <span className="text-2xl font-bold text-indigo-700 tabular-nums dark:text-indigo-400">${analyticsData.estByokSavings}</span>
            <span className="text-[10px] text-emerald-600 block mt-1 font-medium dark:text-emerald-400">Direct Provider Routing</span>
          </div>
        </StaggerItem>
      </StaggerList>

      {/* Dynamic Bar Chart for Daily Credit Burn */}
      <div className="studio-card p-5">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Daily Credit Consumption</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Actual credits debited for inference and sandbox runtimes</p>
          </div>
          <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Last 7 Days</span>
        </div>

        <div className="h-48 flex items-end gap-3 sm:gap-6 pt-6 px-2 border-b border-slate-100 dark:border-slate-800">
          {analyticsData.dailyBars.map((d, i) => {
            const heightPercent = d.credits > 0 ? Math.max(12, Math.round((d.credits / analyticsData.maxCredits) * 100)) : 6;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-2 group">
                <span className="text-[10px] font-mono text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                  {d.credits}cr
                </span>
                <div className="w-full max-w-[40px] rounded-t-xl bg-slate-100 h-36 flex items-end overflow-hidden dark:bg-slate-800">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${heightPercent}%` }}
                    transition={{ duration: 0.6, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                    className={`w-full ${d.credits > 0 ? 'bg-gradient-to-t from-indigo-600 to-indigo-400 group-hover:from-indigo-500 group-hover:to-indigo-300' : 'bg-slate-200 dark:bg-slate-700'} rounded-t-xl`}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{d.day}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Breakdown: Model Share & Execution Modes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Model Distribution */}
        <div className="studio-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white">Volume by Model</h3>
          <div className="space-y-2.5 text-xs">
            {analyticsData.displayModels.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 dark:text-slate-500">No model request activity recorded yet for this period.</p>
            ) : (
              analyticsData.displayModels.map((m, i) => {
                const color = analyticsData.colorPalette[i % analyticsData.colorPalette.length];
                return (
                  <div key={m.modelId} className="space-y-1">
                    <div className="flex justify-between font-medium">
                      <span className="text-slate-700 font-semibold dark:text-slate-200">{m.name}</span>
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">{m.share}% ({m.count} req)</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden dark:bg-slate-800">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${m.share}%` }}
                        transition={{ duration: 0.7, delay: i * 0.05 }}
                        className={`h-full rounded-full ${color}`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Mode Comparison: BYOK vs Platform Credits */}
        <div className="studio-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white">Execution Mode Breakdown</h3>
          <div className="space-y-3 text-xs">
            <div className="rounded-xl bg-blue-50/80 p-3.5 border border-blue-100 flex items-center justify-between dark:bg-blue-500/10 dark:border-blue-500/20">
              <div>
                <span className="font-bold text-blue-950 block dark:text-blue-200">Bring-Your-Own-Key (BYOK)</span>
                <span className="text-blue-700 text-[11px] dark:text-blue-300">
                  {analyticsData.byokRequests} requests ({analyticsData.byokPercent}%) • 0 credits billed
                </span>
              </div>
              <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>

            <div className="rounded-xl bg-purple-50/80 p-3.5 border border-purple-100 flex items-center justify-between dark:bg-purple-500/10 dark:border-purple-500/20">
              <div>
                <span className="font-bold text-purple-950 block dark:text-purple-200">Platform Credits (Local/Managed)</span>
                <span className="text-purple-700 text-[11px] dark:text-purple-300">
                  {analyticsData.platformRequests} requests ({analyticsData.platformPercent}%) • {analyticsData.creditsBurned} credits consumed
                </span>
              </div>
              <Cpu className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
