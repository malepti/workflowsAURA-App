import React, { useEffect, useState } from 'react';
import { Database, FileText, Network, Sparkles, Check } from 'lucide-react';

const RAG_STAGES = [
  { label: '01. Upload PDF / Docs', sub: 'Chunk & Sanitize' },
  { label: '02. Hybrid Vector Index', sub: 'FAISS • Qdrant • pgvector' },
  { label: '03. Graphify Entities', sub: 'Relationship Graph' },
  { label: '04. Grounded Answer', sub: 'Verified Citations' },
];

const VECTOR_STORES = ['FAISS', 'Qdrant', 'Pinecone', 'PostgreSQL pgvector', 'Graphify'];

export const KnowledgeSection: React.FC = () => {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStage((s) => (s + 1) % RAG_STAGES.length);
    }, 1700);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section
      id="scene-knowledge"
      className="relative min-h-[100svh] flex items-center px-6 sm:px-10 lg:px-12 py-24"
    >
      <div className="max-w-[1380px] mx-auto w-full grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5 space-y-5 scene-reveal">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-zinc-200/75 dark:bg-zinc-800/80 border border-zinc-300/80 dark:border-zinc-700/80 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
            <Database className="w-3.5 h-3.5 text-[#FF4D00]" />
            <span>03 — Knowledge &amp; RAG</span>
          </div>

          <h2
            className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[#111113] dark:text-[#F4F4F5]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Your Documents.
            <br />
            <span className="text-[#FF4D00]">
              Grounded Answers.
            </span>
          </h2>

          <p className="text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
            Turn files into searchable hybrid vector indexes and entity graphs with citation-backed Q&amp;A.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            {VECTOR_STORES.map((store) => (
              <span
                key={store}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#141416]/85 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]"
              >
                <Sparkles className="w-3 h-3 text-[#FF4D00]" />
                {store}
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 scene-reveal">
          <div className="p-6 sm:p-8 rounded-3xl bg-white/85 dark:bg-[#141416]/85 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 text-[#FF4D00]">
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5]">
                  Live Hybrid RAG &amp; Graphify Flow
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-[#111113] dark:text-[#F4F4F5] text-[11px] font-semibold">
                <Network className="w-3 h-3 text-[#FF4D00]" /> Citation Mode
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {RAG_STAGES.map((item, idx) => {
                const active = idx === stage;
                const done = idx < stage;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setStage(idx)}
                    className={`text-left p-4 rounded-2xl border transition-all duration-300 cursor-pointer ${
                      active
                        ? 'bg-[#FF4D00]/10 border-[#FF4D00] scale-[1.02] shadow-md'
                        : done
                        ? 'bg-zinc-100/80 dark:bg-zinc-800/60 border-zinc-400/50 dark:border-zinc-600'
                        : 'bg-zinc-50/90 dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800 opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#111113] dark:text-[#F4F4F5]">
                        {item.label}
                      </span>
                      {done && <Check className="w-3.5 h-3.5 text-[#FF4D00]" />}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      {item.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
