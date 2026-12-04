import React, { useState } from 'react';
import {
  Wallet,
  Coins,
  Download,
  ShieldCheck,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StaggerList, StaggerItem, AnimatedModal } from '../ui/MotionPrimitives';

export const CreditWalletView: React.FC = () => {
  const {
    user,
    creditTransactions,
    purchaseCreditPack,
    addToast
  } = useApp();

  const [topUpModalOpen, setTopUpModalOpen] = useState(false);

  const packs = [
    { credits: 500, price: 5, popular: false, bonus: '' },
    { credits: 2000, price: 15, popular: true, bonus: '+25% Extra Value' },
    { credits: 5000, price: 35, popular: false, bonus: '+45% Mega Pack' }
  ];

  const handleBuy = (credits: number, price: number) => {
    purchaseCreditPack(credits, price);
    setTopUpModalOpen(false);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFF] p-4 sm:p-6 lg:p-8 dark:bg-[#0B1120]">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs mb-1 dark:text-indigo-400">
              <Wallet className="h-4 w-4" />
              <span>Financial Ledger & Billing</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172554] dark:text-white">
              Credit Wallet & Ledger
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
              Platform credits are consumed for admin-managed local models, sandboxes, and document vectoring.
            </p>
          </div>

          <button
            onClick={() => setTopUpModalOpen(true)}
            className="studio-btn-primary py-2.5 px-4"
          >
            <Coins className="h-4 w-4 text-amber-300" />
            <span>Top-Up Credits</span>
          </button>
        </div>

        {/* Credit Overview Cards */}
        <StaggerList className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StaggerItem>
            <div className="studio-card p-5 h-full">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Available Credits</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                  <Coins className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-[#172554] tabular-nums dark:text-white">
                  {(user?.totalCredits ?? 0).toLocaleString()}
                </span>
                <span className="text-xs text-slate-400 font-medium dark:text-slate-500">credits</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Approx. <span className="font-semibold text-slate-700 dark:text-slate-200">{Math.floor((user?.totalCredits ?? 0) / 2)}</span> requests on managed models.
              </p>
            </div>
          </StaggerItem>

          <StaggerItem>
            <div className="studio-card p-5 h-full">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Monthly Quota</span>
                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 uppercase dark:bg-indigo-500/15 dark:text-indigo-300">
                  {user?.plan || 'free'}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-[#172554] tabular-nums dark:text-white">
                  {user?.monthlyCreditQuota ?? 250}
                </span>
                <span className="text-xs text-slate-400 font-medium dark:text-slate-500">credits/mo</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Next renewal: <span className="font-semibold text-slate-700 dark:text-slate-200">{user?.planRenewalDate || 'End of month'}</span>
              </p>
            </div>
          </StaggerItem>

          <StaggerItem>
            <div className="studio-card p-5 h-full">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">BYOK Unlimited Mode</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <ShieldCheck className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-xl font-bold text-blue-700 dark:text-blue-400">0 Credits Charged</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                When using personal API keys, platform inference fees are strictly waived.
              </p>
            </div>
          </StaggerItem>
        </StaggerList>

        {/* Top-up Packs */}
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3 dark:text-slate-400">
            Instant Credit Top-Up Packs
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {packs.map((p, idx) => (
              <div
                key={idx}
                className={`studio-card studio-card-hover p-5 relative flex flex-col justify-between ${
                  p.popular ? 'border-indigo-400 ring-2 ring-indigo-500/20 dark:border-indigo-500' : ''
                }`}
              >
                {p.popular && (
                  <span className="absolute -top-2.5 right-4 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[9px] font-bold text-white uppercase tracking-wider shadow-xs">
                    Most Popular
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-base font-bold text-[#172554] tabular-nums dark:text-white">
                      {p.credits.toLocaleString()} Credits
                    </span>
                    <span className="text-lg font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                      ${p.price}
                    </span>
                  </div>
                  {p.bonus && (
                    <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 mb-2 dark:bg-amber-500/15 dark:text-amber-300">
                      {p.bonus}
                    </span>
                  )}
                  <p className="text-xs text-slate-500 leading-relaxed mb-4 dark:text-slate-400">
                    Credits never expire and roll over automatically with active accounts.
                  </p>
                </div>

                <button
                  onClick={() => handleBuy(p.credits, p.price)}
                  className="studio-btn-primary w-full"
                >
                  Purchase Pack
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Auditable Credit Ledger Table */}
        <div className="studio-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Auditable Credit Ledger</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Immutable record of credit allocations, inference debits, and admin adjustments.
              </p>
            </div>
            <button
              onClick={() => addToast('Exporting transaction ledger CSV...', 'info')}
              className="studio-btn-secondary py-1.5 px-3 text-indigo-600 dark:text-indigo-400"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFF] text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-100 dark:bg-slate-950/60 dark:text-slate-400 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">Description</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance After</th>
                  <th className="py-3 px-4 font-semibold text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium dark:divide-slate-800 dark:text-slate-300">
                {(creditTransactions || []).map((tx) => {
                  const isPositive = tx.amount > 0;
                  const catStr = String(tx.category || (tx as any).type || 'inference');
                  const timeStr = tx.timestamp || (tx as any).date || 'Just now';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap dark:text-slate-500">{timeStr}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{tx.description || 'Inference'}</span>
                        {tx.auditReason && (
                          <span className="block text-[10px] text-slate-400 dark:text-slate-500">
                            Audit reason: {tx.auditReason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase dark:bg-slate-800 dark:text-slate-300">
                          {catStr.replace('_', ' ')}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold whitespace-nowrap tabular-nums ${
                          isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {isPositive ? `+${tx.amount}` : tx.amount} cr
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums dark:text-slate-400">
                        {tx.balanceAfter !== undefined ? tx.balanceAfter : 'N/A'} cr
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {tx.status || 'completed'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <AnimatedModal isOpen={topUpModalOpen} onClose={() => setTopUpModalOpen(false)} maxWidth="max-w-md">
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#172554] dark:text-white">Add Platform Credits</h3>
              <button
                onClick={() => setTopUpModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              {packs.map((p, idx) => (
                <div
                  key={idx}
                  onClick={() => handleBuy(p.credits, p.price)}
                  className="studio-surface flex items-center justify-between p-3.5 hover:border-indigo-500 hover:bg-indigo-50/40 cursor-pointer transition-all dark:hover:bg-indigo-500/10"
                >
                  <div>
                    <span className="font-bold text-[#172554] text-sm block tabular-nums dark:text-white">
                      +{p.credits.toLocaleString()} Credits
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{p.bonus || 'Standard Top-Up'}</span>
                  </div>
                  <span className="text-sm font-bold text-indigo-700 tabular-nums dark:text-indigo-400">${p.price}</span>
                </div>
              ))}
            </div>
          </div>
        </AnimatedModal>
      </div>
    </div>
  );
};
