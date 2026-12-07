import React from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { AuraLogo } from '../ui/AuraLogo';

interface FinalRevealSectionProps {
  isAuthenticated?: boolean;
  onGetStarted: (mode?: 'login' | 'signup') => void;
  onEnterWorkspace?: () => void;
  onExploreTop: () => void;
}

export const FinalRevealSection: React.FC<FinalRevealSectionProps> = ({
  isAuthenticated,
  onGetStarted,
  onEnterWorkspace,
  onExploreTop,
}) => {
  return (
    <section
      id="scene-reveal"
      className="relative min-h-[100svh] flex items-center justify-center px-6 sm:px-10 py-24 text-center"
    >
      <div className="max-w-3xl mx-auto space-y-7 scene-reveal p-8 sm:p-12 rounded-3xl bg-[#F5F1E8]/90 dark:bg-[#222321]/90 backdrop-blur-xl border border-[#E8DFD0] dark:border-[#343832] shadow-2xl">
        <div className="flex justify-center">
          <AuraLogo size={44} showWordmark />
        </div>

        <h2
          className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.06] text-[#222321] dark:text-[#F5F1E8]"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          Everything you need to work with AI.
          <br />
          <span className="text-[#C66B45] dark:text-[#E5A77E]">
            Nothing standing in your way.
          </span>
        </h2>

        <p className="text-base sm:text-lg text-[#343832] dark:text-[#E8DFD0]/80 max-w-xl mx-auto leading-relaxed">
          Multi-model chat, visual workflows, hybrid knowledge, and five specialized studios — unified in one architectural workspace.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <button
            type="button"
            onClick={() =>
              isAuthenticated && onEnterWorkspace
                ? onEnterWorkspace()
                : onGetStarted('signup')
            }
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-[#F5F1E8] bg-[#C66B45] hover:bg-[#b55c38] transition-colors cursor-pointer"
          >
            {isAuthenticated ? 'Open Workspace' : 'Start Building with AuraAI'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onExploreTop}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-[#222321] dark:text-[#F5F1E8] bg-[#F5F1E8] dark:bg-[#343832] border border-[#E8DFD0] dark:border-[#E8DFD0]/20 hover:border-[#C66B45] transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#C66B45]" />
            Back to Top
          </button>
        </div>
      </div>
    </section>
  );
};
