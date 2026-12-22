/** Inline SVG icons (plan 03: no icon font). `currentColor` so CSS tokens drive the colour. */
const svg = (body: string, vb = '0 0 24 24') =>
  `<svg viewBox="${vb}" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  prev: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  /** Finger + horizontal arrows for the "drag to rotate" hint. */
  swipe: svg(
    '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0v3.5c0 3.3-2.2 6-5.5 6h-.8c-1.7 0-3.1-.7-4.1-2L4.5 14.6a1.5 1.5 0 0 1 2.3-1.9L9 15"/><path d="M2 5h4M2 5l1.6-1.6M2 5l1.6 1.6M22 5h-4m4 0-1.6-1.6M22 5l-1.6 1.6"/>',
  ),
} as const;
