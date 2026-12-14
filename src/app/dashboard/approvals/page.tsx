'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ImageOff,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  Stethoscope,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Toast, ToastState } from '@/components/ui/Toast';
import { ApiError, doctorsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PendingDoctor } from '@/types/dashboard';

// Doctor verification queue with nameplate zoom and rejection modal
export default function DoctorApprovalsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [doctors, setDoctors] = useState<PendingDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Nameplate photo zoom modal state
  const [zoomDoctor, setZoomDoctor] = useState<PendingDoctor | null>(null);
  const [zoomScale, setZoomScale] = useState(1);

  // Rejection modal state
  const [rejectTarget, setRejectTarget] = useState<PendingDoctor | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const fetchPendingDoctors = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const list = await doctorsApi.getPendingDoctors();
      setDoctors(list);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load pending doctors.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchPendingDoctors(false);
  }, [authLoading, isAuthenticated, fetchPendingDoctors]);

  // Close open modals on Escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (zoomDoctor) {
        setZoomDoctor(null);
      } else if (rejectTarget && processingId === null) {
        setRejectTarget(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomDoctor, rejectTarget, processingId]);

  const filteredDoctors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return doctors;

    return doctors.filter((doc) =>
      [
        doc.doctor_name,
        doc.bmdc_reg_no,
        doc.submitted_by_mpo,
        doc.territory_name,
        doc.specialty,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query)),
    );
  }, [doctors, searchQuery]);

  const handleApprove = async (doctor: PendingDoctor) => {
    setProcessingId(doctor.doctor_id);
    try {
      await doctorsApi.verifyDoctor({
        doctor_id: doctor.doctor_id,
        action: 'APPROVED',
      });
      setDoctors((prev) =>
        prev.filter((item) => item.doctor_id !== doctor.doctor_id),
      );
      showToast('success', `${doctor.doctor_name} enlistment has been approved.`);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to approve doctor enlistment.';
      showToast('error', msg);
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectModal = (doctor: PendingDoctor) => {
    setRejectTarget(doctor);
    setRejectionReason('');
    setRejectError(null);
  };

  const handleConfirmReject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectTarget) return;

    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setRejectError('Please provide a reason for rejecting this doctor enlistment.');
      return;
    }

    setRejectError(null);
    setProcessingId(rejectTarget.doctor_id);
    try {
      await doctorsApi.verifyDoctor({
        doctor_id: rejectTarget.doctor_id,
        action: 'REJECTED',
        rejection_reason: trimmedReason,
      });
      setDoctors((prev) =>
        prev.filter((item) => item.doctor_id !== rejectTarget.doctor_id),
      );
      showToast('success', `${rejectTarget.doctor_name} enlistment was rejected.`);
      setRejectTarget(null);
      setRejectionReason('');
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to reject doctor enlistment.';
      setRejectError(msg);
      showToast('error', msg);
    } finally {
      setProcessingId(null);
    }
  };

  const openZoomModal = (doctor: PendingDoctor) => {
    if (!doctor.nameplate_photo_url) return;
    setZoomScale(1);
    setZoomDoctor(doctor);
  };

  const formatCoordinates = (lat?: number | null, lng?: number | null) => {
    if (lat === null || lat === undefined || lng === null || lng === undefined) {
      return 'Not captured';
    }
    return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  };

  return (
    <DashboardShell
      title="Doctor Enlistment Approvals"
      subtitle="Verify BMDC credentials, chamber GPS, and nameplate photos"
      onRefresh={() => void fetchPendingDoctors(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Search and count toolbar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by doctor name, BMDC reg no, or MPO..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 tabular-nums">
              {filteredDoctors.length} Pending
            </span>
            {searchQuery && doctors.length !== filteredDoctors.length && (
              <span className="tabular-nums">of {doctors.length} total</span>
            )}
          </div>
        </div>

        {/* Loading state */}
        {loading && doctors.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              />
            ))}
          </div>
        ) : error && doctors.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Could not load pending doctor enlistments
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchPendingDoctors(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredDoctors.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {searchQuery
                ? 'No matching doctor enlistments'
                : 'No pending doctor enlistments'}
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {searchQuery
                ? 'Try searching with another doctor name, BMDC registration number, or MPO name.'
                : 'All submitted doctor enlistment requests have been reviewed.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredDoctors.map((doctor) => {
              const isBusy = processingId === doctor.doctor_id;

              return (
                <article
                  key={doctor.doctor_id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
                >
                  <div>
                    {/* Header with Name, Badges, and Photo Thumbnail */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-slate-900">
                            {doctor.doctor_name}
                          </h2>
                          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            Cat: {doctor.category}
                          </span>
                        </div>

                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <Award className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>BMDC Reg: {doctor.bmdc_reg_no}</span>
                        </p>

                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                          <Stethoscope className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {doctor.degree} · {doctor.specialty}
                          </span>
                        </p>
                      </div>

                      {/* Nameplate photo thumbnail */}
                      <div className="shrink-0">
                        {doctor.nameplate_photo_url ? (
                          <button
                            type="button"
                            onClick={() => openZoomModal(doctor)}
                            className="group relative block h-20 w-28 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition-colors hover:border-blue-500"
                            title="Click to inspect nameplate photo"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={doctor.nameplate_photo_url}
                              alt={`${doctor.doctor_name} nameplate`}
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/75 py-0.5 text-[10px] font-medium text-white">
                              <ZoomIn className="h-3 w-3 text-blue-300" />
                              Zoom
                            </span>
                          </button>
                        ) : (
                          <div className="flex h-20 w-28 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                            <ImageOff className="h-4 w-4" />
                            <span className="mt-1 text-[10px]">No photo</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Chamber & Submission Details */}
                    <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                          Chamber Address
                        </span>
                        <p className="mt-0.5 flex items-start gap-1.5 text-slate-700">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {doctor.chamber_name ? `${doctor.chamber_name} — ` : ''}
                            {doctor.chamber_address}
                          </span>
                        </p>
                      </div>

                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                          GPS Coordinates
                        </span>
                        <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-700">
                          <Navigation className="h-3 w-3 shrink-0 text-blue-600" />
                          <span>
                            {formatCoordinates(doctor.latitude, doctor.longitude)}
                          </span>
                        </p>
                      </div>

                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                          Submitted By
                        </span>
                        <p className="mt-0.5 flex items-center gap-1.5 text-slate-700">
                          <User className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {doctor.submitted_by_mpo || 'MPO'}
                            {doctor.territory_name
                              ? ` · ${doctor.territory_name}`
                              : ''}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-4 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openRejectModal(doctor)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleApprove(doctor)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Approve</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Nameplate Photo Zoom Modal */}
      {zoomDoctor && zoomDoctor.nameplate_photo_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomDoctor(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-slate-900">
                  {zoomDoctor.doctor_name} — Nameplate Photo
                </h3>
                <p className="text-xs text-slate-500">
                  BMDC Reg: {zoomDoctor.bmdc_reg_no}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  title="Zoom Out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Zoom Out</span>
                </button>

                <span className="min-w-[48px] text-center text-xs font-semibold text-slate-700 tabular-nums">
                  {Math.round(zoomScale * 100)}%
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setZoomScale((s) => Math.min(3, Number((s + 0.25).toFixed(2))))
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  title="Zoom In"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Zoom In</span>
                </button>

                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  title="Reset Zoom"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => setZoomDoctor(null)}
                  className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  aria-label="Close photo preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Zoom Canvas */}
            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomDoctor.nameplate_photo_url}
                alt={`${zoomDoctor.doctor_name} nameplate full view`}
                style={{
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'center center',
                }}
                className="max-h-[65vh] rounded-lg border border-slate-200 bg-white object-contain shadow-sm transition-transform duration-150"
              />
            </div>
          </div>
        </div>
      )}

      {/* Reject Doctor Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (processingId === null) setRejectTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Reject Doctor Enlistment
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {rejectTarget.doctor_name} (BMDC: {rejectTarget.bmdc_reg_no})
                </p>
              </div>
              <button
                type="button"
                disabled={processingId !== null}
                onClick={() => setRejectTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close reject dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="rejection-reason"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  Rejection Reason
                </label>
                <textarea
                  id="rejection-reason"
                  rows={4}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  disabled={processingId !== null}
                  placeholder="e.g., Blurry nameplate photo, BMDC number mismatch, or duplicate chamber entry..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                />
                {rejectError && (
                  <p className="mt-1.5 text-xs text-red-600">{rejectError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={processingId !== null}
                  onClick={() => setRejectTarget(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {processingId !== null && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>Confirm Reject</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </DashboardShell>
  );
}
