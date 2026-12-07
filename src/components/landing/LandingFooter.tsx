import React from 'react';
import { AuraLogo } from '../ui/AuraLogo';

interface LandingFooterProps {
  onScrollTo: (id: string) => void;
  onGetStarted: (mode?: 'login' | 'signup') => void;
  onNavigateToView?: (view: string) => void;
}

export const LandingFooter: React.FC<LandingFooterProps> = ({
  onScrollTo,
  onGetStarted,
  onNavigateToView,
}) => {
  const handleAppLink = (view: string, fallbackSection: string) => {
    if (onNavigateToView) {
      onNavigateToView(view);
    } else {
      onScrollTo(fallbackSection);
    }
  };

  return (
    <footer className="relative z-10 border-t border-[#E8DFD0] dark:border-[#343832] bg-[#F5F1E8]/90 dark:bg-[#222321]/95 backdrop-blur-md px-6 sm:px-10 lg:px-12 py-12">
      <div className="max-w-[1380px] mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="space-y-2">
          <AuraLogo size={28} showWordmark />
          <p className="text-xs text-[#343832]/80 dark:text-[#E8DFD0]/70">
            One Intelligence. Infinite Possibilities.
          </p>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-xs font-medium text-[#343832] dark:text-[#E8DFD0]">
          <button
            type="button"
            onClick={() => onScrollTo('scene-hero')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            Product
          </button>
          <button
            type="button"
            onClick={() => handleAppLink('explore', 'scene-showcase')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            Explore Models
          </button>
          <button
            type="button"
            onClick={() => handleAppLink('code-assistant', 'scene-showcase')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            AI Studios
          </button>
          <button
            type="button"
            onClick={() => handleAppLink('workflow-builder', 'scene-showcase')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            Workflows
          </button>
          <button
            type="button"
            onClick={() => handleAppLink('guide', 'scene-enterprise')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            Documentation
          </button>
          <button
            type="button"
            onClick={() => handleAppLink('api-keys', 'scene-enterprise')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            API
          </button>
          <button
            type="button"
            onClick={() => onGetStarted('login')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onGetStarted('login')}
            className="hover:text-[#C66B45] transition-colors cursor-pointer"
          >
            Terms of Service
          </button>
        </div>
      </div>

      <div className="max-w-[1380px] mx-auto mt-8 pt-6 border-t border-[#E8DFD0] dark:border-[#343832] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#343832]/75 dark:text-[#E8DFD0]/65">
        <span>© {new Date().getFullYear()} AuraAI. All rights reserved.</span>
        <span>Built with multi-model orchestration &amp; encrypted BYOK infrastructure.</span>
      </div>
    </footer>
  );
};
