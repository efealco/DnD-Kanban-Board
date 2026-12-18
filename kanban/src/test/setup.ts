import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Unmount rendered trees and clear persisted state between tests.
afterEach(() => {
  cleanup();
  localStorage.clear();
});
