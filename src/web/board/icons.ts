// The signs of the bar, on a square of 22.
const DRAWN = {
  page: '<rect x="5" y="3" width="12" height="16" rx="2.5"/><path d="M11 8v6M8 11h6"/>',
  name: '<path d="M4 17.5h14M6 14l1-3.4L14.6 3a1.4 1.4 0 012 0l.6.6a1.4 1.4 0 010 2L9.6 13.2z"/>',
  next: '<path d="M4 8h10l-3-3M18 14H8l3 3"/>',
  top: '<path d="M3 12l8 4 8-4M3 15.5l8 4 8-4" opacity=".45"/><path d="M11 3l8 4-8 4-8-4z"/>',
  turn: '<path d="M7 18V8.5a4 4 0 018 0V15M11.5 11.8l3.5 3.5 3.5-3.5"/>',
  gone: '<path d="M4 6.5h14M9 6V4h4v2M6 6.5l.8 11h8.4l.8-11M9.4 10v4.5M12.6 10v4.5"/>',
  undo: '<path d="M8 4L4 8l4 4M4 8h9a5 5 0 010 10h-3"/>',
  redo: '<path d="M14 4l4 4-4 4M18 8H9a5 5 0 000 10h3"/>',
  all: '<path d="M4 8V5a1 1 0 011-1h3M14 4h3a1 1 0 011 1v3M18 14v3a1 1 0 01-1 1h-3M8 18H5a1 1 0 01-1-1v-3"/>',
} as const;
export type Icon = keyof typeof DRAWN;
export const iconOf = (name: Icon): string =>
  `<svg viewBox="0 0 22 22" aria-hidden="true">${DRAWN[name]}</svg>`;
