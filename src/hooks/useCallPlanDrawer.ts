'use client';

import { useCallback, useRef, useState } from 'react';
import { ApiError, dashboardApi } from '@/lib/api';
import {
  CallPlanPeriod,
  MpoChamberBreakdown,
  MpoChamberProgress,
} from '@/types/dashboard';

// Shared state and fetch lifecycle for inspecting an MPO's Call Plan drawer
export function useCallPlanDrawer() {
  const [selectedMpo, setSelectedMpo] = useState<MpoChamberProgress | null>(null);
  const [breakdown, setBreakdown] = useState<MpoChamberBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'PENDING' | 'VISITED'>('PENDING');
  const [period, setPeriod] = useState<CallPlanPeriod>('all');
  const requestIdRef = useRef(0);

  const fetchBreakdown = useCallback(
    async (mpoId: number, targetPeriod: CallPlanPeriod, clearPrevious: boolean) => {
      const currentRequestId = ++requestIdRef.current;
      if (clearPrevious) {
        setBreakdown(null);
      }
      setError(null);
      setLoading(true);

      try {
        const result = await dashboardApi.getMpoCallPlan(mpoId, targetPeriod);
        if (requestIdRef.current !== currentRequestId) return;
        setBreakdown(result);
      } catch (err) {
        if (requestIdRef.current !== currentRequestId) return;
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load Call Plan details.';
        setError(msg);
      } finally {
        if (requestIdRef.current === currentRequestId) {
          setLoading(false);
        }
      }
    },
    [],
  );

  const openCallPlan = useCallback(
    (mpo: MpoChamberProgress) => {
      setSelectedMpo(mpo);
      setActiveTab('PENDING');
      setPeriod('all');
      void fetchBreakdown(mpo.mpo_id, 'all', true);
    },
    [fetchBreakdown],
  );

  const changePeriod = useCallback(
    (nextPeriod: CallPlanPeriod) => {
      setPeriod(nextPeriod);
      if (!selectedMpo) return;
      void fetchBreakdown(selectedMpo.mpo_id, nextPeriod, false);
    },
    [fetchBreakdown, selectedMpo],
  );

  const reloadCurrent = useCallback(() => {
    if (!selectedMpo) return;
    void fetchBreakdown(selectedMpo.mpo_id, period, false);
  }, [fetchBreakdown, period, selectedMpo]);

  const close = useCallback(() => {
    requestIdRef.current += 1;
    setSelectedMpo(null);
    setLoading(false);
  }, []);

  return {
    selectedMpo,
    breakdown,
    loading,
    error,
    activeTab,
    setActiveTab,
    period,
    openCallPlan,
    changePeriod,
    reloadCurrent,
    close,
  };
}
