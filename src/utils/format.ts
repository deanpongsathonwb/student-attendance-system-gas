import { UI } from '@/constants';

export function formatPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded}${UI.common.units.percent}`;
}

export function formatFileSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  const formatted = mb >= 0.1 ? mb.toFixed(2) : mb.toFixed(3);
  return `${formatted} ${UI.common.units.megabytes}`;
}

export function formatCountWithUnit(count: number, unit: string): string {
  return `${count} ${unit}`;
}

export function formatTimeDisplay(time: string): string {
  if (!time) {
    return UI.common.labels.noNote;
  }
  return `${time} ${UI.common.units.timeSuffix}`;
}

export function formatCurrentDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCurrentDateTime(): string {
  const now = new Date();
  const datePart = formatCurrentDateIso();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${datePart} ${hh}:${mm}`;
}
