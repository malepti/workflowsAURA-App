/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { MotionConfig, AnimatePresence } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { RightPanel } from './components/RightPanel';
import { ToastContainer } from './components/ToastContainer';
import { PageTransition } from './components/ui/MotionPrimitives';
import { AuraLogo } from './components/ui/AuraLogo';
import { HomeView } from './components/views/HomeView';
import { ChatView } from './components/views/ChatView';
import { ExploreModelsView } from './components/views/ExploreModelsView';
import { ApiKeyManagerView } from './components/views/ApiKeyManagerView';
import { CreditWalletView } from './components/views/CreditWalletView';
import { SubscriptionView } from './components/views/SubscriptionView';
import { PluginMarketplaceView } from './components/views/PluginMarketplaceView';
import { WorkflowBuilderView } from './components/views/WorkflowBuilderView';
import { CodeAssistantView } from './components/views/CodeAssistantView';
import { CodeReviewAgentView } from './components/views/CodeReviewAgentView';
import { PromptStudioView } from './components/views/PromptStudioView';
import { PresentationStudioView } from './components/views/PresentationStudioView';

import { DocumentAnalysisView } from './components/views/DocumentAnalysisView';
import { KnowledgeBaseView } from './components/views/KnowledgeBaseView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { AccountSettingsView } from './components/views/AccountSettingsView';
import { AdminConsoleView } from './components/views/AdminConsoleView';
import { UserGuideView } from './components/views/UserGuideView';
import { AuthView } from './components/views/AuthView';
import { LandingView } from './components/views/LandingView';
import { ChartsView } from './components/views/ChartsView';
import { Loader2 } from 'lucide-react';

const MainContent: React.FC = () => {
  const { currentView, startNewChat, isAuthenticated, isAppReady } = useApp();
  const [unauthPage, setUnauthPage] = useState<'landing' | 'auth'>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');

  // Keyboard shortcut listener for Cmd/Ctrl+K to start new chat
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        startNewChat();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [startNewChat]);

  const renderCurrentView = () => {
    switch (currentView) {
      case 'home':
        return <HomeView />;
      case 'chat':
        return <ChatView />;
      case 'explore':
        return <ExploreModelsView />;
      case 'api-keys':
        return <ApiKeyManagerView />;
      case 'wallet':
        return <CreditWalletView />;
      case 'subscription':
        return <SubscriptionView />;
      case 'plugins':
        return <PluginMarketplaceView />;
      case 'workflows':
        return <WorkflowBuilderView />;
      case 'code-assistant':
        return <CodeAssistantView />;
      case 'code-review':
        return <CodeReviewAgentView />;
      case 'prompt-studio':
        return <PromptStudioView />;
      case 'doc-analysis':
        return <DocumentAnalysisView />;
      case 'knowledge-base':
        return <KnowledgeBaseView />;
      case 'presentation-studio':
        return <PresentationStudioView />;
      case 'charts':
        return <ChatView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'account':
        return <AccountSettingsView />;
      case 'admin':
        return <AdminConsoleView />;
      case 'user-guide':
        return <UserGuideView />;
      default:
        return <HomeView />;
    }
  };

  if (!isAuthenticated) {
    return (
      <>
        {unauthPage === 'landing' ? (
          <LandingView
            onGetStarted={(mode = 'signup') => {
              setAuthInitialMode(mode);
              setUnauthPage('auth');
            }}
          />
        ) : (
          <AuthView
            initialMode={authInitialMode}
            onBackToLanding={() => setUnauthPage('landing')}
          />
        )}
        <ToastContainer />
      </>
    );
  }

  if (!isAppReady) {
    return (
      <div className="flex h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-[#F8FAFC] dark:bg-[#090E1A]">
        <AuraLogo size={64} animated />
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin" />
          <span>Initializing AuraAI workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-[100dvh] w-full max-w-full flex-col overflow-hidden bg-[#F8FAFC] dark:bg-[#090E1A] transition-colors duration-200">
        <Navbar />
        <div className="flex flex-1 min-w-0 overflow-hidden relative">
          <Sidebar />
          <main className="flex-1 min-w-0 overflow-hidden flex flex-col relative">
            <AnimatePresence mode="wait">
              <PageTransition viewKey={currentView} className="flex-1 min-w-0 overflow-hidden flex flex-col h-full">
                {renderCurrentView()}
              </PageTransition>
            </AnimatePresence>
          </main>
          <RightPanel />
        </div>
        <ToastContainer />
      </div>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainContent />
    </AppProvider>
  );
}
