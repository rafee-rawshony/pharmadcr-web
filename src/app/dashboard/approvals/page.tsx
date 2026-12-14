'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

export default function DoctorApprovalsPage() {
  return (
    <DashboardShell
      title="Doctor Approvals"
      subtitle="Review and approve new doctor & chamber onboarding requests"
    >
      <PhasePlaceholder
        moduleName="Doctor Approvals Queue"
        description="Approve, verify, or reject new doctor and chamber requests submitted by field MPOs."
        plannedFeatures={[
          'Filter pending, approved, and rejected doctor registration requests by territory and MPO.',
          'Inspect doctor credentials, specialization, chamber address, and GPS coordinates.',
          'One-click Approve or Reject actions with mandatory rejection reason audit trail.',
        ]}
      />
    </DashboardShell>
  );
}
