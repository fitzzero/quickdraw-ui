import { expect, it } from "vitest";
import { filled, readerOf } from "#node/reader";

const read = (line: string, path: string): Readonly<Record<string, string>> | undefined => {
  const words = readerOf(line)(path);
  return words && Object.fromEntries(words);
};

it("reads the words of an address where a line has them", () => {
  expect(read("/about", "/about")).toEqual({});
  expect(read("/about", "/about/us")).toBeUndefined();
  expect(read("/dish/:id", "/dish/7")).toEqual({ id: "7" });
  // A word has at least one letter, and never a part of its own more.
  expect(["/dish", "/dish/", "/dish/7/8"].map((path) => read("/dish/:id", path))).toEqual([
    ...[undefined, undefined, undefined],
  ]);
  expect(read("/dish/:id/pictures/:k", "/dish/7/pictures/2")).toEqual({ id: "7", k: "2" });
  // All of the rest can also be nothing.
  expect(read("/files/*", "/files/")).toEqual({ splat: "" });
  expect(read("/files/*", "/files/a/b.png")).toEqual({ splat: "a/b.png" });
  expect(read("/*.png", "/a/b.png")).toEqual({ splat: "a/b" });
  expect(read("/*/about", "/a/b/about")).toEqual({ splat: "a/b" });
});
it("a line can say an address as somebody types it, and a browser asks for it in its own way", () => {
  expect(read("/über/:id", "/%C3%BCber/s%C3%BC%C3%9F")).toEqual({ id: "s%C3%BC%C3%9F" });
});
it("puts the words where a text has their names, and leaves all else as it is", () => {
  const words = new Map([["id", "7"]]);
  expect(filled("/dish/:id?from=:mail", words)).toBe("/dish/7?from=:mail");
  expect(filled("https://elsewhere.test:80/:id", words)).toBe("https://elsewhere.test:80/7");
});

/** How Cloudflare reads a line. It tries all ways to cut an address, but it's right for a short one. */
function theirs(line: string, path: string): Readonly<Record<string, string>> | undefined {
  const text = line.replaceAll(/[-/.]/g, "\\$&").replaceAll("*", "(?<splat>.*)");
  const found = new RegExp(`^${text.replaceAll(/:(\w+)/g, "(?<$1>[^/]+)")}$`).exec(path);
  return found ? { ...found.groups } : undefined;
}
it("cuts each address where Cloudflare does", () => {
  // The same ones each time, so whoever sees it red sees it again.
  let seed = 7;
  const next = (below: number): number => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % below;
  };
  const some = (pieces: readonly string[], most: number): string =>
    `/${Array.from({ length: next(most) }, () => pieces[next(pieces.length)]).join("")}`;
  let hits = 0;
  for (let k = 0; k < 20_000; k += 1) {
    let count = 0;
    // Each name can only be there once, and so can `*`.
    const line = some(["a", "-", "/", "a.", ":", ":", "*"], 6)
      .replaceAll(/:/g, () => `:n${count++}`)
      .replace(/\*(?=.*\*)/g, "a")
      .replaceAll(/(:n\d)(?=a)/g, "$1-");
    const path = some(["a", "a", "-", "/", "a."], 8);
    const says = theirs(line, path);
    hits += Number(says !== undefined);
    expect(read(line, path), `${line} ${path}`).toEqual(says);
  }
  expect(hits).toBeGreaterThan(500);
});
it("nobody can send an address that takes long, whatever a line looks like", () => {
  const reads = ["/:a-:b-:c-:d/x", "/*-:a-:b/x", "/:a:b:c:d:e/x", "/*a:b"].map(readerOf);
  const at = performance.now();
  for (const one of reads) {
    ["-", "a", "a-", "/", "-/"].forEach((letters) => one(`/${letters.repeat(8000)}`));
  }
  // With a regular expression, a single one of these takes hours.
  expect(performance.now() - at).toBeLessThan(5000);
});
