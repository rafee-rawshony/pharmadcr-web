'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

export default function AssignTourPlansPage() {
  return (
    <DashboardShell
      title="Assign Tour Plan"
      subtitle="Schedule and lock monthly or weekly MPO field tour plans"
    >
      <PhasePlaceholder
        moduleName="Tour Plan Assignment"
        description="Plan, assign, and monitor territory chamber schedules for field MPOs."
        plannedFeatures={[
          'Assign daily chamber visit targets and doctor call lists per MPO.',
          'Calendar-based tour plan view with conflict and territory coverage validation.',
          'Lock approved tour plans or handle deviation requests from mobile field staff.',
        ]}
      />
    </DashboardShell>
  );
}
