'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

export default function TerritoriesPage() {
  return (
    <DashboardShell
      title="Territories"
      subtitle="Manage divisions, areas, and field sales territories"
      adminOnly
    >
      <PhasePlaceholder
        moduleName="Territory Hierarchy Management"
        description="Configure organizational regions, areas, and MPO territory assignments."
        plannedFeatures={[
          'Create and edit Regions, Areas, and Territories across Bangladesh.',
          'Assign Managers to areas and MPOs to dedicated territories.',
          'Monitor active chambers and doctor counts per territory.',
        ]}
      />
    </DashboardShell>
  );
}
