'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImageOff, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageZoomModalProps {
  isOpen: boolean;
  imageUrl?: string | null;
  title: string;
  subtitle?: string | null;
  onClose: () => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

// Shared light-theme zoomable photo viewer for Nameplates, Visiting Cards, and Prescriptions
export function ImageZoomModal({
  isOpen,
  imageUrl,
  title,
  subtitle,
  onClose,
}: ImageZoomModalProps) {
  const [zoom, setZoom] = useState(1);
  const [imageError, setImageError] = useState(false);
  const [baseSize, setBaseSize] = useState<{ width: number; height: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setZoom(1);
    setImageError(false);
    setBaseSize(null);
  }, [isOpen, imageUrl]);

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

  if (!isOpen || !imageUrl) return null;

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    const viewport = viewportRef.current;
    if (!viewport || !img.naturalWidth || !img.naturalHeight) return;
    const availWidth = Math.max(220, viewport.clientWidth - 32);
    const availHeight = Math.max(220, viewport.clientHeight - 32);
    const fitScale = Math.min(availWidth / img.naturalWidth, availHeight / img.naturalHeight);
    setBaseSize({
      width: Math.max(120, Math.round(img.naturalWidth * fitScale)),
      height: Math.max(120, Math.round(img.naturalHeight * fitScale)),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[1px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex h-[86vh] max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))
                }
                disabled={zoom <= MIN_ZOOM || imageError}
                className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                title="Zoom Out"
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
                  setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))
                }
                disabled={zoom >= MAX_ZOOM || imageError}
                className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                title="Zoom In"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                disabled={zoom === 1 || imageError}
                className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                title="Reset Zoom"
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Close photo viewer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div ref={viewportRef} className="flex min-h-0 flex-1 overflow-auto bg-slate-100 p-4">
          {!imageError ? (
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
                src={imageUrl}
                alt={title}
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
              <p className="mt-2 text-sm font-medium text-slate-700">Photo unavailable</p>
              <p className="mt-1 text-xs text-slate-500">The image URL could not be loaded.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
