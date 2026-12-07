import React from 'react';
import { ArrowRight, Moon, Sun, LayoutDashboard } from 'lucide-react';
import { AuraLogo } from '../ui/AuraLogo';

interface LandingNavbarProps {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  isAuthenticated?: boolean;
  onGetStarted: (mode?: 'login' | 'signup') => void;
  onEnterWorkspace?: () => void;
  onScrollTo: (id: string) => void;
}

export const LandingNavbar: React.FC<LandingNavbarProps> = ({
  theme,
  toggleTheme,
  isAuthenticated,
  onGetStarted,
  onEnterWorkspace,
  onScrollTo,
}) => {
  const navItems = [
    { label: 'Overview', id: 'scene-hero' },
    { label: 'Capabilities', id: 'scene-showcase' },
    { label: 'Enterprise', id: 'scene-enterprise' },
    { label: 'Launch', id: 'scene-reveal' },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-40 px-4 sm:px-8 py-4 pointer-events-none">
      <div className="max-w-[1380px] mx-auto flex items-center justify-between px-5 sm:px-7 py-3 rounded-2xl bg-[#F5F1E8]/85 dark:bg-[#222321]/85 backdrop-blur-md border border-[#E8DFD0] dark:border-[#343832] pointer-events-auto">
        <button
          type="button"
          onClick={() => onScrollTo('scene-hero')}
          className="flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
        >
          <AuraLogo size={30} showWordmark />
        </button>

        <nav className="hidden lg:flex items-center gap-8 text-xs font-medium tracking-wide text-[#343832] dark:text-[#E8DFD0]">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onScrollTo(item.id)}
              className="hover:text-[#C66B45] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-xl border border-[#E8DFD0] dark:border-[#343832] bg-[#F5F1E8] dark:bg-[#222321] text-[#222321] dark:text-[#F5F1E8] hover:border-[#C66B45] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {isAuthenticated && onEnterWorkspace ? (
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#F5F1E8] bg-[#C66B45] hover:bg-[#b55c38] transition-colors cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Open Workspace
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onGetStarted('login')}
                className="hidden sm:inline-flex px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#222321] dark:text-[#E8DFD0] hover:bg-[#E8DFD0]/60 dark:hover:bg-[#343832]/60 transition-colors cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onGetStarted('signup')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#F5F1E8] bg-[#C66B45] hover:bg-[#b55c38] transition-colors cursor-pointer"
              >
                Start Building Free
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
