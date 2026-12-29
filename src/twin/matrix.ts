import type { Pose } from "#engine/flesh";

/** The nine numbers of a pose for a browser, which has one row and one column more, and counts from the middle as well. */
export const matrixOf = ([a, b, c, d, e, f, g, h, i]: Pose): string =>
  `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].join()})`;
