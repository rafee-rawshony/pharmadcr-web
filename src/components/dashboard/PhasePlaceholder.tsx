import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Layers } from 'lucide-react';

interface PhasePlaceholderProps {
  moduleName: string;
  description: string;
  plannedFeatures: string[];
  contextNote?: string;
}

export function PhasePlaceholder({
  moduleName,
  description,
  plannedFeatures,
  contextNote,
}: PhasePlaceholderProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{moduleName}</h2>
              <p className="mt-1 text-sm text-slate-600">{description}</p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
            Upcoming Module
          </span>
        </div>

        {contextNote && (
          <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            {contextNote}
          </div>
        )}

        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Planned Capabilities
          </h3>
          <ul className="mt-3 space-y-2.5">
            {plannedFeatures.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2.5 text-sm text-slate-600"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Overview</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
