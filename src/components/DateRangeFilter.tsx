'use client';

import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';

export type DateRangePreset =
  | 'TODAY'
  | 'LAST_7_DAYS'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'ALL_TIME'
  | 'CUSTOM';

export interface DateRangeValue {
  fromDate: string;
  toDate: string;
}

interface DateRangeFilterProps {
  value?: DateRangeValue;
  defaultPreset?: DateRangePreset;
  allowAllTime?: boolean;
  onChange: (range: DateRangeValue) => void;
  className?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYmd(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function computePresetRange(preset: DateRangePreset): DateRangeValue {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (preset) {
    case 'TODAY': {
      const ymd = formatYmd(today);
      return { fromDate: ymd, toDate: ymd };
    }
    case 'LAST_7_DAYS': {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      return { fromDate: formatYmd(start), toDate: formatYmd(today) };
    }
    case 'THIS_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { fromDate: formatYmd(start), toDate: formatYmd(today) };
    }
    case 'LAST_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { fromDate: formatYmd(start), toDate: formatYmd(end) };
    }
    case 'ALL_TIME':
    default:
      return { fromDate: '', toDate: '' };
  }
}

// Compact reusable date preset & custom YYYY-MM-DD range selector
export function DateRangeFilter({
  value,
  defaultPreset,
  allowAllTime = true,
  onChange,
  className = '',
}: DateRangeFilterProps) {
  const initialPreset: DateRangePreset =
    defaultPreset ?? (allowAllTime ? 'ALL_TIME' : 'TODAY');

  const [activePreset, setActivePreset] = useState<DateRangePreset>(initialPreset);
  const [customFrom, setCustomFrom] = useState<string>(value?.fromDate ?? '');
  const [customTo, setCustomTo] = useState<string>(value?.toDate ?? '');

  useEffect(() => {
    if (!value) return;
    setCustomFrom(value.fromDate);
    setCustomTo(value.toDate);
  }, [value?.fromDate, value?.toDate]);

  const presets: Array<{ id: DateRangePreset; label: string }> = [
    ...(allowAllTime ? [{ id: 'ALL_TIME' as const, label: 'All Time' }] : []),
    { id: 'TODAY', label: 'Today' },
    { id: 'LAST_7_DAYS', label: 'Last 7 Days' },
    { id: 'THIS_MONTH', label: 'This Month' },
    { id: 'LAST_MONTH', label: 'Last Month' },
    { id: 'CUSTOM', label: 'Custom' },
  ];

  const handleSelectPreset = (preset: DateRangePreset) => {
    setActivePreset(preset);
    if (preset === 'CUSTOM') {
      const fallback = computePresetRange(allowAllTime ? 'THIS_MONTH' : 'TODAY');
      const nextFrom = customFrom || fallback.fromDate;
      const nextTo = customTo || fallback.toDate;
      setCustomFrom(nextFrom);
      setCustomTo(nextTo);
      onChange({ fromDate: nextFrom, toDate: nextTo });
      return;
    }

    const next = computePresetRange(preset);
    setCustomFrom(next.fromDate);
    setCustomTo(next.toDate);
    onChange(next);
  };

  const handleCustomChange = (nextFrom: string, nextTo: string) => {
    const adjustedTo = nextFrom && nextTo && nextTo < nextFrom ? nextFrom : nextTo;
    setActivePreset('CUSTOM');
    setCustomFrom(nextFrom);
    setCustomTo(adjustedTo);
    onChange({ fromDate: nextFrom, toDate: adjustedTo });
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
      <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => handleSelectPreset(preset.id)}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activePreset === preset.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {activePreset === 'CUSTOM' && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>From</span>
            <input
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => handleCustomChange(e.target.value, customTo)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>To</span>
            <input
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => handleCustomChange(customFrom, e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </label>
        </div>
      )}
    </div>
  );
}
