// What stands in front of everything else in the HTML of a finished page: a policy, by which a browser only runs the app's own scripts, and
// two scripts of ours. One brings a page back that has come too early (src/web/again.ts), and the other one looks after its first picture
// (src/web/first.ts).
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { type Esbuild, Mistake } from "#node/esbuild";

/** One of them, as small as it can be, because it stands in each HTML. */
async function linesOf(esbuild: Esbuild, name: "again" | "first"): Promise<string> {
  const { outputFiles } = await esbuild.build({
    ...{ entryPoints: [resolve(import.meta.dirname, "../web", name)], bundle: true, write: false },
    ...{ format: "iife", target: "es2022", minify: true, logLevel: "silent" },
  });
  return (outputFiles[0]?.text ?? "").trim();
}
export const againWith = (esbuild: Esbuild): Promise<string> => linesOf(esbuild, "again");
export const firstWith = (esbuild: Esbuild): Promise<string> => linesOf(esbuild, "first");

/** Nothing in a remark counts. Everything else stays at its place. */
export const withoutRemarks = (html: string): string =>
  html.replaceAll(/<!--[\s\S]*?-->/g, (remark) => " ".repeat(remark.length));
/** What stands behind the name of an element, up to its ">". */
export const REST = `(?:[^>"']|"[^"]*"|'[^']*')*`;
/** Each script, and each remark. Whichever begins first holds the other one, so a script keeps what looks like a remark in it. */
export const SCRIPTS = new RegExp(
  `<!--[\\s\\S]*?-->|<script\\b(${REST})>([\\s\\S]*?)</script\\s*>`,
  "gi",
);
/** The value of an attribute, with its signs around it or without. */
export function valueOf(name: string, rest: string): string | undefined {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]*))`, "i").exec(rest);
  return found ? (found[1] ?? found[2] ?? found[3]) : undefined;
}
/** A browser never runs data, such as `application/ld+json`, so nobody has to allow it. */
const isData = (rest: string): boolean =>
  /\//.test(valueOf("type", rest) ?? "") && !/(?:java|ecma)script/i.test(rest);
const hashOf = (script: string): string =>
  `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
/**
 * Which scripts this page runs: files of the app, and those that stand in its HTML. A browser counts each space of these. So nobody may
 * touch the HTML after this.
 */
export function policyFor(html: string): string {
  const own = [...html.matchAll(SCRIPTS)].flatMap(([, rest, script = ""]) =>
    // Only a script has a group of its own.
    rest !== undefined && valueOf("src", rest) === undefined && !isData(rest)
      ? [hashOf(script)]
      : [],
  );
  const scripts = ["'self'", ...new Set(own)].join(" ");
  return `script-src ${scripts}; object-src 'none'; base-uri 'none'`;
}

/** Whether somebody has written a policy of their own. */
export const hasPolicy = (html: string): boolean =>
  /<meta\b[^>]*\bhttp-equiv\s*=\s*["']?content-security-policy\b(?!-)/i.test(withoutRemarks(html));
/** What our policy would stop in this HTML, as it stands there. */
function stoppedIn(html: string): string | undefined {
  // What stands in a script or in a style sheet is no element.
  const elements = withoutRemarks(html).replaceAll(
    /(<(script|style)\b[^>]*>)[\s\S]*?(?=<\/\2\s*>)/gi,
    (_, start: string) => start,
  );
  return Array.from(elements.matchAll(new RegExp(`<([a-z][\\w-]*)(${REST})>`, "gi")))
    .filter(([, name = "", rest = ""]) => {
      const [src = "", href = ""] = [valueOf("src", rest), valueOf("href", rest)];
      const isElsewhere = /^script$/i.test(name) && /^(?:[a-z][\w+.-]*:|\/\/)/i.test(src);
      const isScript = /^\s*javascript:/i.test(href);
      // Without what stands in quotes, whatever has a "=" behind it is the name of an attribute.
      const hears = /\son[a-z]+\s*=/i.test(rest.replaceAll(/"[^"]*"|'[^']*'/g, `""`));
      return isElsewhere || isScript || hears || /^(?:base|object|embed)$/i.test(name);
    })
    .map(([element]) => element)[0];
}
/** Somebody hears of that while they write the page, and not from whoever opens it. */
export function refuseStopped(html: string, file: string): void {
  const stopped = hasPolicy(html) ? undefined : stoppedIn(html);
  if (stopped !== undefined) {
    throw new Mistake(
      `a browser won't take ${stopped}, because a page only runs scripts of the app, each in a file or in a <script>. For anything else, this file needs a policy of its own: docs/develop.md says how`,
      file,
    );
  }
}
