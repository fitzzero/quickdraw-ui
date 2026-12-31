// What stands in front of everything else in the HTML of a finished page. browser/finished.spec.ts tries it in real browsers.
import { webcrypto } from "node:crypto";
import * as esbuild from "esbuild";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { againWith, firstWith, policyFor, refuseStopped } from "#node/again";
import { lineFor } from "#node/esbuild";
import { MADE_IN } from "#node/found";
import { guarded } from "#node/html";

let again = "";
beforeAll(async () => {
  again = await againWith(esbuild);
});
/** As a browser counts it. */
async function hashOf(script: string): Promise<string> {
  const sum = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(script));
  return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(sum)))}'`;
}

it("both scripts are small, and nothing in them ends the element that they stand in", async () => {
  const first = await firstWith(esbuild);
  expect([again.length < 1100, first.length < 6400]).toEqual([true, true]);
  for (const lines of [again, first]) {
    expect(lines).not.toMatch(/<\/script|<!--/i);
  }
});

describe("a page that lacks a file", () => {
  const SITE = "https://app.test";
  const MAIN = `${SITE}/${MADE_IN}/main-1.js`;
  const html = (...files: readonly string[]): string =>
    files.map((file) => `<script type="module" src="/${MADE_IN}/${file}"></script>`).join("");
  /** What a server says to each question for an address, one after the other. The last one stays. Without any, it's away. */
  type Says = readonly (readonly [status: number, body?: string, type?: string] | "away")[];
  /** Runs the lines in a window that is made by hand. Each answer takes so many seconds. */
  function open(says: Readonly<Record<string, Says>>, takes = 0) {
    vi.useFakeTimers();
    const [asked, loads]: [string[], number[]] = [[], []];
    const left = new Map(Object.entries(says).map(([path, all]) => [path, [...all]]));
    const begun = Date.now();
    const hears = new Map<string, (event: object) => void>();
    const window = {
      location: {
        ...{ href: `${SITE}/dish/7`, origin: SITE },
        reload: () => loads.push((Date.now() - begun) / 1000),
      },
      addEventListener: (what: string, then: (event: object) => void, isOnItsWayDown = false) => {
        // The error of a script never comes up to the window.
        expect(isOnItsWayDown).toBe(what === "error");
        hears.set(what, then);
      },
      fetch: async (address: string, { cache }: RequestInit) => {
        const path = address.replace(SITE, "");
        asked.push(`${path} ${cache}`);
        if (takes > 0) {
          await new Promise((then) => {
            setTimeout(then, takes * 1000);
          });
        }
        const all = left.get(path) ?? [];
        const answer = all.length > 1 ? all.shift() : all[0];
        if (answer === undefined || answer === "away") {
          throw new TypeError("Failed to fetch");
        }
        const [status, body = "", type = "text/javascript"] = answer;
        const ok = status >= 200 && status < 300;
        return {
          ok,
          status,
          headers: new Headers({ "content-type": type }),
          text: async () => body,
        };
      },
    };
    // oxlint-disable-next-line no-new-func -- These lines stand in an HTML, and never in a module.
    new Function(...Object.keys(window), again)(...Object.values(window));
    const heard = (target: object): void => hears.get("error")?.({ target });
    const fails = (nodeName: string, address: Readonly<Record<string, string>>): void =>
      heard({ nodeName, ...address });
    return { asked, loads, fails, hears: heard, leaves: () => hears.get("beforeunload")?.({}) };
  }
  const wait = (seconds: number): Promise<unknown> => vi.advanceTimersByTimeAsync(seconds * 1000);

  it("waits until a server answers and all files are there, and then it loads once", async () => {
    const own = html("main-1.js", "chunk-1.js");
    const { asked, loads, fails } = open({
      "/dish/7": ["away", [502], [429], [200, own, "text/html"]],
      // The one that failed is there before the other one. Nobody asks for it twice.
      [`/${MADE_IN}/main-1.js`]: [[200]],
      [`/${MADE_IN}/chunk-1.js`]: [[404], [200]],
    });
    fails("SCRIPT", { src: MAIN });
    // All others fail as well, but one of them is enough.
    fails("LINK", { href: `${SITE}/${MADE_IN}/chunk-1.js` });
    await wait(7.9);
    expect(loads).toEqual([]);
    await wait(2);
    expect([loads, asked.slice(3)]).toEqual([
      [],
      [`/dish/7 reload`, `/${MADE_IN}/main-1.js reload`, `/${MADE_IN}/chunk-1.js reload`],
    ]);
    await wait(60);
    expect(loads).toEqual([10]);
    expect(asked.slice(6)).toEqual(["/dish/7 reload", `/${MADE_IN}/chunk-1.js reload`]);
  });
  it("doesn't wait for a picture on the page, because that runs without it as well", async () => {
    const picture = `<img alt="" src="/${MADE_IN}/soup-1.png">`;
    const { asked, loads, fails } = open({
      "/dish/7": [[200, `${html("main-1.js")}${picture}`, "text/html"]],
      [`/${MADE_IN}/main-1.js`]: [[200]],
      [`/${MADE_IN}/soup-1.png`]: [[404]],
    });
    fails("SCRIPT", { src: MAIN });
    await wait(60);
    expect([loads, asked.length]).toEqual([[2], 2]);
  });
  it("goes by the files of the new version, once the page has another one", async () => {
    const { loads, fails } = open({
      "/dish/7": [
        [200, html("main-1.js"), "text/html"],
        [404, html("main-2.js"), "text/html"],
      ],
      [`/${MADE_IN}/main-1.js`]: [[404]],
      [`/${MADE_IN}/main-2.js`]: [[200]],
    });
    fails("SCRIPT", { src: MAIN });
    await wait(3);
    expect(loads).toEqual([]);
    // "Not found" is a page as well.
    await wait(60);
    expect(loads).toEqual([4]);
  });
  it("waits for a choice sheet named only in the page's data as well", async () => {
    const pageHtml = `${html("main-1.js")}<script id="quickdraw-ui-first" type="application/json">{"files":["look-1.css"]}</script>`;
    const { loads, fails } = open({
      "/dish/7": [[200, pageHtml, "text/html"]],
      [`/${MADE_IN}/main-1.js`]: [[200]],
      [`/${MADE_IN}/look-1.css`]: [[404], [200, ".a{}", "text/css"]],
    });
    fails("LINK", { href: `${SITE}/${MADE_IN}/look-1.css` });
    await wait(3);
    expect(loads).toEqual([]);
    await wait(60);
    expect(loads).toEqual([4]);
  });
  it("a page in the place of a script is none", async () => {
    const { loads, fails } = open({
      "/dish/7": [[200, html("main-1.js"), "text/html"]],
      [`/${MADE_IN}/main-1.js`]: [
        [200, "<!doctype html>", "text/html; charset=utf-8"],
        [200, "code"],
      ],
    });
    fails("SCRIPT", { src: MAIN });
    await wait(60);
    expect(loads).toEqual([4]);
  });
  it("whoever is led elsewhere goes there, such as to a sign-in", async () => {
    // A script only sees 0 then.
    const { loads, fails } = open({ "/dish/7": [[0]] });
    fails("LINK", { href: `${SITE}/${MADE_IN}/board-1.css` });
    await wait(60);
    expect(loads).toEqual([2]);
  });
  it("nobody who is on their way to another page is held up, however long that takes", async () => {
    const says = {
      "/dish/7": [[200, html("main-1.js"), "text/html"]],
      [`/${MADE_IN}/main-1.js`]: [[404], [200]],
    } satisfies Parameters<typeof open>[0];
    // Firefox stops what is still on its way then, and says that it isn't there.
    const one = open(says);
    one.leaves();
    one.fails("SCRIPT", { src: MAIN });
    await wait(29);
    // Nothing of this page takes any room on their line either.
    expect([one.asked, one.loads]).toEqual([[], []]);
    // By then, they are there, or they have stayed.
    await wait(60);
    expect(one.loads).toEqual([32]);
    // It can also be that they go in the moment in which all of it is there.
    const other = open(says, 0.5);
    other.fails("SCRIPT", { src: MAIN });
    await wait(5.7);
    expect(other.asked).toHaveLength(4);
    other.leaves();
    await wait(29);
    expect(other.loads).toEqual([]);
    await wait(60);
    expect(other.loads).toHaveLength(1);
  });
  it("nothing else brings a page to load", async () => {
    const { asked, loads, fails, hears } = open({ "/dish/7": [[200]] });
    fails("SCRIPT", { src: "https://elsewhere.test/assets/count.js" });
    fails("SCRIPT", { src: `${SITE}/theme.js` });
    fails("IMG", { src: `${SITE}/${MADE_IN}/ink-1.png` });
    fails("LINK", { href: `${SITE}/favicon.ico` });
    fails("LINK", {});
    // A mistake in a script is one of the window.
    hears({});
    await wait(60);
    expect([asked, loads]).toEqual([[], []]);
  });
});

