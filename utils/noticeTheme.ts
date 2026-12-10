export interface NoticeCategoryTheme {
  bg: string;
  border: string;
  text: string;
}

/**
 * Returns subtle pill colors for a notice category badge (not the outer card).
 */
export function getNoticeCategoryTheme(category?: string | null): NoticeCategoryTheme {
  const normalized = String(category || '').trim().toLowerCase();
  if (normalized.includes('fee')) {
    return { bg: '#FEF2F2', border: '#FECACA', text: '#DC2626' };
  }
  if (normalized.includes('academic')) {
    return { bg: '#ECFDF5', border: '#A7F3D0', text: '#059669' };
  }
  if (normalized.includes('event')) {
    return { bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8' };
  }
  if (normalized.includes('activit')) {
    return { bg: '#F5F3FF', border: '#DDD6FE', text: '#7C3AED' };
  }
  return { bg: '#F1F5F9', border: '#E2E8F0', text: '#475569' };
}
