'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

function MpoProgressContent() {
  const searchParams = useSearchParams();
  const mpoId = searchParams.get('mpoId');
  const mpoName = searchParams.get('name');

  const contextNote = mpoId
    ? `Selected MPO: ${mpoName || `ID #${mpoId}`} (ID: ${mpoId}). Detailed chamber-level visit logs will load here in Phase 2.`
    : undefined;

  return (
    <PhasePlaceholder
      moduleName="MPO Chamber & Call Progress"
      description="Granular chamber coverage, call frequency, and prescription reporting by MPO."
      contextNote={contextNote}
      plannedFeatures={[
        'Chamber-by-chamber visit breakdown with check-in timestamps and GPS verification.',
        'Product detailing and sample/gift distribution tracking per doctor call.',
        'Date-range filtering and territory-level performance comparisons.',
      ]}
    />
  );
}

export default function MpoProgressPage() {
  return (
    <DashboardShell
      title="MPO Progress"
      subtitle="Detailed chamber coverage and field call analytics"
    >
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-[#1F2937] bg-[#131A29]" />
        }
      >
        <MpoProgressContent />
      </Suspense>
    </DashboardShell>
  );
}
