// The few signs in the panel of the threads.
const sign = (path: string): string =>
  `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${path}"/></svg>`;
export const BACK = sign("M13 5l-6 6 6 6");
export const DONE = sign("M4.5 11.5l4.5 4.5 8.5-9.5");
export const AGAIN = sign("M5 11a6 6 0 106-6H7m2.5-3L6.5 5l3 3");
export const CROSS = sign("M6 6l10 10M16 6L6 16");
export const UP = sign("M11 17.5v-13M5.5 10L11 4.5 16.5 10");
