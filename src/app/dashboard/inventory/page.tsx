'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

export default function InventoryPage() {
  return (
    <DashboardShell
      title="Products & Stock"
      subtitle="Manage pharmaceutical product catalog and sample stock allocations"
      adminOnly
    >
      <PhasePlaceholder
        moduleName="Products & Sample Stock"
        description="Maintain the medicine catalog, promotional literature, and MPO sample quotas."
        plannedFeatures={[
          'Add and update brand names, generic compositions, dosage forms, and SKU codes.',
          'Track promotional sample and gift stock allocations distributed to MPOs.',
          'Monitor low-stock alerts and monthly sample reconciliation.',
        ]}
      />
    </DashboardShell>
  );
}
