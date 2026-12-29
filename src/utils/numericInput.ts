export interface NumericBounds {
  min: number;
  max: number;
  fallback: number;
  allowDecimal?: boolean;
}

/**
 * Keeps a controlled numeric input editable while the user types, clears,
 * pastes, or backspaces. Rejects non-numeric characters without clamping
 * intermediate drafts like "" or "1".
 */
export function sanitizeNumericDraft(raw: string, allowDecimal = false): string {
  const cleaned = raw.replace(allowDecimal ? /[^0-9.]/g : /[^0-9]/g, '');
  if (!allowDecimal) return cleaned;

  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
}

/**
 * Parses and clamps a numeric draft string on blur or submit.
 */
export function parseClampedNumber(raw: string, bounds: NumericBounds): number {
  const { min, max, fallback, allowDecimal = false } = bounds;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') return fallback;

  const parsed = allowDecimal ? Number.parseFloat(trimmed) : Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) return fallback;

  const clamped = Math.max(min, Math.min(max, parsed));
  return allowDecimal ? clamped : Math.round(clamped);
}
