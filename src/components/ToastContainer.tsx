import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext';
import { springTransition } from './ui/MotionPrimitives';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => {
          const icons = {
            success: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
            error: <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />,
            warning: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />,
            info: <Info className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          };

          const bgStyles = {
            success: 'border-emerald-200/90 bg-white/95 text-emerald-950 dark:border-emerald-500/30 dark:bg-slate-900/95 dark:text-emerald-100',
            error: 'border-rose-200/90 bg-white/95 text-rose-950 dark:border-rose-500/30 dark:bg-slate-900/95 dark:text-rose-100',
            warning: 'border-amber-200/90 bg-white/95 text-amber-950 dark:border-amber-500/30 dark:bg-slate-900/95 dark:text-amber-100',
            info: 'border-indigo-200/90 bg-white/95 text-indigo-950 dark:border-indigo-500/30 dark:bg-slate-900/95 dark:text-indigo-100'
          };

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={springTransition}
              className={`pointer-events-auto flex items-center justify-between rounded-2xl border p-3.5 shadow-lg backdrop-blur-xl text-xs font-medium ${bgStyles[toast.type]}`}
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                {icons[toast.type]}
                <span className="leading-snug">{toast.message}</span>
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors dark:hover:text-slate-200 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
