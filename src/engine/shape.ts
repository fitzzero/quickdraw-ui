/** Numbers one shape takes in the list: x, y, width, height, radius, color. */
export const STRIDE = 6;

/** A rectangle with round corners. Sizes are CSS pixels on the web and points on iOS. */
export interface Shape {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  /** 0xRRGGBBAA */
  readonly color: number;
}

/** Shapes as the graphics card reads them. Both views look at the same memory. */
export interface ShapeList {
  readonly floats: Float32Array;
  readonly ints: Uint32Array;
  readonly count: number;
}

/**
 * Writes the shapes into one block of memory. A color goes in as a whole number:
 * written as a float, some grays come out as another color.
 */
export function packShapes(shapes: readonly Shape[]): ShapeList {
  const floats = new Float32Array(shapes.length * STRIDE);
  const ints = new Uint32Array(floats.buffer);
  let at = 0;
  for (const shape of shapes) {
    floats[at] = shape.x;
    floats[at + 1] = shape.y;
    floats[at + 2] = shape.width;
    floats[at + 3] = shape.height;
    floats[at + 4] = shape.radius;
    ints[at + 5] = redFirst(shape.color);
    at += STRIDE;
  }
  return { floats, ints, count: shapes.length };
}

/** From 0xRRGGBBAA to the order the graphics card reads: red in the lowest byte. */
function redFirst(color: number): number {
  const red = color >>> 24;
  const green = (color >>> 16) & 0xff;
  const blue = (color >>> 8) & 0xff;
  const alpha = color & 0xff;
  return ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;
}
