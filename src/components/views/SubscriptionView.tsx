import React, { useState } from 'react';
import {
  Check,
  Zap,
  Download
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SUBSCRIPTION_PLANS } from '../../lib/mockData';
import { AnimatedTabs, StaggerList, StaggerItem } from '../ui/MotionPrimitives';

export const SubscriptionView: React.FC = () => {
  const { user, upgradeSubscription, addToast } = useApp();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  const handleSelectPlan = (planId: 'free' | 'plus' | 'pro' | 'enterprise') => {
    if (planId === user.plan) {
      addToast('You are already on this plan.', 'info');
      return;
    }
    upgradeSubscription(planId);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header & Billing Cycle Switch */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/30 dark:text-indigo-300">
            <Zap className="h-3.5 w-3.5 fill-indigo-600 dark:fill-indigo-400" />
            <span>Flexible Plans with Full BYOK Support</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#172554] dark:text-white">
            Choose Your AI Workspace Plan
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed dark:text-slate-400">
            Platform credits unlock managed local & cloud GPU inference. Unlimited BYOK routing is included across every tier.
          </p>

          <div className="pt-1 flex justify-center">
            <AnimatedTabs
              layoutId="subscription-billing-cycle"
              tabs={[
                { id: 'monthly', label: 'Monthly Billing' },
                { id: 'annual', label: 'Annual Billing', badge: 'Save 20%' }
              ]}
              activeTab={billingCycle}
              onChange={(id) => setBillingCycle(id as 'monthly' | 'annual')}
            />
          </div>
        </div>

        {/* Subscription Cards Grid */}
        <StaggerList className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = user.plan === plan.id;
            const price = billingCycle === 'monthly' ? plan.priceMonthly : Math.floor(plan.priceAnnual / 12);

            return (
              <StaggerItem key={plan.id}>
                <div
                  className={`studio-card studio-card-hover h-full p-6 flex flex-col justify-between relative ${
                    isCurrent
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400'
                      : ''
                  }`}
                >
                  {plan.badge && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-3 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider shadow-xs">
                      {plan.badge}
                    </span>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-base font-bold text-[#172554] dark:text-white">{plan.name}</h3>
                      {isCurrent && (
                        <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300">
                          Current
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1 mb-2">
                      <span className="text-3xl font-bold text-[#172554] tabular-nums dark:text-white">${price}</span>
                      <span className="text-xs text-slate-400 font-medium dark:text-slate-500">/ month</span>
                    </div>

                    <p className="text-xs text-slate-500 mb-4 min-h-[36px] dark:text-slate-400">{plan.description}</p>

                    <div className="studio-surface p-3 mb-4 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-[11px] dark:text-slate-500">Monthly Credits</span>
                        <span className="font-bold text-[#172554] tabular-nums dark:text-slate-200">
                          {plan.creditsGranted.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-[11px] dark:text-slate-500">Rate Limit</span>
                        <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                          {plan.maxRequestsPerMin} req/min
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-[11px] dark:text-slate-500">Credit Rollover</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {plan.rolloverSupported ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 mb-6">
                      {plan.features.map((feature, fIdx) => (
                        <div key={fIdx} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5 dark:text-emerald-400" />
                          <span>{feature}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => handleSelectPlan(plan.id)}
                    disabled={isCurrent}
                    className={`w-full rounded-xl py-2.5 text-xs font-semibold transition-all ${
                      isCurrent
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500'
                        : 'studio-btn-primary py-2.5'
                    }`}
                  >
                    {isCurrent ? 'Active Plan' : `Upgrade to ${plan.name}`}
                  </button>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerList>

        {/* Invoice & Billing History */}
        <div className="studio-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Invoices & Payment History</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">View and download previous billing receipts.</p>
            </div>
            <button
              onClick={() => addToast('Receipt downloaded.', 'success')}
              className="studio-btn-secondary py-1.5 px-3 text-indigo-600 dark:text-indigo-400"
            >
              <Download className="h-3.5 w-3.5" /> Download Latest
            </button>
          </div>

          <div className="space-y-2 text-xs">
            {[
              { id: 'INV-2026-001', date: '2026-10-01', amount: '$0.00', status: 'Paid', desc: 'Free Plan Monthly Cycle' },
              { id: 'INV-2026-002', date: '2026-09-01', amount: '$0.00', status: 'Paid', desc: 'Free Plan Monthly Cycle' }
            ].map((inv) => (
              <div
                key={inv.id}
                className="studio-surface flex items-center justify-between p-3 font-medium"
              >
                <div>
                  <span className="font-bold text-[#172554] mr-2 dark:text-white">{inv.id}</span>
                  <span className="text-slate-500 dark:text-slate-400">{inv.desc}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-400 text-[11px] dark:text-slate-500">{inv.date}</span>
                  <span className="font-bold text-[#172554] tabular-nums dark:text-white">{inv.amount}</span>
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {inv.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
