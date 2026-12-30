import React, { useEffect } from 'react';
import { ArrowRight, FileCheck2, Sparkles, X } from 'lucide-react';
import type { MockBuildFlow } from '../types/prepcard';

interface MockExamModeModalProps {
  open: boolean;
  onClose: () => void;
  onSelectFlow: (flow: MockBuildFlow) => void;
  totalUploadedQuestions: number;
}

export const MockExamModeModal: React.FC<MockExamModeModalProps> = ({
  open,
  onClose,
  onSelectFlow,
  totalUploadedQuestions,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mock-mode-modal-title"
      aria-describedby="mock-mode-modal-desc"
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
          <div>
            <h2
              id="mock-mode-modal-title"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              Choose how to build this mock exam
            </h2>
            <p id="mock-mode-modal-desc" className="text-xs text-slate-500 mt-1">
              {totalUploadedQuestions > 0
                ? `${totalUploadedQuestions} uploaded question(s) currently available in your question list.`
                : 'You have not uploaded questions yet. You can upload a paper anytime inside Paper Vault.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exam mode dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option 1: Normal (Uploaded Set Only) */}
          <button
            type="button"
            onClick={() => onSelectFlow('uploaded_only')}
            className="group text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-indigo-700 hover:bg-indigo-50/40 transition-colors flex flex-col justify-between gap-4 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-700/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 group-hover:bg-indigo-900 group-hover:text-white flex items-center justify-center transition-colors">
                <FileCheck2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                  Option 1 · Normal
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Uploaded questions only
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Use your uploaded question set and show selected questions strictly from that
                  list. No extra AI questions will be added.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-indigo-900">
              <span>Use existing set</span>
              <ArrowRight
                className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
          </button>

          {/* Option 2: Original + AI Generated (Uploaded Questions as Syllabus) */}
          <button
            type="button"
            onClick={() => onSelectFlow('hybrid_from_uploads')}
            className="group text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-indigo-700 hover:bg-indigo-50/40 transition-colors flex flex-col justify-between gap-4 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-700/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-900 group-hover:bg-indigo-900 group-hover:text-white flex items-center justify-center transition-colors">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-indigo-700 uppercase tracking-wide">
                  Option 2 · Expanded
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Original + AI generated
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Keep your original uploaded questions and use those questions as the syllabus to
                  generate additional fresh questions alongside them.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-indigo-900">
              <span>Generate additional</span>
              <ArrowRight
                className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
