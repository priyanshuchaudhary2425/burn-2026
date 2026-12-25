import '@testing-library/jest-dom/vitest';

// jsdom does not implement 2D canvas; return null cleanly to test fallback paths without stderr noise.
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  value: () => null,
  configurable: true,
});
