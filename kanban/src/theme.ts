import { createTheme, type Theme } from '@mui/material/styles';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedThemeMode = 'light' | 'dark';

const NEXT: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

interface ThemePreferenceState {
  preference: ThemePreference;
  cycle: () => void;
}

/** Remembers the user's choice across visits. "system" follows prefers-color-scheme. */
export const useThemePreference = create<ThemePreferenceState>()(
  persist(
    (set) => ({
      preference: 'system',
      cycle: () => set((state) => ({ preference: NEXT[state.preference] })),
    }),
    {
      name: 'kanban-theme',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

export function resolveThemeMode(preference: ThemePreference, prefersDark: boolean): ResolvedThemeMode {
  if (preference === 'system') return prefersDark ? 'dark' : 'light';
  return preference;
}

export function buildTheme(mode: ResolvedThemeMode): Theme {
  const dark = mode === 'dark';
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#8AB4FF' : '#2F54EB' },
      background: dark
        ? { default: '#0F1115', paper: '#171A21' }
        : { default: '#F3F5F9', paper: '#FFFFFF' },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily:
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      button: { textTransform: 'none', fontWeight: 600 },
    },
  });
}
