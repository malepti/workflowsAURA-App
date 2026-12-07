import React from 'react';
import { Lock, Shield, Server, BarChart3, Wallet, Activity } from 'lucide-react';

const LAYERS = [
  {
    title: 'Security & Credentials',
    items: ['AES-256-GCM Encrypted BYOK', 'Input & Streaming Guardrails'],
    icon: Lock,
  },
  {
    title: 'Resilient AI Gateway',
    items: ['OpenAI-Compatible Gateway', 'Rate Limiting & Circuit Breakers'],
    icon: Server,
  },
  {
    title: 'Governance & Billing',
    items: ['Credit Wallet & Subscriptions', 'Usage Analytics & Admin Console'],
    icon: BarChart3,
  },
];

export const EnterpriseSection: React.FC = () => {
  return (
    <section
      id="scene-enterprise"
      className="relative min-h-[90svh] flex items-center px-6 sm:px-10 lg:px-12 py-24"
    >
      <div className="max-w-[1380px] mx-auto w-full grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5 space-y-5 scene-reveal">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#E8DFD0]/75 dark:bg-[#343832]/80 border border-[#E5A77E]/35 text-xs font-semibold text-[#222321] dark:text-[#E8DFD0]">
            <Shield className="w-3.5 h-3.5 text-[#C66B45]" />
            <span>Enterprise Infrastructure</span>
          </div>

          <h2
            className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[#222321] dark:text-[#F5F1E8]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Built for Control.
            <br />
            <span className="text-[#C66B45] dark:text-[#E5A77E]">
              Designed for Scale.
            </span>
          </h2>

          <p className="text-base text-[#343832] dark:text-[#E8DFD0]/80 leading-relaxed">
            Encrypted keys, active guardrails, circuit-breaker failover, and real-time cost visibility out of the box.
          </p>

          <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F1E8]/85 dark:bg-[#343832]/75 border border-[#E8DFD0] dark:border-[#E8DFD0]/15">
              <Activity className="w-3.5 h-3.5 text-[#C66B45]" /> Circuit Breakers
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F1E8]/85 dark:bg-[#343832]/75 border border-[#E8DFD0] dark:border-[#E8DFD0]/15">
              <Wallet className="w-3.5 h-3.5 text-[#C66B45]" /> Credit Governance
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 scene-reveal">
          <div className="space-y-3.5 p-5 sm:p-6 rounded-3xl bg-[#F5F1E8]/90 dark:bg-[#222321]/85 backdrop-blur-md border border-[#E8DFD0] dark:border-[#343832] shadow-2xl">
            {LAYERS.map((layer) => {
              const Icon = layer.icon;
              return (
                <div
                  key={layer.title}
                  className="p-4 sm:p-5 rounded-2xl bg-white/70 dark:bg-[#343832]/55 border border-[#E8DFD0] dark:border-[#E8DFD0]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="p-2.5 rounded-xl bg-[#E8DFD0]/75 dark:bg-[#222321] text-[#C66B45]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#222321] dark:text-[#F5F1E8]">
                        {layer.title}
                      </div>
                      <div className="text-xs text-[#343832]/80 dark:text-[#E8DFD0]/70 mt-0.5">
                        {layer.items.join(' • ')}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 self-start sm:self-center px-2.5 py-1 rounded-full bg-[#E8DFD0]/70 dark:bg-[#222321] text-[#222321] dark:text-[#E8DFD0] text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C66B45]" />
                    Active
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
