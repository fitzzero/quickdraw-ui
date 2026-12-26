// The signs of the bar and of its panel, on a square of 22.
import type { Kind } from "#bones/tree";

/** What a box can be. */
const KINDS: Readonly<Record<Kind | "box", string>> = {
  box: '<rect x="3" y="4" width="16" height="14" rx="3"/>',
  screen: '<rect x="6" y="2.5" width="10" height="17" rx="2.5"/><path d="M10 16.5h2"/>',
  title: '<path d="M5 6h12M11 6v11"/>',
  text: '<path d="M4 7h14M4 11h14M4 15h9"/>',
  picture: '<rect x="3" y="4" width="16" height="14" rx="2"/><path d="M3 4l16 14M19 4L3 18"/>',
  button: '<rect x="2.5" y="6.5" width="17" height="9" rx="3"/><path d="M7 11h8"/>',
  link: '<path d="M6 14.5h10M8 8l3 3-3 3"/>',
  field: '<rect x="2.5" y="6" width="17" height="10" rx="2"/><path d="M6 9v4"/>',
  toggle: '<rect x="2.5" y="6" width="17" height="10" rx="5"/><circle cx="14.5" cy="11" r="2"/>',
  model: '<path d="M11 2.5l7.5 4.3v8.4L11 19.5l-7.5-4.3V6.8zM3.5 6.8L11 11l7.5-4.2M11 11v8.5"/>',
  service:
    '<rect x="3" y="4" width="16" height="6" rx="2"/><rect x="3" y="12" width="16" height="6" rx="2"/><path d="M6.5 7h1M6.5 15h1"/>',
  database:
    '<path d="M4 5.5v11c0 3.5 14 3.5 14 0v-11M4 11c0 3.5 14 3.5 14 0"/><ellipse cx="11" cy="5.5" rx="7" ry="2.6"/>',
  files: '<path d="M3 17V6a1 1 0 011-1h4.5l2 2.5H18a1 1 0 011 1V17a1 1 0 01-1 1H4a1 1 0 01-1-1z"/>',
  queue: '<path d="M4 6v10M8 6v10M12 6v10M15.5 8l3 3-3 3"/>',
  job: '<circle cx="11" cy="11" r="7.5"/><path d="M11 6.5V11l3 2"/>',
  external: '<path d="M10 5H5a1 1 0 00-1 1v11a1 1 0 001 1h11a1 1 0 001-1v-5M13 4h5v5M18 4l-8 8"/>',
};
const DRAWN = {
  ...KINDS,
  page: '<rect x="5" y="3" width="12" height="16" rx="2.5"/><path d="M11 8v6M8 11h6"/>',
  name: '<path d="M4 17.5h14M6 14l1-3.4L14.6 3a1.4 1.4 0 012 0l.6.6a1.4 1.4 0 010 2L9.6 13.2z"/>',
  next: '<path d="M4 8h10l-3-3M18 14H8l3 3"/>',
  top: '<path d="M3 12l8 4 8-4M3 15.5l8 4 8-4" opacity=".45"/><path d="M11 3l8 4-8 4-8-4z"/>',
  copy: '<rect x="8" y="8" width="10.5" height="10.5" rx="2"/><path d="M14 4.5a1 1 0 00-1-1H5.5a2 2 0 00-2 2V13a1 1 0 001 1"/>',
  gone: '<path d="M4 6.5h14M9 6V4h4v2M6 6.5l.8 11h8.4l.8-11M9.4 10v4.5M12.6 10v4.5"/>',
  undo: '<path d="M8 4L4 8l4 4M4 8h9a5 5 0 010 10h-3"/>',
  redo: '<path d="M14 4l4 4-4 4M18 8H9a5 5 0 000 10h3"/>',
  all: '<path d="M4 8V5a1 1 0 011-1h3M14 4h3a1 1 0 011 1v3M18 14v3a1 1 0 01-1 1h-3M8 18H5a1 1 0 01-1-1v-3"/>',
  more: '<path d="M4.5 11h.01M11 11h.01M17.5 11h.01" stroke-width="3"/>',
} as const;
export type Icon = keyof typeof DRAWN;
export const iconOf = (name: Icon): string =>
  `<svg viewBox="0 0 22 22" aria-hidden="true">${DRAWN[name]}</svg>`;
