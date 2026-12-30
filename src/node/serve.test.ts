// Our own server for finished files, asked with `node:http`: `fetch` unpacks everything by itself, and leaves out each "..".
import {
  createServer,
  type IncomingMessage,
  request as ask,
  type RequestListener,
} from "node:http";
import { once } from "node:events";
import { existsSync, readdirSync, readlinkSync, truncateSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "#node/fixture";
import { headersFor, redirectsFor } from "#node/lists";
import { serve } from "#node/serve";

const MB = 1024 * 1024;
const CODE = `console.log("${"soup, ".repeat(400)}");`;
const FILM = Buffer.alloc(3 * MB, "0123456789");
const HTML = { accept: "text/html,*/*;q=0.8" };

let app: App;
const open: (() => void)[] = [];
beforeEach(() => {
  app = new App({
    ...{ "dist/index.html": "front", "dist/dish/any.html": "a dish", "dist/404.html": "nowhere" },
    ...{ "dist/assets/main-1.js": CODE, "dist/robots.txt": "Allow: /" },
    "dist/_headers": headersFor("/feed\n  Content-Type: application/rss+xml"),
    "dist/_redirects": redirectsFor(["/", "/dish/[id]"], [], "/old /dish/1 301"),
    ...{ "dist/feed": "<rss />", "dist/.git/config": "url = secret", "server.ts": "secret" },
  });
  app.write("dist/film.mp4", FILM);
  app.write("dist/ink.png", Buffer.from("0123456789"));
});
afterEach(() => {
  open.splice(0).forEach((close) => close());
  app.end();
});

interface Said {
  readonly status: number | undefined;
  readonly headers: IncomingMessage["headers"];
  readonly body: Buffer;
}
type Says = (
  path: string,
  headers?: Readonly<Record<string, string>>,
  method?: string,
) => Promise<Said>;
async function serving(listener: RequestListener): Promise<Says & { readonly port: number }> {
  const server = createServer(listener);
  await once(server.listen(0, "127.0.0.1"), "listening");
  open.push(() => {
    server.close();
    server.closeAllConnections();
  });
  const { port } = server.address() as AddressInfo;
  const says: Says = async (path, headers = {}, method = "GET") => {
    const asked = ask({ port, host: "127.0.0.1", path, headers, method, agent: false }).end();
    const [answer] = (await once(asked, "response")) as [IncomingMessage];
    const parts: Buffer[] = [];
    for await (const part of answer) {
      parts.push(part as Buffer);
    }
    return { status: answer.statusCode, headers: answer.headers, body: Buffer.concat(parts) };
  };
  return Object.assign(says, { port });
}
const newPages = (): ReturnType<typeof serving> => serving(serve(join(app.folder, "dist")));
const short = ({ status, body }: Said): readonly unknown[] => [status, String(body)];

it("sends each page and each file with what a browser has to know of it", async () => {
  const says = await newPages();
  const page = await says("/dish/7?from=mail", HTML);
  expect(short(page)).toEqual([200, "a dish"]);
  expect(page.headers).toMatchObject({
    ...{ "content-type": "text/html; charset=utf-8", "content-length": "6" },
    ...{ "cache-control": "public, max-age=0, must-revalidate", vary: "Accept-Encoding" },
    ...{ "content-security-policy": "frame-ancestors 'self'", "x-content-type-options": "nosniff" },
  });
  const { headers } = await says("/assets/main-1.js");
  expect(headers).toMatchObject({
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "public, max-age=31536000, immutable",
  });
  // The app can also say another type.
  expect((await says("/feed")).headers["content-type"]).toBe("application/rss+xml");
  const old = await says("/old", HTML);
  expect([...short(old), old.headers.location]).toEqual([301, "Moved Permanently", "/dish/1"]);
});
it("a wrong address gets the app's own page with 404, and code that asks for a file never gets one", async () => {
  const says = await newPages();
  const page = await says("/nowhere", HTML);
  expect(short(page)).toEqual([404, "nowhere"]);
  expect(page.headers["cache-control"]).toBe("no-store");
  // Also for whoever has that one already.
  const again = await says("/nowhere", { ...HTML, "if-none-match": page.headers.etag ?? "" });
  expect(again.status).toBe(404);
  const script = await says("/assets/none.js", { "sec-fetch-dest": "script" });
  expect(short(script)).toEqual([404, "Not Found"]);
  expect(script.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expect(short(await says("/", {}, "POST"))).toEqual([405, "Method Not Allowed"]);
});
it("no address leads out of the folder, and nobody gets what git keeps in there", async () => {
  const says = await newPages();
  for (const path of [
    ...["/../server.ts", "/%2e%2e/server.ts", "/..%2fserver.ts", "/..%5cserver.ts", "/.git/config"],
    ...["//server.ts", "/dish/../../server.ts", "/_headers", "/_redirects", "/dish", "/%00"],
  ]) {
    const { status, body } = await says(path);
    expect(String(body), path).not.toContain("secret");
    expect([200, 206], path).not.toContain(status);
  }
});

describe("packed", () => {
  it("goes out in the smallest way that a browser can read, always with the same mark", async () => {
    const says = await newPages();
    const by = (accepted: string): Promise<Said> =>
      says("/assets/main-1.js", { "accept-encoding": accepted });
    // The smallest one takes a while, and nobody waits for that.
    await expect.poll(async () => (await by("gzip, br")).headers["content-encoding"]).toBe("br");
    const all = await Promise.all(
      ["gzip, deflate, br", "gzip, br;q=0", "br;q=0.5", "", "zstd"].map(by),
    );
    expect(all.map(({ headers }) => headers["content-encoding"])).toEqual([
      ...["br", "gzip", "br", undefined, undefined],
    ]);
    const [small, middle, , plain] = all;
    expect(String(brotliDecompressSync(small?.body ?? ""))).toBe(CODE);
    expect(String(gunzipSync(middle?.body ?? ""))).toBe(CODE);
    expect(String(plain?.body)).toBe(CODE);
    all.forEach(({ headers, body }) => {
      expect([headers["content-length"], headers.vary]).toEqual([
        ...[`${body.length}`, "Accept-Encoding"],
      ]);
    });
    expect(new Set(all.map(({ headers }) => headers.etag)).size).toBe(1);
  });
  it("whoever has it already gets nothing a second time", async () => {
    const says = await newPages();
    const { etag = "" } = (await says("/assets/main-1.js")).headers;
    const { status, headers, body } = await says("/assets/main-1.js", {
      "if-none-match": `"other", ${etag}`,
    });
    expect([status, body.length, headers.etag]).toEqual([304, 0, etag]);
    expect(headers["cache-control"]).toContain("immutable");
    expect((await says("/assets/main-1.js", { "if-none-match": `"other"` })).status).toBe(200);
  });
  it("a picture is packed already", async () => {
    const says = await newPages();
    const { headers } = await says("/ink.png", { "accept-encoding": "gzip" });
    expect([headers["content-encoding"], headers.vary]).toEqual([undefined, undefined]);
  });
});

describe("a part of a file", () => {
  // The film stays on the disk, and the picture in the memory.
  it.each([
    ["bytes=10-19", "/film.mp4", 206, `bytes 10-19/${3 * MB}`, "0123456789"],
    ["bytes=-5", "/film.mp4", 206, `bytes ${3 * MB - 5}-${3 * MB - 1}/${3 * MB}`, "34567"],
    [`bytes=${3 * MB - 2}-`, "/film.mp4", 206, `bytes ${3 * MB - 2}-${3 * MB - 1}/${3 * MB}`, "67"],
    ["bytes=2-", "/ink.png", 206, "bytes 2-9/10", "23456789"],
    ["bytes=2-900", "/ink.png", 206, "bytes 2-9/10", "23456789"],
    ["bytes=-900", "/ink.png", 206, "bytes 0-9/10", "0123456789"],
    ["bytes=10-", "/ink.png", 416, "bytes */10", ""],
    ["bytes=5-2", "/ink.png", 200, undefined, "0123456789"],
    ["bytes=0-1,4-5", "/ink.png", 200, undefined, "0123456789"],
    ["lines=0-1", "/ink.png", 200, undefined, "0123456789"],
    // Nobody wants half a page.
    ["bytes=0-1", "/robots.txt", 200, undefined, "Allow: /"],
  ])("%s of %s", async (range, path, status, between, text) => {
    const { headers, ...said } = await (await newPages())(path, { range });
    expect([said.status, headers["content-range"], String(said.body)]).toEqual([
      ...[status, between, text],
    ]);
    expect(headers["content-length"] ?? "0").toBe(`${text.length}`);
  });
  it("of another version is none, so nobody puts two of them together", async () => {
    const says = await newPages();
    const { etag = "" } = (await says("/film.mp4", {}, "HEAD")).headers;
    const asked = { range: "bytes=0-1" };
    expect((await says("/film.mp4", { ...asked, "if-range": etag })).status).toBe(206);
    expect((await says("/ink.png", { ...asked, "if-range": etag })).status).toBe(200);
  });
});
/** Linux says there which files a program has open. */
const OPEN = "/proc/self/fd";
it.skipIf(!existsSync(OPEN))(
  "nobody who leaves in the middle of a film keeps it open",
  async () => {
    const film = join(app.folder, "dist/film.mp4");
    const count = (): number =>
      readdirSync(OPEN).filter((name) => {
        try {
          return readlinkSync(join(OPEN, name)) === film;
        } catch {
          // It's closed by now.
          return false;
        }
      }).length;
    // No line has room for so much. The disk only writes down that there's nothing in it.
    truncateSync(film, 100 * MB);
    const { port } = await newPages();
    for (let times = 0; times < 3; times += 1) {
      const asked = ask({ port, host: "127.0.0.1", path: "/film.mp4" });
      const [answer] = (await once(asked.on("error", () => undefined).end(), "response")) as [
        IncomingMessage,
      ];
      await once(answer, "data");
      expect(count()).toBe(1);
      asked.destroy();
      await vi.waitFor(() => expect(count()).toBe(0));
    }
  },
);
it("whoever only wants to know gets the length, and no more", async () => {
  const says = await newPages();
  for (const [path, length] of [
    ["/film.mp4", 3 * MB],
    ["/ink.png", 10],
    ["/", 5],
    ["/nowhere", 7],
  ] as const) {
    const { headers, body } = await says(path, HTML, "HEAD");
    expect([headers["content-length"], body.length], path).toEqual([`${length}`, 0]);
  }
});
it("a new build in the same place changes nothing for whoever is on a page", async () => {
  const says = await newPages();
  app.remove("dist");
  expect(short(await says("/", HTML))).toEqual([200, "front"]);
  expect(short(await says("/assets/main-1.js"))).toEqual([200, CODE]);
  // Only what is large is gone. Its line breaks, and nobody takes that for a whole film.
  await expect(says("/film.mp4")).rejects.toThrow();
  expect((await says("/", HTML)).status).toBe(200);
});

describe("in a server of the app's own", () => {
  /** As Express does it: one after the other. */
  const newApp = (): Promise<Says> => {
    const pages = serve(join(app.folder, "dist"));
    return serving((request, response) => {
      // helmet says these on every answer.
      response.setHeader("Content-Security-Policy", "default-src 'none'");
      response.setHeader("X-Frame-Options", "SAMEORIGIN");
      response.setHeader("Vary", "Origin");
      if (request.url === "/api/dishes") {
        response.end("[]");
        return;
      }
      pages(request, response, () => response.writeHead(418).end("next"));
    });
  };
  it("a page has our policy, and all that somebody else has said about other things stays", async () => {
    const { headers } = await (await newApp())("/", HTML);
    expect(headers).toMatchObject({
      ...{ "content-security-policy": "frame-ancestors 'self'", "x-frame-options": "SAMEORIGIN" },
      vary: "Origin, Accept-Encoding",
    });
  });
  it("what is no question for a page or a file goes on, and a wrong address is for the app to say", async () => {
    const says = await newApp();
    expect(short(await says("/api/dishes"))).toEqual([200, "[]"]);
    // As a form does it, that wants a page back.
    expect((await says("/dish/7", HTML, "POST")).status).toBe(418);
    expect((await says("/api/none")).status).toBe(418);
    expect((await says("/api/none/")).status).toBe(418);
    expect(short(await says("/nowhere", HTML))).toEqual([404, "nowhere"]);
    expect((await says("/nowhere/", HTML)).headers.location).toBe("/nowhere");
    expect((await says("/dish/7/")).headers.location).toBe("/dish/7");
  });
});
it("without a folder there's nothing yet, and it says so", async () => {
  const none = serve(join(app.folder, "none"));
  expect(short(await (await serving(none))("/", HTML))).toEqual([404, "Not Found"]);
  const says = await serving((request, response) => {
    none(request, response, () => response.end("next"));
  });
  expect(short(await says("/", HTML))).toEqual([200, "next"]);
});