describe("the policy", () => {
  it("has the hash of each script that stands in the HTML, as a browser counts it", async () => {
    const [one, two] = ["\n  let a = 1;\n", `document.title = "</p>";`];
    const html = `<script>${one}</script><script type="module" data-a="b > c">${two}</script>
<script type="application/ld+json">{ "@type": "Recipe" }</script>
<script src="/theme.js"></script><script type="module" src="/assets/main-1.js"></script>`;
    expect(policyFor(html)).toBe(
      `script-src 'self' ${await hashOf(one)} ${await hashOf(two)}; object-src 'none'; base-uri 'none'`,
    );
    // In a script, what looks like a remark is a part of it, and a browser counts that as well.
    const three = `document.title = "<!-- a -->";`;
    expect(policyFor(`<!-- <script>none()</script> --><script>${three}</script>`)).toBe(
      `script-src 'self' ${await hashOf(three)}; object-src 'none'; base-uri 'none'`,
    );
    expect(policyFor("<p>Only words</p>")).toBe(
      "script-src 'self'; object-src 'none'; base-uri 'none'",
    );
  });
  it("stands in front of everything but the letters, and the lines for a missing file behind it", async () => {
    const html = `<!doctype html>
<html lang="en">
  <head>
    <!-- <script>none()</script> -->
    <meta charset="utf-8" />
    <title>Dinner</title>
    <script>own()</script>
    <script type="module" src="/assets/main-1.js"></script>`;
    const all = guarded(html, again);
    expect(all).toContain(`<meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="${policyFor(all)}" />
    <script>${again}</script>
    <title>Dinner</title>`);
    expect(policyFor(all)).toBe(
      `script-src 'self' ${await hashOf(again)} ${await hashOf("own()")}; object-src 'none'; base-uri 'none'`,
    );
    // Those for its first picture come right behind them, in that order.
    const more = [`<script id="a" type="application/json">{}</script>`, "<script>b()</script>"];
    const shown = guarded(html, again, more);
    expect(shown).toContain(`<script>${again}</script>
    ${more.join("\n    ")}
    <title>`);
    const hashes = await Promise.all([again, "b()", "own()"].map(hashOf));
    expect(policyFor(shown)).toContain(`script-src 'self' ${hashes.join(" ")};`);
    // Without that, it's as far in front as can be.
    for (const begin of [
      "<!doctype html><html><head>",
      "<!doctype html>",
      "<html lang='de'>",
      "",
    ]) {
      const small = guarded(`${begin}<title>A</title><script src="/assets/a.js"></script>`, again);
      expect(
        small.startsWith(`${begin}\n    <meta http-equiv="Content-Security-Policy"`),
        begin,
      ).toBe(true);
    }
    // One that comes too late for a browser would leave a script without a policy.
    const late = guarded(`<head><script>a()</script><meta charset="utf-8">`, again);
    expect(late).toMatch(/^<head>\n {4}<meta http-equiv="Content-Security-Policy"/);
  });
  it("without a file that a build has made, nothing can be missing, and without any script it stays as it is", () => {
    expect(guarded(`<title>A</title><script src="/theme.js"></script>`, again)).toBe(
      `\n    <meta http-equiv="Content-Security-Policy" content="script-src 'self'; object-src 'none'; base-uri 'none'" /><title>A</title><script src="/theme.js"></script>`,
    );
    const words = "google-site-verification: google1234.html";
    expect(guarded(words, again)).toBe(words);
    expect(guarded(`<!-- <script src="/theme.js"></script> --><p>A</p>`, again)).not.toContain(
      "meta",
    );
  });
  it("an HTML that has one of its own keeps that, and the lines come before it", () => {
    const own = `<meta http-equiv='content-security-policy' content="script-src 'self' https://count.test">`;
    const html = `<!doctype html>${own}<meta charset="utf-8"><script type="module" src="/assets/a.js"></script>`;
    expect(guarded(html, again)).toBe(
      html.replace("<!doctype html>", `<!doctype html>\n    <script>${again}</script>`),
    );
  });
  it("one hears of whatever it would stop, before anybody opens the page", () => {
    const why = (html: string): string => {
      try {
        refuseStopped(html, "index.html");
        return "";
      } catch (error) {
        return lineFor(error, "somewhere");
      }
    };
    for (const stopped of [
      `<script src="https://count.test/count.js">`,
      `<script async src='//count.test/count.js'>`,
      `<button class="a > b" onclick="go()">`,
      `<body onload=go()>`,
      `<a href="javascript:go()">`,
      `<base href="/shop/">`,
      `<object data="/film.swf">`,
      `<embed src="/film.swf">`,
    ]) {
      const line = why(`<!doctype html><p>${stopped}`);
      expect(line, stopped).toContain(`index.html: a browser won't take ${stopped}, because`);
      expect(why(`<meta http-equiv="Content-Security-Policy" content="…">${stopped}`)).toBe("");
      expect(
        why(`<!-- ${stopped} --><script>"${stopped}"</script><style>/* ${stopped} */</style>`),
      ).toBe("");
    }
    for (const fine of [
      `<script src="/theme.js"></script>`,
      `<script type="module" src="src/main.ts"></script>`,
      `<link rel="stylesheet" href="https://letters.test/inter.css">`,
      `<p title='onclick="a" onload=b'>on = off</p>`,
      `<a href="https://elsewhere.test/?a=javascript:b" data-on="1">`,
      `<img src="https://elsewhere.test/a.png">`,
    ]) {
      expect(why(fine), fine).toBe("");
    }
  });
});
