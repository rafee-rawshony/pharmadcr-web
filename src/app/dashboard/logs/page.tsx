'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

export default function ActivityLogsPage() {
  return (
    <DashboardShell
      title="Activity Logs"
      subtitle="Audit trail of field check-ins, approvals, and system actions"
    >
      <PhasePlaceholder
        moduleName="System & Field Activity Logs"
        description="Chronological audit log for manager approvals, MPO submissions, and authentication events."
        plannedFeatures={[
          'Searchable event timeline filtered by actor, role, action type, and date range.',
          'Immutable audit history for doctor approvals, tour plan edits, and stock updates.',
          'Exportable CSV reports for compliance and field supervision reviews.',
        ]}
      />
    </DashboardShell>
  );
}
