/**
 * Formats a Date as YYYY-MM-DD in the device's local timezone (avoids UTC midnight rollover).
 */
export function formatLocalDateYmd(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns inclusive calendar day count between two YYYY-MM-DD strings, or null if invalid/reversed.
 */
export function countInclusiveDaysYmd(startYmd: string, endYmd: string): number | null {
  if (!startYmd.trim() || !endYmd.trim()) return null;
  const sDate = new Date(`${startYmd.trim()}T00:00:00`);
  const eDate = new Date(`${endYmd.trim()}T00:00:00`);
  if (isNaN(sDate.getTime()) || isNaN(eDate.getTime()) || eDate < sDate) {
    return null;
  }
  return Math.round((eDate.getTime() - sDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}
