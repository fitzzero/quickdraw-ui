// What the HTML around a page has to know of its look.
import { inDark, inLight, type Skin } from "#skin/skin";
import { inShort } from "#twin/made";

/** The color of what lies behind all pages. A browser shows that before it shows anything else. */
export type Ground = readonly [day: string, night: string];
export type Scheme = "light dark" | "light" | "dark";

const colorOf = ({ paper }: Skin): string =>
  `#${(paper.ground >>> 8).toString(16).padStart(6, "0")}`;
export const groundOf = (skin: Skin): Ground => [colorOf(inLight(skin)), colorOf(inDark(skin))];

export const isDarkGround = ({ paper: { ground } }: Skin): boolean =>
  0.2126 * ((ground >>> 24) & 255) +
    0.7152 * ((ground >>> 16) & 255) +
    0.0722 * ((ground >>> 8) & 255) <
  128;
export const schemeOf = (skin: Skin): Scheme =>
  skin.dark ? "light dark" : isDarkGround(skin) ? "dark" : "light";

export function surround(skin: Skin): void {
  if (typeof document === "undefined") {
    return;
  }
  const [day, night] = groundOf(skin);
  const scheme = schemeOf(skin);
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="color-scheme"],meta[name="theme-color"]',
  );
  for (const m of metas) {
    m.content = m.name[0] === "c" ? scheme : m.media.includes("dark") ? night : day;
  }
  const root = document.documentElement;
  if (metas.length > 0 || root.hasAttribute("data-qd-ground")) {
    root.dataset["qdGround"] = "";
    root.style.colorScheme = scheme;
    root.style.background = `light-dark(${day}, ${night})`;
  }
}

/** The style sheets that a build has written say at the first of them which look that is. */
export const LOOK = "data-look";
export const lookOf = (skin: Skin): string => inShort(skin);
