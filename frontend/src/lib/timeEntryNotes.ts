import type { TimeEntry } from "../types/api";

export const MANUAL_ADJUSTMENT_PREFIX = "Manual adjustment";

export function isManualAdjustmentEntry(
  entry: Pick<TimeEntry, "source" | "note">,
): boolean {
  return (
    entry.source === "MANUAL" &&
    (entry.note ?? "").startsWith(MANUAL_ADJUSTMENT_PREFIX)
  );
}

export function buildManualAdjustmentNote(note: string): string {
  const trimmed = note.trim();
  return trimmed
    ? `${MANUAL_ADJUSTMENT_PREFIX}: ${trimmed}`
    : MANUAL_ADJUSTMENT_PREFIX;
}

/** Removes the stored marker from a manual adjustment note for display. */
export function displayTimeEntryNote(entry: Pick<TimeEntry, "source" | "note">): string | null {
  if (!entry.note) return null;
  if (!isManualAdjustmentEntry(entry)) return entry.note;
  const rest = entry.note.slice(MANUAL_ADJUSTMENT_PREFIX.length).replace(/^:\s*/, "");
  return rest || null;
}
