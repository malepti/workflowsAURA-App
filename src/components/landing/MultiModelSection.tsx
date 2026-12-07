import React, { useEffect, useState } from 'react';
import { Cpu, KeyRound, Route } from 'lucide-react';

const PROVIDERS = [
  { name: 'OpenAI', note: 'GPT-4o' },
  { name: 'Gemini', note: '2.5 Flash' },
  { name: 'Anthropic', note: 'Claude 3.5' },
  { name: 'DeepSeek', note: 'R1 & Coder' },
  { name: 'Mistral', note: 'Mixtral' },
  { name: 'Ollama', note: 'Local • 0 Fee' },
  { name: 'OpenRouter', note: 'Gateway' },
  { name: 'Groq & xAI', note: 'Fast Inference' },
];

export const MultiModelSection: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % PROVIDERS.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section
      id="scene-models"
      className="relative min-h-[100svh] flex items-center px-6 sm:px-10 lg:px-12 py-24"
    >
      <div className="max-w-[1380px] mx-auto w-full grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5 scene-reveal">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-zinc-200/75 dark:bg-zinc-800/80 border border-zinc-300/80 dark:border-zinc-700/80 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
            <Cpu className="w-3.5 h-3.5 text-[#FF4D00]" />
            <span>01 — Multi-Model Layer</span>
          </div>

          <h2
            className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[#111113] dark:text-[#F4F4F5]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Every Model.
            <br />
            <span className="text-[#FF4D00]">
              One Intelligence Layer.
            </span>
          </h2>

          <p className="text-base text-zinc-600 dark:text-zinc-300 max-w-md">
            Switch providers mid-chat, plug in your own API keys, or run private local Ollama models.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#141416]/85 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
              <KeyRound className="w-3.5 h-3.5 text-[#FF4D00]" />
              <span>1-Click BYOK (0 Fee)</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#141416]/85 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-[#111113] dark:text-[#F4F4F5]">
              <Route className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300" />
              <span>Auto Load Balancing</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 scene-reveal">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 p-5 rounded-3xl bg-white/85 dark:bg-[#141416]/85 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800/90 shadow-xl">
            {PROVIDERS.map((provider, i) => {
              const isActive = i === activeIdx;
              return (
                <button
                  key={provider.name}
                  type="button"
                  onClick={() => setActiveIdx(i)}
                  className={`text-left p-3.5 rounded-2xl border transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'bg-[#FF4D00]/10 border-[#FF4D00] scale-[1.03] shadow-md'
                      : 'bg-zinc-50/90 dark:bg-zinc-900/70 border-zinc-200/70 dark:border-zinc-800 opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full transition-transform ${
                          isActive ? 'bg-[#FF4D00] scale-125' : 'bg-zinc-400 dark:bg-zinc-600'
                        }`}
                      />
                      <span className="text-sm font-semibold text-[#111113] dark:text-[#F4F4F5]">
                        {provider.name}
                      </span>
                    </div>
                    {isActive && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#FF4D00]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {provider.note}
                  </p>
                </button>
              );
            })}
            <div className="col-span-2 sm:col-span-4 lg:col-span-2 pt-1 px-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              Requires BYOK, local Ollama, or configured platform credentials.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
