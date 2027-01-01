import type { Dayjs } from 'dayjs';

import dayjs from 'dayjs';
import { useMemo, useState, useEffect, useCallback } from 'react';

import { presets } from 'src/shared/utils/filters';

// ----------------------------------------------------------------------

export type DateRangePreset = keyof ReturnType<typeof presets>;

export const DATE_RANGE_PRESETS: DateRangePreset[] = [
  'today',
  'yesterday',
  'last7Days',
  'last30Days',
  'thisMonth',
  'lastMonth',
];

const ISO_DAY = 'YYYY-MM-DD';

export type DateRangeValue = { start: string; end: string };

function detectPreset(start: Dayjs | null, end: Dayjs | null): DateRangePreset | 'custom' {
  const ranges = presets();
  const from = start?.format(ISO_DAY);
  const to = end?.format(ISO_DAY);
  return (
    DATE_RANGE_PRESETS.find((key) => ranges[key].from === from && ranges[key].to === to) ?? 'custom'
  );
}

export type UseDateRangePickerProps = {
  startDate: string;
  endDate: string;
  onApply: (value: DateRangeValue) => void;
};

export function useDateRangePicker({ startDate, endDate, onApply }: UseDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [pendingStart, setPendingStart] = useState<Dayjs | null>(
    startDate ? dayjs(startDate) : null
  );
  const [pendingEnd, setPendingEnd] = useState<Dayjs | null>(endDate ? dayjs(endDate) : null);
  const [hoveredDay, setHoveredDay] = useState<Dayjs | null>(null);

  const setPending = useCallback((start: Dayjs | null, end: Dayjs | null) => {
    setPendingStart(start);
    setPendingEnd(end);
    setHoveredDay(null);
  }, []);

  useEffect(() => {
    if (open) {
      setPending(startDate ? dayjs(startDate) : null, endDate ? dayjs(endDate) : null);
    }
  }, [open, startDate, endDate, setPending]);

  const error = useMemo(
    () => !!pendingStart && !!pendingEnd && pendingStart.isAfter(pendingEnd, 'day'),
    [pendingStart, pendingEnd]
  );

  const onApplyPreset = (preset: DateRangePreset) => {
    const { from, to } = presets()[preset];
    setPending(dayjs(from), dayjs(to));
  };

  const onDayClick = (day: Dayjs | null) => {
    if (!day) return;
    if (!pendingStart || pendingEnd) {
      setPending(day, null);
    } else if (day.isBefore(pendingStart, 'day')) {
      setPending(day, pendingStart);
    } else {
      setPendingEnd(day);
    }
  };

  const onApplyClick = () => {
    if (error || !pendingStart || !pendingEnd) return;
    onApply({ start: pendingStart.format(ISO_DAY), end: pendingEnd.format(ISO_DAY) });
    setOpen(false);
  };

  return {
    open,
    pendingStart,
    pendingEnd,
    hoveredDay,
    error,
    activePreset: detectPreset(pendingStart, pendingEnd),
    onOpen: () => setOpen(true),
    onClose: () => setOpen(false),
    onChangeStart: setPendingStart,
    onChangeEnd: setPendingEnd,
    onDayClick,
    onDayHover: setHoveredDay,
    onApplyPreset,
    onApply: onApplyClick,
    onReset: () => setPending(null, null),
  };
}
