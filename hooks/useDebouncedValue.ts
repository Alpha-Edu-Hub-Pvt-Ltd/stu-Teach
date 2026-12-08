import { useEffect, useState } from 'react';

/**
 * Returns a debounced copy of `value` that updates after `delayMs` of inactivity.
 * Keeps TextInput controlled at 60fps while deferring expensive list filtering.
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs, value]);

  return debounced;
}
