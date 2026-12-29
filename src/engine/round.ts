// How light falls on something round: a tube, or a ball when both ends are the same point. It comes from the upper left, so there's
// one spot that is brightest, and all else is darker the further it is from there. Two draw it by these numbers: the shader of light
// (src/engine/light-shader.ts), and the pencil that writes an SVG (src/sketch/svg.ts). It only takes a distance for that, because no
// gradient of a browser knows more.

/** Where the brightest spot is, from the middle. Everything here counts in parts of the radius. */
export const SPOT = [-0.36, -0.48] as const;
/** A color is so many times as bright there, loses so much with the square of the distance, and never gets darker than that. */
export const [BRIGHT, FALLS, DARK] = [1.2, 0.5, 0.34];
/** On top of that lies white: so much of it right there, and none so far around it. */
export const [SHINES, REACHES] = [0.4, 0.6];

/** How much of what is below a soft shadow hides at most. With all of it, no piece of one could end softly. */
export const DARKEST = 0.99;
