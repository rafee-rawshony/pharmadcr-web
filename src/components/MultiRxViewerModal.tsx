'use client';

import React, { useEffect, useState } from 'react';
import { Clock, FileText, X, ZoomIn } from 'lucide-react';
import { ImageZoomModal } from '@/components/ui/ImageZoomModal';
import { CallPrescriptionEntry } from '@/types/dashboard';

interface MultiRxViewerModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string | null;
  prescriptions: CallPrescriptionEntry[];
  rxCount?: number;
  onClose: () => void;
}

function formatRxTime(raw?: string | null): string | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Reusable Multi-Rx inspection modal shared by MPO Calls and Reports pages
export function MultiRxViewerModal({
  isOpen,
  title,
  subtitle,
  prescriptions,
  rxCount,
  onClose,
}: MultiRxViewerModalProps) {
  const [zoomRx, setZoomRx] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setZoomRx(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && zoomRx === null) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, zoomRx, onClose]);

  if (!isOpen) return null;

  const validRxList = prescriptions.filter((rx) => Boolean(rx?.image_url));
  const totalCount = Math.max(validRxList.length, rxCount ?? 0);

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[1px] sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={`${title} prescriptions`}
        onClick={onClose}
      >
        <div
          className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-semibold text-slate-900">{title}</h3>
                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 tabular-nums">
                  {totalCount} Rx
                </span>
              </div>
              {subtitle && (
                <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Close prescriptions viewer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-5">
            {validRxList.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-12 text-center text-slate-500">
                <FileText className="h-7 w-7 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  No prescription photos available
                </p>
              </div>
            ) : (
              validRxList.map((rx, index) => {
                const rxLabel = `Rx #${index + 1}`;
                const formattedTime = formatRxTime(rx.capture_time);
                const items = rx.items ?? [];

                return (
                  <div
                    key={String(rx.prescription_id ?? `rx-item-${index}`)}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-md bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                          {rxLabel}
                        </span>
                        {formattedTime && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Clock className="h-3 w-3" />
                            <span>{formattedTime}</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setZoomRx({
                            url: rx.image_url,
                            title: `${title} — ${rxLabel}`,
                            subtitle: [subtitle, formattedTime].filter(Boolean).join(' · '),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                        <span>Zoom Image</span>
                      </button>
                    </div>

                    <div className="grid gap-4 p-4 md:grid-cols-[280px,1fr]">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomRx({
                            url: rx.image_url,
                            title: `${title} — ${rxLabel}`,
                            subtitle: [subtitle, formattedTime].filter(Boolean).join(' · '),
                          })
                        }
                        className="group relative flex h-56 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 hover:border-blue-400"
                        title="Click to zoom prescription image"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={rx.image_url}
                          alt={`${rxLabel} preview`}
                          className="h-full w-full object-contain transition-transform group-hover:scale-[1.02]"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                          <ZoomIn className="h-3 w-3 text-blue-300" />
                          <span>Zoom</span>
                        </span>
                      </button>

                      <div className="flex flex-col justify-start">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Tagged Medicines ({items.length})
                        </p>
                        {items.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {items.map((med, medIdx) => (
                              <span
                                key={`rx-${index}-med-${med.product_id ?? medIdx}`}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
                              >
                                <span>{med.medicine_name}</span>
                                {med.quantity !== undefined && med.quantity > 1 && (
                                  <span className="text-emerald-600">×{med.quantity}</span>
                                )}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-slate-400">
                            No tagged medicines recorded for this photo.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ImageZoomModal
        isOpen={zoomRx !== null}
        imageUrl={zoomRx?.url}
        title={zoomRx?.title ?? 'Prescription Photo'}
        subtitle={zoomRx?.subtitle}
        onClose={() => setZoomRx(null)}
      />
    </>
  );
}
