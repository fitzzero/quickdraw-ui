// Colors as people see them. In these three numbers, equal steps look equally large, whatever color one begins with. So here one
// goes evenly from one color to another, and here one can say how far apart two of them are.
import type { Color } from "#skin/skin";

/** OKLab: how light it is, from 0 to 1, how far it goes from green to red, and how far from blue to yellow. */
export type Lab = readonly [light: number, red: number, yellow: number];
/** How much light each part of a color has: red, green and blue, from 0 to 1. A screen counts otherwise. */
export type Light = readonly [red: number, green: number, blue: number];

const BYTES = [24, 16, 8] as const;
const evenly = (part: number): number =>
  part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
const forScreen = (much: number): number =>
  much <= 0.0031308 ? 12.92 * much : 1.055 * much ** (1 / 2.4) - 0.055;

export const lightOf = (color: Color): Light =>
  BYTES.map((by) => evenly(((color >>> by) & 255) / 255)) as unknown as Light;
/** How bright a color is for the eye, from 0 to 1, as WCAG counts it. */
export function brightness(color: Color): number {
  const [red, green, blue] = lightOf(color);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function labOf([red, green, blue]: Light): Lab {
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function lightIn([light, red, yellow]: Lab): Light {
  const l = (light + 0.3963377774 * red + 0.2158037573 * yellow) ** 3;
  const m = (light - 0.1055613458 * red - 0.0638541728 * yellow) ** 3;
  const s = (light - 0.0894841775 * red - 1.291485548 * yellow) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
/** The color for that on a screen. One that no screen can show is as strong as a screen can show it. */
export function colorOf([light, red, yellow]: Lab, seen = 255): Color {
  const canShow = (all: Light): boolean => all.every((much) => much > -0.0005 && much < 1.0005);
  let strong = 1;
  while (strong > 0 && !canShow(lightIn([light, red * strong, yellow * strong]))) {
    strong -= 0.02;
  }
  const bytes = lightIn([light, red * strong, yellow * strong]).map((much) =>
    Math.round(Math.min(1, Math.max(0, forScreen(much))) * 255),
  );
  return BYTES.reduce((all, by, k) => all | ((bytes[k] ?? 0) << by), seen) >>> 0;
}
/** Between two of them, by steps that look equally large. */
export const stepTo = (from: Lab, to: Lab, part: number): Lab =>
  from.map((one, k) => one + ((to[k] ?? 0) - one) * part) as unknown as Lab;
