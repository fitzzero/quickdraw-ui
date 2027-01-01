// The signs of the bar and of its panel, on a square of 22.
import type { Kind } from "#bones/tree";

/** Everything that a box can be has one. */
type Signs = Readonly<Record<Kind | "box", string>>;
const DRAWN = {
  box: '<rect x="3" y="4" width="16" height="14" rx="3"/>',
  screen: '<rect x="5" y="3" width="12" height="16" rx="2.5"/><path d="M10 16h2"/>',
  title: '<path d="M5 6h12M11 6v11"/>',
  text: '<path d="M4 7h14M4 11h14M4 15h9"/>',
  picture: '<rect x="3" y="4" width="16" height="14" rx="2"/><path d="M3 4l16 14M19 4L3 18"/>',
  button: '<rect x="2.5" y="6.5" width="17" height="9" rx="3"/><path d="M7 11h8"/>',
  link: '<path d="M6 14.5h10M8 8l3 3-3 3"/>',
  field: '<rect x="2.5" y="6" width="17" height="10" rx="2"/><path d="M6 9v4"/>',
  choice:
    '<rect x="2.5" y="6" width="17" height="10" rx="2"/><path d="M11.500 10l2.300 2.300 2.300-2.300"/>',
  toggle: '<rect x="2.5" y="6" width="17" height="10" rx="5"/><circle cx="14" cy="11" r="2"/>',
  tick: '<rect x="3.5" y="3.5" width="15" height="15" rx="3"/><path d="M7.5 11.2l2.4 2.5 4.6-5"/>',
  slider: '<path d="M2.5 11h6.700M14.800 11h4.700"/><circle cx="12" cy="11" r="2.800"/>',
  model: '<path d="M11 3l7 4v8l-7 4-7-4V7zM4 7l7 4 7-4M11 11v8"/>',
  service: '<path d="M3 4h16v6H3zM3 12h16v6H3zM7 7h1M7 15h1"/>',
  database: '<path d="M4 6v10c0 4 14 4 14 0V6c0-4-14-4-14 0s14 4 14 0M4 11c0 4 14 4 14 0"/>',
  files: '<path d="M3 18V5h6l2 3h8v10z"/>',
  queue: '<path d="M4 6v10M8 6v10M12 6v10M15.5 8l3 3-3 3"/>',
  job: '<circle cx="11" cy="11" r="7.5"/><path d="M11 6.5V11l3 2"/>',
  external: '<path d="M10 5H4v13h13v-6M13 4h5v5M18 4l-8 8"/>',
  on: '<circle cx="11" cy="11" r="7.5"/><path d="M7.5 11.2l2.4 2.5 4.6-5"/>',
  disabled: '<circle cx="11" cy="11" r="7.5"/><path d="M5.8 16.2L16.2 5.8"/>',
  page: '<rect x="5" y="3" width="12" height="16" rx="2.5"/><path d="M11 8v6M8 11h6"/>',
  pages:
    '<rect x="2.5" y="4" width="6.5" height="6" rx="1.5"/><path d="M13 5.5h6.5M13 8.5h4M13 14h6.5M13 17h4"/><rect x="2.5" y="12.5" width="6.5" height="6" rx="1.5"/>',
  name: '<path d="M4 17.5h14M6 14l1-3.4L14.6 3a1.4 1.4 0 012 0l.6.6a1.4 1.4 0 010 2L9.6 13.2z"/>',
  say: '<path d="M4 4.5h14v10h-8l-4 3.5v-3.5H4z"/>',
  next: '<path d="M4 8h10l-3-3M18 14H8l3 3"/>',
  top: '<path d="M3 12l8 4 8-4M3 15.5l8 4 8-4" opacity=".45"/><path d="M11 3l8 4-8 4-8-4z"/>',
  /** A box that comes out of its page. */
  lift: '<path d="M11 4H5.500A2.500 2.500 0 003 6.500v10A2.500 2.500 0 005.500 19h10a2.500 2.500 0 002.500-2.500V11"/><rect x="13" y="2.500" width="6.500" height="6.500" rx="1.700"/>',
  states:
    '<rect x="3" y="3.5" width="16" height="11" rx="2.5"/><path d="M6.5 18.5h.01M11 18.5h.01M15.5 18.5h.01" stroke-width="2.6"/>',
  many: '<rect x="3" y="3" width="16" height="6" rx="2"/><path d="M4 13h14" opacity=".6"/><path d="M4 17.5h14" opacity=".3"/>',
  go: '<path d="M4 11h13.5M12 5.5l5.5 5.5-5.5 5.5"/>',
  again: '<rect x="3" y="3" width="11" height="11" rx="2.5"/><path d="M15.5 11.5v8M11.5 15.5h8"/>',
  copy: '<path d="M8 8h11v11H8zM14 3H3v11"/>',
  paste: '<path d="M7.5 5H4.5v14h13V5h-3"/><path d="M7.5 3h7v4h-7z"/>',
  agent:
    '<rect x="3.5" y="7.5" width="15" height="10.5" rx="3.5"/><path d="M11 7.5V4M8 12v1.5M14 12v1.5"/>',
  turn: '<path d="M7 18V8.5a4 4 0 018 0V15M11.5 11.8l3.5 3.5 3.5-3.5"/>',
  gone: '<path d="M4 6.5h14M9 6V4h4v2M6 6.5l.8 11h8.4l.8-11M9.4 10v4.5M12.6 10v4.5"/>',
  undo: '<path d="M8 4L4 8l4 4M4 8h9a5 5 0 010 10h-3"/>',
  redo: '<path d="M14 4l4 4-4 4M18 8H9a5 5 0 000 10h3"/>',
  all: '<path d="M4 8V5a1 1 0 011-1h3M14 4h3a1 1 0 011 1v3M18 14v3a1 1 0 01-1 1h-3M8 18H5a1 1 0 01-1-1v-3"/>',
  hand: '<path d="M7 11V5.5a1.4 1.4 0 012.8 0V10M9.8 9.5V4a1.4 1.4 0 012.8 0v5.5M12.6 10V5.2a1.4 1.4 0 012.8 0V13c0 3.4-2 6-5.2 6-2.6 0-4-1.2-5.2-3.4L3.4 12.7c-.7-1.3 1-2.4 2-1.3L7 13"/>',
  pick: '<path d="M5 3.5l12 6.2-5.2 1.6L9.5 17z"/>',
  arrow: '<path d="M3 11h15M13 6l5 5-5 5"/>',
  try: '<path d="M7 4.500l10.500 6.500L7 17.500z"/>',
  /** Three steps up. */
  steps: '<path d="M3 18h5v-5h5V8h6"/><path d="M15.500 3.500H19V7" opacity=".6"/>',
  lock: '<rect x="5" y="10" width="12" height="8" rx="2"/><path d="M8 10V7a3 3 0 016 0v3"/>',
  nearer: '<path d="M5 11h12M11 5v12"/>',
  further: '<path d="M5 11h12"/>',
  /** That one is a number. */
  zoom: "",
  keys: '<rect x="2.5" y="6" width="17" height="10.5" rx="2"/><path d="M6 9.5h.01M9.3 9.5h.01M12.700 9.5h.01M16 9.5h.01M7.500 13h7"/>',
  /** All that there is to set about something. */
  edit: '<path d="M4 6.5h6M15 6.5h3M4 15.5h3M12 15.5h6"/><circle cx="12.5" cy="6.5" r="2.3"/><circle cx="9.500" cy="15.5" r="2.3"/>',
  cut: '<circle cx="6" cy="16" r="2.500"/><circle cx="16" cy="16" r="2.500"/><path d="M7.500 14L15 3.500M14.500 14L7 3.500"/>',
  close: '<path d="M6 6l10 10M16 6L6 16"/>',
  several:
    '<rect x="6" y="6" width="5" height="5" rx="1.2"/><rect x="12.5" y="10.5" width="4" height="5.5" rx="1.2"/><path d="M3 6V4.500A1.500 1.500 0 014.500 3H6M16 3h1.500A1.500 1.500 0 0119 4.500V6M19 16v1.500a1.500 1.500 0 01-1.500 1.500H16M6 19H4.500A1.500 1.500 0 013 17.500V16M9.500 3h3M9.500 19h3M3 9.500v3M19 9.500v3"/>',
  row: '<rect x="2.500" y="6" width="4.500" height="10" rx="1.300"/><rect x="8.800" y="6" width="4.500" height="6.500" rx="1.300"/><rect x="15" y="6" width="4.500" height="10" rx="1.300"/><path d="M2.500 3h17"/>',
  done: '<path d="M4.500 11.500l4.300 4.500 8.700-9.500"/>',
  down: '<path d="M7 9.500l4 4 4-4"/>',
  more: '<path d="M5 11h.01M11 11h.01M17 11h.01" stroke-width="3"/>',
} as const satisfies Signs & Readonly<Record<string, string>>;
export type Icon = keyof typeof DRAWN;
export const iconOf = (name: Icon): string =>
  `<svg viewBox="0 0 22 22" aria-hidden="true">${DRAWN[name]}</svg>`;
