import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMediaQuery } from '@/shared/hooks';
import { storage, ThemeContext, type ResolvedTheme, type ThemePreference } from '@/shared/lib';

const STORAGE_KEY = 'iv:theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => (storage.getRaw(STORAGE_KEY) as ThemePreference | null) ?? 'system',
  );
  const prefersLight = useMediaQuery('(prefers-color-scheme: light)');
  const theme: ResolvedTheme = preference === 'system' ? (prefersLight ? 'light' : 'dark') : preference;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#06080c' : '#f6f7f9');
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  const setPreference = useCallback((p: ThemePreference) => {
    setPreferenceState(p);
    storage.setRaw(STORAGE_KEY, p);
  }, []);

  const toggle = useCallback(() => setPreference(theme === 'dark' ? 'light' : 'dark'), [theme, setPreference]);

  const value = useMemo(() => ({ preference, theme, setPreference, toggle }), [preference, theme, setPreference, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
