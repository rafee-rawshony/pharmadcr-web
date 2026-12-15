'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  ImageOff,
  Pill,
  RotateCcw,
  Stethoscope,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { VisitedPrescription } from '@/types/dashboard';

interface PrescriptionViewerModalProps {
  isOpen: boolean;
  prescriptions: VisitedPrescription[];
  initialIndex: number;
  doctorName: string;
  mpoName: string;
  visitDate?: string | null;
  onClose: () => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

function formatCaptureDateTime(rawDate?: string | null): string {
  if (!rawDate) return 'Date N/A';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Read-only light-theme modal for inspecting prescription photos and tagged medicines
export function PrescriptionViewerModal({
  isOpen,
  prescriptions,
  initialIndex,
  doctorName,
  mpoName,
  visitDate,
  onClose,
}: PrescriptionViewerModalProps) {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [imageError, setImageError] = useState(false);
  const [baseSize, setBaseSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(
      Math.min(Math.max(0, initialIndex), Math.max(0, prescriptions.length - 1)),
    );
    setZoom(1);
    setImageError(false);
    setBaseSize(null);
  }, [isOpen, initialIndex, prescriptions.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, onClose]);

  if (!isOpen || prescriptions.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, activeIndex), prescriptions.length - 1);
  const current = prescriptions[safeIndex];
  const hasMultiple = prescriptions.length > 1;

  const switchToIndex = (nextIndex: number) => {
    setActiveIndex(nextIndex);
    setZoom(1);
    setImageError(false);
    setBaseSize(null);
  };

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    const viewport = viewportRef.current;
    if (!viewport || !img.naturalWidth || !img.naturalHeight) return;
    const availWidth = Math.max(220, viewport.clientWidth - 32);
    const availHeight = Math.max(220, viewport.clientHeight - 32);
    const fitScale = Math.min(
      availWidth / img.naturalWidth,
      availHeight / img.naturalHeight,
    );
    setBaseSize({
      width: Math.max(120, Math.round(img.naturalWidth * fitScale)),
      height: Math.max(120, Math.round(img.naturalHeight * fitScale)),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Prescription viewer"
      onClick={onClose}
    >
      {/* Fixed-height modal container so zooming only scales the photo inside the viewport */}
      <div
        className="flex h-[88vh] max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Metadata Header */}
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                <FileText className="h-3 w-3" />
                <span>
                  Rx {safeIndex + 1} of {prescriptions.length}
                </span>
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Read-Only Inspection
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <Stethoscope className="h-3.5 w-3.5 text-blue-600" />
                <span>{doctorName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-slate-400" />
                <span>MPO: {mpoName}</span>
              </span>
              {current.pharmacy_name && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{current.pharmacy_name}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {formatCaptureDateTime(current.capture_time || visitDate)}
                </span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasMultiple && (
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() =>
                    switchToIndex(
                      safeIndex === 0 ? prescriptions.length - 1 : safeIndex - 1,
                    )
                  }
                  className="rounded p-1 text-slate-600 hover:bg-white hover:text-slate-900"
                  aria-label="Previous prescription"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-1.5 text-xs font-semibold text-slate-700 tabular-nums">
                  {safeIndex + 1}/{prescriptions.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    switchToIndex(
                      safeIndex === prescriptions.length - 1 ? 0 : safeIndex + 1,
                    )
                  }
                  className="rounded p-1 text-slate-600 hover:bg-white hover:text-slate-900"
                  aria-label="Next prescription"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
              aria-label="Close prescription viewer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Viewer Body: Zoomable Photo + Tagged Medicines */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-3">
          {/* Prescription Photo Viewport */}
          <div className="flex min-h-0 flex-col overflow-hidden border-b border-slate-200 lg:col-span-2 lg:border-b-0 lg:border-r">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Prescription Image
              </span>
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) =>
                      Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))),
                    )
                  }
                  disabled={zoom <= MIN_ZOOM || !current.image_url || imageError}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[3.25rem] text-center text-xs font-semibold text-slate-700 tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) =>
                      Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))),
                    )
                  }
                  disabled={zoom >= MAX_ZOOM || !current.image_url || imageError}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  disabled={zoom === 1 || !current.image_url || imageError}
                  className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Reset zoom"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div
              ref={viewportRef}
              className="flex min-h-0 flex-1 overflow-auto bg-slate-100 p-4"
            >
              {current.image_url && !imageError ? (
                <div
                  className="m-auto shrink-0"
                  style={
                    baseSize
                      ? {
                          width: `${Math.round(baseSize.width * zoom)}px`,
                          height: `${Math.round(baseSize.height * zoom)}px`,
                        }
                      : undefined
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={current.image_url}
                    alt={`Prescription captured for ${doctorName}`}
                    onLoad={handleImageLoad}
                    onError={() => setImageError(true)}
                    className={
                      baseSize
                        ? 'h-full w-full rounded-lg border border-slate-200 bg-white object-contain shadow-sm'
                        : 'max-h-full max-w-full rounded-lg border border-slate-200 bg-white object-contain shadow-sm'
                    }
                  />
                </div>
              ) : (
                <div className="m-auto flex flex-col items-center justify-center text-center text-slate-500">
                  <ImageOff className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    Prescription image unavailable
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    The photo URL could not be loaded.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Suggested / Tagged Medicines Sidebar */}
          <div className="flex min-h-0 flex-col bg-white">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <Pill className="h-4 w-4 text-blue-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Suggested / Tagged Medicines
                </h3>
              </div>
              <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                {current.medicines.length}
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFC] p-4">
              {current.medicines.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-4 text-center">
                  <p className="text-xs font-medium text-slate-700">
                    No tagged medicines recorded
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Inspect the handwritten prescription image on the left.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {current.medicines.map((med, idx) => (
                    <li
                      key={`${med.product_id}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {med.brand_name || `Product #${med.product_id}`}
                        </p>
                        {med.strength_dosage && (
                          <span className="shrink-0 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            {med.strength_dosage}
                          </span>
                        )}
                      </div>
                      {med.generic_name && (
                        <p className="mt-1 text-xs text-slate-600">
                          {med.generic_name}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
