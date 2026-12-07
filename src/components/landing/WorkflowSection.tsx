import React, { useEffect, useState } from 'react';
import { GitFork, CheckCircle2, Sparkles, ShieldCheck, Cpu } from 'lucide-react';

const DAG_STEPS = [
  { id: '01', title: 'Prompt Trigger', detail: 'User goal + docs' },
  { id: '02', title: 'Parallel Agents', detail: 'Gemini + Python SQL' },
  { id: '03', title: 'Human Checkpoint', detail: 'Inspect & approve' },
  { id: '04', title: 'Automated Action', detail: 'Slack • Gmail • DB' },
];

export const WorkflowSection: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveStep((s) => (s + 1) % DAG_STEPS.length);
    }, 1600);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section
      id="scene-workflows"
      className="relative min-h-[100svh] flex items-center px-6 sm:px-10 lg:px-12 py-24"
    >
      <div className="max-w-[1380px] mx-auto w-full grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 scene-reveal order-2 lg:order-1">
          <div className="p-6 sm:p-8 rounded-3xl bg-white/85 dark:bg-[#141416]/85 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800 pb-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#FF4D00]">
                  workflowsAURA Live Execution
                </div>
                <div className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] mt-0.5">
                  Visual Multi-Agent DAG
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-[#111113] dark:text-[#F4F4F5] text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#FF4D00] animate-pulse" />
                Running Step {DAG_STEPS[activeStep].id}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {DAG_STEPS.map((step, idx) => {
                const isCurrent = idx === activeStep;
                const isDone = idx < activeStep;
                return (
                  <div
                    key={step.id}
                    onClick={() => setActiveStep(idx)}
                    className={`p-4 rounded-2xl border transition-all duration-300 cursor-pointer ${
                      isCurrent
                        ? 'bg-[#FF4D00]/10 border-[#FF4D00] scale-[1.03] shadow-lg'
                        : isDone
                        ? 'bg-zinc-100/80 dark:bg-zinc-800/60 border-zinc-400/50 dark:border-zinc-600'
                        : 'bg-zinc-50/90 dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-[#FF4D00]">
                        {step.id}
                      </span>
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />
                      ) : isCurrent ? (
                        <span className="w-2 h-2 rounded-full bg-[#FF4D00] animate-ping" />
                      ) : null}
                    </div>
                    <div className="text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
                      {step.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      {step.detail}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5 scene-reveal order-1 lg:order-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-zinc-200/75 dark:bg-zinc-800/80 border border-zinc-300/80 dark:border-zinc-700/80 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
            <GitFork className="w-3.5 h-3.5 text-[#FF4D00]" />
            <span>02 — Agentic Workflows</span>
          </div>

          <h2
            className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[#111113] dark:text-[#F4F4F5]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Prompts to
            <br />
            <span className="text-[#FF4D00]">
              Autonomous Flows.
            </span>
          </h2>

          <p className="text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
            Build visual node pipelines with parallel agents, Python/DB tools, and human approval checkpoints.
          </p>

          <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#141416]/85 border border-zinc-200 dark:border-zinc-800">
              <Sparkles className="w-3.5 h-3.5 text-[#FF4D00]" /> AI DAG Generator
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#141416]/85 border border-zinc-200 dark:border-zinc-800">
              <Cpu className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" /> Parallel Fan-Out
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#141416]/85 border border-zinc-200 dark:border-zinc-800">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FF4D00]" /> Human-in-the-Loop
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
