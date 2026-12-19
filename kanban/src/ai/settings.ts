import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createDemoProvider } from './demo';
import type { AIMode, AIProvider } from './provider';

export const AI_SETTINGS_STORAGE_KEY = 'kanban-ai-settings';

export interface AISettingsState {
  mode: AIMode;
  /** The visitor's own key. Stored in sessionStorage only, so it is gone when the tab closes. */
  apiKey: string;
  setMode: (mode: AIMode) => void;
  setApiKey: (apiKey: string) => void;
  clearApiKey: () => void;
}

export const useAISettings = create<AISettingsState>()(
  persist(
    (set) => ({
      mode: 'demo',
      apiKey: '',
      setMode: (mode) => set({ mode }),
      setApiKey: (apiKey) => set({ apiKey: apiKey.trim() }),
      clearApiKey: () => set({ apiKey: '' }),
    }),
    {
      name: AI_SETTINGS_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ mode: state.mode, apiKey: state.apiKey }),
    },
  ),
);

/**
 * Live mode needs a key; without one the app falls back to demo answers and says so.
 * `effectiveMode` is what the UI should display.
 */
export function resolveMode(mode: AIMode, apiKey: string): AIMode {
  return mode === 'live' && apiKey.length > 0 ? 'live' : 'demo';
}

/**
 * Live calls are delegated to a module that is loaded on first use, which keeps
 * the Anthropic SDK out of the bundle that demo visitors download.
 */
function lazyLiveProvider(apiKey: string): AIProvider {
  let loaded: Promise<AIProvider> | undefined;
  const load = () => {
    loaded ??= import('./live').then(
      (module) => module.createLiveProviderFromKey(apiKey),
      (error: unknown) => {
        loaded = undefined;
        throw error;
      },
    );
    return loaded;
  };
  return {
    mode: 'live',
    runCommand: async (request) => (await load()).runCommand(request),
    breakDown: async (request) => (await load()).breakDown(request),
    streamSummary: async (request) => (await load()).streamSummary(request),
  };
}

export function createProvider(mode: AIMode, apiKey: string): AIProvider {
  if (resolveMode(mode, apiKey) === 'demo') return createDemoProvider();
  return lazyLiveProvider(apiKey);
}

/** The provider for the current settings. Rebuilt only when the mode or key changes. */
export function useAIProvider(): AIProvider {
  const mode = useAISettings((state) => state.mode);
  const apiKey = useAISettings((state) => state.apiKey);
  return useMemo(() => createProvider(mode, apiKey), [mode, apiKey]);
}
