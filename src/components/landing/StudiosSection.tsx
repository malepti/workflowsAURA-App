import React, { useEffect, useState } from 'react';
import {
  Code2,
  ShieldAlert,
  FlaskConical,
  FileText,
  Presentation,
  Layers,
} from 'lucide-react';

const STUDIOS = [
  {
    id: 'code-assistant',
    title: 'Code Assistant',
    badge: 'Sandbox Execution',
    icon: Code2,
    summary: 'Write, debug, and run code live across Cloud & Local Ollama models.',
    highlights: ['Multi-language generation', 'Live sandbox output', 'Zero-fee local option'],
  },
  {
    id: 'code-review',
    title: 'Code Review Agent',
    badge: 'Security & Git',
    icon: ShieldAlert,
    summary: 'Inspect Git diffs, catch security flaws, and get severity-ranked fixes.',
    highlights: ['Security scanning', 'Git diff integration', 'Actionable refactors'],
  },
  {
    id: 'prompt-studio',
    title: 'Prompt Testing Studio',
    badge: 'Versioning & Evals',
    icon: FlaskConical,
    summary: 'Version prompts, compare models side-by-side, and score pass rates.',
    highlights: ['Magic Enhancer', 'Model benchmarking', 'Latency & token metrics'],
  },
  {
    id: 'doc-analysis',
    title: 'Document Analysis',
    badge: 'Grounded Q&A',
    icon: FileText,
    summary: 'Index PDFs & reports into vector stores for citation-backed answers.',
    highlights: ['FAISS, Qdrant, pgvector', 'Source chunk links', 'Guardrail protection'],
  },
  {
    id: 'slide-studio',
    title: 'AI Slide & Doc Studio',
    badge: 'PPTX & PDF Export',
    icon: Presentation,
    summary: 'Turn prompts or notes into structured slide decks with instant export.',
    highlights: ['Custom layouts', 'Visual storytelling', '1-click PDF & PPTX'],
  },
];

export const StudiosSection: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % STUDIOS.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const active = STUDIOS[activeIdx];
  const ActiveIcon = active.icon;

  return (
    <section
      id="scene-studios"
      className="relative min-h-[100svh] flex items-center px-6 sm:px-10 lg:px-12 py-24"
    >
      <div className="max-w-[1380px] mx-auto w-full space-y-8 scene-reveal">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-zinc-200/75 dark:bg-zinc-800/80 border border-zinc-300/80 dark:border-zinc-700/80 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
              <Layers className="w-3.5 h-3.5 text-[#FF4D00]" />
              <span>04 — Specialized AI Studios</span>
            </div>

            <h2
              className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[#111113] dark:text-[#F4F4F5]"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Five Studios.{' '}
              <span className="text-[#FF4D00]">
                One Workspace.
              </span>
            </h2>
          </div>

          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
            0{activeIdx + 1} / 05 • Auto-showcasing
          </span>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 space-y-2.5">
            {STUDIOS.map((studio, idx) => {
              const Icon = studio.icon;
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={studio.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-300 cursor-pointer flex items-center gap-3 ${
                    isSelected
                      ? 'bg-white dark:bg-[#141416] border-[#FF4D00] shadow-lg scale-[1.01]'
                      : 'bg-white/70 dark:bg-[#141416]/60 border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl transition-colors ${
                      isSelected
                        ? 'bg-[#FF4D00] text-white'
                        : 'bg-zinc-200/75 dark:bg-zinc-800 text-[#111113] dark:text-zinc-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5] truncate">
                      {studio.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {studio.badge}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 p-7 sm:p-9 rounded-3xl bg-white/85 dark:bg-[#141416]/85 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800 shadow-2xl flex flex-col justify-between">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-200/75 dark:bg-zinc-800 text-[#111113] dark:text-[#F4F4F5] text-xs font-semibold">
                <ActiveIcon className="w-4 h-4 text-[#FF4D00]" />
                <span>{active.badge}</span>
              </div>

              <h3
                className="text-2xl sm:text-3xl font-bold text-[#111113] dark:text-[#F4F4F5]"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {active.title}
              </h3>

              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {active.summary}
              </p>

              <div className="grid sm:grid-cols-3 gap-3 pt-1">
                {active.highlights.map((h) => (
                  <div
                    key={h}
                    className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                  >
                    {h}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center gap-2">
              {STUDIOS.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={s.title}
                  onClick={() => setActiveIdx(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    i === activeIdx
                      ? 'w-8 bg-[#FF4D00]'
                      : 'w-2 bg-zinc-300 dark:bg-zinc-700'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
