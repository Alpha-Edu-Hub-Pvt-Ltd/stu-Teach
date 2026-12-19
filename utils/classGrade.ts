/**
 * Normalizes institutional class grade strings so legacy bare values ("10", "9")
 * and canonical prefixed values ("Class 10", "Class 9") compare and deduplicate cleanly.
 */
export function normalizeClassGrade(value?: string | null): string {
  return String(value ?? '')
    .trim()
    .replace(/^class\s+/i, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Formats a bare numeric grade ("10") to its canonical form ("Class 10").
 */
export function canonicalizeClassGrade(value?: string | null): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) return `Class ${trimmed}`;
  return trimmed;
}

/**
 * Formats a class+section target ("10-A" or "Class 10-A") to canonical form ("Class 10-A").
 */
export function canonicalizeClassTarget(
  classGrade?: string | null,
  section?: string | null,
  fallbackLabel?: string | null
): string {
  const grade = canonicalizeClassGrade(classGrade);
  const sec = String(section ?? '').trim().toUpperCase();
  if (grade && sec) return `${grade}-${sec}`;
  if (grade) return grade;
  const raw = String(fallbackLabel ?? '').trim();
  if (/^\d+/.test(raw)) return `Class ${raw}`;
  return raw;
}

/**
 * Builds a canonical deduplication/comparison key such as "10-a" or "9-a"
 * regardless of whether inputs have a "Class " prefix.
 */
export function normalizeClassSectionKey(
  classGrade?: string | null,
  section?: string | null,
  classLabel?: string | null
): string {
  const cleanGrade = normalizeClassGrade(classGrade);
  const cleanSection = String(section ?? '').trim().toLowerCase();
  if (cleanGrade && cleanSection) {
    return `${cleanGrade}-${cleanSection}`;
  }
  const raw = String(classLabel || classGrade || '')
    .trim()
    .replace(/^class\s+/i, '');
  const parts = raw.split('-');
  if (parts.length >= 2) {
    return `${normalizeClassGrade(parts[0])}-${parts.slice(1).join('-').trim().toLowerCase()}`;
  }
  return normalizeClassGrade(raw);
}
