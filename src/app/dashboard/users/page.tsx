'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PhasePlaceholder } from '@/components/dashboard/PhasePlaceholder';

export default function UsersAndRolesPage() {
  return (
    <DashboardShell
      title="Users & Roles"
      subtitle="Manage Admin, Manager, and MPO portal credentials"
      adminOnly
    >
      <PhasePlaceholder
        moduleName="User & Role Administration"
        description="Provision accounts, assign ADMIN/MANAGER/MPO roles, and manage account status."
        plannedFeatures={[
          'Create new Admin, Manager, and MPO accounts with territory mapping.',
          'Activate, suspend, or reset credentials for field personnel.',
          'Enforce WEB vs. MOBILE client access boundaries per role.',
        ]}
      />
    </DashboardShell>
  );
}
