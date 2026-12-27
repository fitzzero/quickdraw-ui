// What stands around the looks in the lab. The words above them and their edges are in the ink of the lab itself.
import { bone } from "#skin/ink";
import { css } from "#twin/color";

const inkOf = ({ names, line, ink }: typeof bone.day): string =>
  `--words: ${css(names)}; --edge: ${css(line)}; --ink: ${css(ink)};`;
export const STYLE = `
:host { display: block; width: 100%; height: 100%; ${inkOf(bone.day)} }
@media (prefers-color-scheme: dark) { :host { ${inkOf(bone.night)} } }
.qd { width: 100%; height: 100%; }
.shelf, .alone { position: relative; width: 100%; height: 100%; }
.shelf {
  box-sizing: border-box; overflow: auto; padding: 28px; display: flex; flex-wrap: wrap; align-content: flex-start;
  gap: 28px; font-family: inherit; font-size: 13px; line-height: 18px; color: var(--words);
}
.shelf figure { position: relative; margin: 0; }
.shelf figcaption { height: 26px; white-space: nowrap; }
.shelf .frame { overflow: hidden; border-radius: 8px; box-shadow: 0 0 0 1px var(--edge); }
.shelf .page { transform-origin: 0 0; pointer-events: none; }
.shelf figure > a { position: absolute; inset: 26px 0 0; border-radius: 8px; }
.shelf figure > a:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
@media (hover: hover) { .shelf figure:hover .frame { box-shadow: 0 0 0 2px var(--ink); } }
`;
