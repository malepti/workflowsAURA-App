import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';

interface HeroSectionProps {
  isAuthenticated?: boolean;
  onGetStarted: (mode?: 'login' | 'signup') => void;
  onEnterWorkspace?: () => void;
  onExplore: () => void;
}

const LIVE_ACTIONS = [
  'Routing to Gemini 2.5 Flash • 0.4s',
  'Running workflowsAURA Parallel DAG…',
  'Indexing PDF into FAISS + Graphify…',
  'Generating Executive Slide Deck…',
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  isAuthenticated,
  onGetStarted,
  onEnterWorkspace,
  onExplore,
}) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % LIVE_ACTIONS.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section
      id="scene-hero"
      className="relative min-h-[100svh] flex items-center px-6 sm:px-10 lg:px-12 pt-28 pb-16"
    >
      <div className="max-w-[1380px] mx-auto w-full grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-7 hero-stagger">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#E8DFD0]/70 dark:bg-[#343832]/80 border border-[#E5A77E]/40 dark:border-[#E5A77E]/25 text-[#222321] dark:text-[#E8DFD0] text-xs font-semibold tracking-wide">
            <span className="w-2 h-2 rounded-full bg-[#C66B45]" />
            <span>One Intelligence. Infinite Possibilities.</span>
          </div>

          <h1
            className="text-4xl sm:text-6xl lg:text-[4.15rem] font-bold tracking-tight leading-[1.04] text-[#222321] dark:text-[#F5F1E8]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Your Entire AI Universe.
            <br />
            <span className="text-[#C66B45] dark:text-[#E5A77E]">
              One Intelligent Workspace.
            </span>
          </h1>

          <p className="max-w-lg text-base sm:text-lg text-[#343832] dark:text-[#E8DFD0]/85 leading-relaxed">
            Bring models, agents, knowledge, and intelligent workflows together. Everything you need to build and work with AI, in one place.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <button
              type="button"
              onClick={() =>
                isAuthenticated && onEnterWorkspace
                  ? onEnterWorkspace()
                  : onGetStarted('signup')
              }
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-[#F5F1E8] bg-[#C66B45] hover:bg-[#b55c38] transition-colors cursor-pointer"
            >
              {isAuthenticated ? 'Enter Workspace' : 'Start Building Free'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onExplore}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-[#222321] dark:text-[#F5F1E8] bg-[#F5F1E8]/80 dark:bg-[#343832]/70 border border-[#E8DFD0] dark:border-[#E8DFD0]/20 hover:border-[#C66B45] transition-colors cursor-pointer"
            >
              Explore the Platform
              <ChevronDown className="w-4 h-4 text-[#C66B45]" />
            </button>
          </div>

          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium tracking-wide text-[#343832]/85 dark:text-[#E8DFD0]/75">
              Multi-model intelligence. Your keys. Your workflows. Your control.
            </p>
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg bg-[#E8DFD0]/55 dark:bg-[#343832]/65 border border-[#E8DFD0] dark:border-[#343832] text-xs font-medium text-[#222321] dark:text-[#E8DFD0]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C66B45] animate-pulse" />
              <span key={tick}>{LIVE_ACTIONS[tick]}</span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onExplore}
        aria-label="Scroll to explore"
        className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[#343832]/70 dark:text-[#E8DFD0]/65 hover:text-[#C66B45] transition-colors cursor-pointer"
      >
        <span>Scroll</span>
        <span className="w-5 h-8 rounded-full border border-[#343832]/30 dark:border-[#E8DFD0]/30 flex items-start justify-center p-1">
          <span className="w-1 h-2 rounded-full bg-[#C66B45] animate-bounce" />
        </span>
      </button>
    </section>
  );
};
