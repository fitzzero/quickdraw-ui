// What the HTML around a page has to know of its look.
import { inDark, inLight, type Skin } from "#skin/skin";
import { inShort } from "#twin/made";

/** The color of what lies behind all pages. A browser shows that before it shows anything else. */
export type Ground = readonly [day: string, night: string];
const colorOf = ({ paper }: Skin): string =>
  `#${(paper.ground >>> 8).toString(16).padStart(6, "0")}`;
export const groundOf = (skin: Skin): Ground => [colorOf(inLight(skin)), colorOf(inDark(skin))];

/** The style sheets that a build has written say at the first of them which look that is. */
export const LOOK = "data-look";
export const lookOf = (skin: Skin): string => inShort(skin);
