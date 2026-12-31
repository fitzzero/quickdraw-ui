// What each page of an app says and shows before anybody has opened it. A build asks for that in Node (src/node/ways.ts), and writes it into an
// HTML of its own for each page. So it's there before any script. In a browser, a page begins with the same, and goes on from there. But
// nothing in a browser takes anything out of this file: it brings along all that writes a page as text.
import type { Scrollers } from "#web/names";
import { type Values, type Way, wayOf } from "#web/pages/address";
import {
  explorePage,
  type InFiles,
  inTime,
  type PageChoices,
  type StaticPreloads,
} from "#web/pages/choices";
import { codeOf, type Entry, type Told } from "#web/pages/code-of";
import type { Ground } from "#web/pages/look";
import type { Options } from "#web/pages/turns";
import { type About, type Loose, saying } from "#web/pages/visit";

/** What one sees of a page in a window from so many pixels on. */
export interface WrittenWindow {
  readonly wide: number;
  /** Its style sheets, and the page itself. */
  readonly head: string;
  readonly body: string;
  readonly views: Scrollers;
}
/** What nobody can say about a page without a browser, and why. */
export interface Unknown {
  readonly what: "page" | "tab" | "about";
  readonly error: unknown;
}
/** What a page says and shows. Whatever isn't known is missing. */
interface Said {
  /** What stands in the browser's tab. */
  readonly title: string | undefined;
  readonly about: About | undefined;
  /** It has the look of this page, and that can be another one than the app's. */
  readonly ground: Ground | undefined;
  /** The narrowest one first. A wider one is only there when one sees something else in it. */
  readonly windows: readonly WrittenWindow[];
  /** Inline dark templates when the unchosen page itself shows other words or boxes at night. */
  readonly darkWindows?: readonly WrittenWindow[] | undefined;
  /** Look module and font files to preload statically when all visitors share one look. */
  readonly defaultPreloads?: StaticPreloads | undefined;
  /** Pre-rendered deltas for device-kept choices and `here.isDark`. */
  readonly choices?: PageChoices | undefined;
  readonly unknown: readonly Unknown[];
}
/** One page of an app, as nobody has opened it yet. */
export interface Ahead extends Said {
  /** Its path in the table of the app. Nothing, for the one that stands at all other addresses. */
  readonly path: string | undefined;
  /** Where its code begins, when that comes later than the app's own. */
  readonly file: string | undefined;
}

/** What a page says that it's about. It goes from here into an HTML, so it's nothing but words, numbers and lists of these. */
function aboutOf({
  page: { about },
  now,
}: {
  readonly page: Loose;
  readonly now: () => Values;
}): About | undefined {
  const says = saying(() => (typeof about === "function" ? about(now()) : about));
  return typeof says === "string" ? { says } : says && (JSON.parse(JSON.stringify(says)) as About);
}

/** Draws this page once for each window, and explores any `keeps` or `here.isDark` choices. */
async function said(
  way: Way<unknown>,
  page: Loose,
  options: Options,
  lost: Loose | undefined,
  inFiles: InFiles,
): Promise<Said> {
  const unknown: Unknown[] = [];
  const explored = await explorePage(way, page, options, lost, inFiles, (what, error) =>
    unknown.push({ what, error }),
  );
  if (!explored) {
    return { title: undefined, about: undefined, ground: undefined, windows: [], unknown };
  }
  let about: About | undefined;
  try {
    about =
      (explored.isLost ? undefined : aboutOf(explored.seenForAbout)) ??
      aboutOf(explored.ownForAbout);
  } catch (error) {
    unknown.push({ what: "about", error });
  }
  return {
    title: explored.title,
    about,
    ground: explored.ground,
    windows: explored.windows,
    ...(explored.darkWindows && { darkWindows: explored.darkWindows }),
    ...(explored.defaultPreloads && { defaultPreloads: explored.defaultPreloads }),
    ...(explored.choices && { choices: explored.choices }),
    unknown,
  };
}

/**
 * All pages of an app. `files` are those whose code comes later. Nobody says which page is in which of them, so this looks where the one from
 * the table is.
 */
export async function pagesAhead(
  { ways, options }: Told,
  files: Readonly<Record<string, () => Promise<object>>>,
): Promise<readonly Ahead[]> {
  const all: readonly Way<Entry>[] = [...ways, wayOf("", options.nowhere)];
  // First the code of all of them. To draw a page takes a while, and nobody else may run out of time for that.
  const [codes, inFiles] = await Promise.all([
    Promise.allSettled(all.map(({ entry }) => inTime(codeOf(entry)))),
    Promise.all(
      Object.entries(files).map(async ([file, load]) => {
        const has = await inTime(load()).catch(() => ({}));
        return [file, new Set<unknown>([has, ...Object.values(has)])] as const;
      }),
    ),
  ]);
  const pageAt = (k: number): Loose | undefined => {
    const code = codes.at(k);
    return code?.status === "fulfilled" ? code.value : undefined;
  };
  const results: Ahead[] = [];
  for (const [k, way] of all.entries()) {
    const [page, code, path] = [pageAt(k), codes[k], way.path || undefined];
    if (page) {
      const file = inFiles.find(([, has]) => has.has(page))?.[0];
      results.push({ path, file, ...(await said(way, page, options, pageAt(-1), inFiles)) });
    } else {
      const error: unknown = code?.status === "rejected" ? code.reason : undefined;
      const nothing = { title: undefined, about: undefined, ground: undefined, windows: [] };
      results.push({ path, file: undefined, ...nothing, unknown: [{ what: "page", error }] });
    }
  }
  return results;
}
