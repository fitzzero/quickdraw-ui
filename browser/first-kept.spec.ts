// What somebody has chosen on their device (`keeps` and `here.isDark`) is there on the first picture before any script runs,
// asks for no other look's code or letters, and moves nothing when the script takes over.
import { readFileSync } from "node:fs";
import { test as base, expect } from "playwright/test";
import { Copy } from "./develop-copy";
import { type Sends, Site, versionIn } from "./finished-site";
import { DESK, PHONE, Slow } from "./first";
import { quiet } from "./waits";

const FONT_BYTES = readFileSync(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
);

const KEPT_APP: Readonly<Record<string, string | Uint8Array>> = {
  "package.json": `{ "name": "kept-dinner", "type": "module" }`,
  "src/files.d.ts": `declare module "*.woff2" { const src: string; export default src; }\n`,
  "src/evening.woff2": FONT_BYTES,
  "src/harbour.woff2": FONT_BYTES,
  "src/drawing.ts": `import { button, column, drawing, each, field, row, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";
export default drawing({
  Controls: row({
    System: button("Device").example,
    Day: button("Day"),
    Evening: button("Evening"),
    Harbour: button("Harbour"),
    German: button("Deutsch"),
    English: button("English"),
    Fold: button("Fold"),
    Leave: button("Sign out"),
  }),
  Body: column.rest({
    Heading: title("What do we eat tonight?").example,
    Find: field("Find a dish").example,
    Dishes: column.rest.scrolls({
      Dish: row.many.high(56)({ Name: text("Soup").example }),
    }),
  }),
  Phone: screen({
    Controls: same("Controls"),
    Body: same("Body"),
  }),
  Wide: screen.row({
    Side: column.wide(260)({ SideNote: text("Open bar"), Controls: same("Controls") }),
    Body: same("Body"),
  }),
  Folded: screen.row({
    Side: column.wide(96)({ SideNote: text("Folded"), Controls: same("Controls") }),
    Body: same("Body"),
  }),
  Lost: screen({ Sorry: title("Not found") }),
});
`,
  "src/day.ts": `import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inLight, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";
const start = asLook(withoutNames(inLight(bones)));
export default dress(Drawing, {
  ...start,
  name: "Day",
  behind: { fill: 0xfff8edff },
  kinds: {
    ...start.kinds,
    button: { pad: [8, 12], high: 40, round: 12, fill: 0x9a3412ff, ink: 0xffffffff },
  },
});
`,
  "src/evening.ts": `import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";
import font from "./evening.woff2";
const start = asLook(withoutNames(inDark(bones)));
export default dress(Drawing, {
  ...start,
  name: "Evening",
  words: { ...start.words, font: "EveningSans, sans-serif" },
  fonts: { EveningSans: font },
  behind: { fill: 0x15101eff },
  kinds: {
    ...start.kinds,
    button: { pad: [8, 12], high: 40, round: 12, fill: 0xffb454ff, ink: 0x2a1a05ff },
  },
});
`,
  "src/harbour.ts": `import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";
import font from "./harbour.woff2";
const start = asLook(withoutNames(inDark(bones)));
export default dress(Drawing, {
  ...start,
  name: "Harbour",
  words: { ...start.words, font: "HarbourSans, sans-serif" },
  fonts: { HarbourSans: font },
  behind: { fill: 0x0a2233ff },
  kinds: {
    ...start.kinds,
    button: { pad: [8, 12], high: 40, round: 12, fill: 0x38bdf8ff, ink: 0x04131dff },
  },
});
`,
  "src/app.ts": `import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import { type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
import day from "./day";
import Drawing from "./drawing";

export interface Shared {
  readonly look: "day" | "evening" | "harbour" | undefined;
  readonly language: "en" | "de";
  readonly isFolded: boolean;
}
const ITEMS = Array.from({ length: 24 }, (_, i) => i + 1);

const home: Page<Shared, "/?q"> = {
  tab: ({ language }) => (language === "de" ? "Gerichte" : "Dishes"),
  show: (now, set) => {
    const de = now.language === "de";
    const q = now.q ?? "";
    const deviceSays = now.here.isDark ? (de ? "Gerät (Nacht)" : "Device (night)") : de ? "Gerät (Tag)" : "Device (day)";
    const shared = {
      Controls: {
        System: { says: deviceSays, onPress: () => app.set(() => ({ look: undefined })) },
        Day: () => app.set(() => ({ look: "day" })),
        Evening: () => app.set(() => ({ look: "evening" })),
        Harbour: () => app.set(() => ({ look: "harbour" })),
        German: () => app.set(() => ({ language: "de" })),
        English: () => app.set(() => ({ language: "en" })),
        Fold: () => app.set((s) => ({ isFolded: !s.isFolded })),
        Leave: () => app.set(() => ({ look: undefined, language: "en", isFolded: false })),
      },
      Body: {
        Heading: de ? "Was essen wir heute?" : "What do we eat tonight?",
        Find: {
          says: de ? "Gericht suchen" : "Find a dish",
          value: q,
          onType: (v: string) => set(() => ({ q: v || undefined })),
        },
        Dish: each(
          ITEMS.filter((n) => \`\${n}\`.includes(q)),
          (n) => ({ Name: \`\${de ? "Suppe" : "Soup"} \${n}\` }),
        ),
      },
    };
    if (!now.here.wide) {
      return fill(Drawing, "Phone", shared);
    }
    return now.isFolded ? fill(Drawing, "Folded", shared) : fill(Drawing, "Wide", shared);
  },
};
const nowhere: Page<Shared> = {
  tab: "Not found",
  show: () => fill(Drawing, "Lost", {}),
};
export const app = pages(
  { "/?q": home },
  {
    nowhere,
    widths: [900],
    start: (): Shared => ({ look: undefined, language: "en", isFolded: false }),
    keeps: { look: ["day", "evening", "harbour"], language: ["de"], isFolded: [true] },
    skin: ({ look, here }) => {
      const which = look ?? (here.isDark ? "evening" : "day");
      if (which === "evening") {
        return () => import("./evening");
      }
      if (which === "harbour") {
        return () => import("./harbour");
      }
      return day;
    },
  },
);
`,
};

interface Built {
  readonly copy: Copy;
  readonly sends: Sends;
}
interface Fixtures {
  readonly site: Site;
  readonly slow: Slow;
}

const test = base.extend<Fixtures, { built: Built }>({
  built: [
    // oxlint-disable-next-line no-empty-pattern -- Playwright reads out of this what a fixture needs.
    async ({}, give) => {
      const copy = new Copy({});
      try {
        for (const [name, content] of Object.entries(KEPT_APP)) {
          copy.write(name, content);
        }
        await copy.build();
        await give({ copy, sends: versionIn(copy.folder) });
      } finally {
        await copy.end();
      }
    },
    { scope: "worker", timeout: 120_000 },
  ],
  site: async ({ built: { sends } }, give) => {
    const site = new Site(sends);
    await site.start();
    await give(site);
    site.stop();
  },
  slow: async ({ page, site }, give) => {
    const slow = new Slow(page, site.address);
    await slow.begin();
    await give(slow);
    await slow.end();
  },
});

test.use({ viewport: PHONE });

for (const [scheme, label, buttonRgb] of [
  ["light", "Device (day)", "rgb(154, 52, 18)"],
  ["dark", "Device (night)", "rgb(255, 180, 84)"],
] as const) {
  test.describe(`unchosen visitor in ${scheme} mode`, () => {
    test.use({ colorScheme: scheme });
    test("sees the device's side before scripts, downloads no extra sheets or other looks, and nothing moves", async ({
      page,
      slow,
    }) => {
      const requested: string[] = [];
      page.on("request", (req) => requested.push(new URL(req.url()).pathname));

      await slow.open("/");
      await expect(page.getByRole("button", { name: label })).toBeVisible();
      await expect(slow.reader.title("What do we eat tonight?")).toBeVisible();
      const fillBefore = await page
        .getByRole("button", { name: "Day", exact: true })
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fillBefore).toBe(buttonRgb);

      // Zero extra CSS or JSON files for unchosen visitors, and zero requests for looks not worn.
      expect(requested.filter((p) => /\.(?:css|json)$/.test(p))).toEqual([]);
      expect(requested.filter((p) => /harbour/i.test(p))).toEqual([]);
      if (scheme === "light") {
        expect(requested.filter((p) => /evening|\.woff2$/i.test(p))).toEqual([]);
      }

      await slow.mark();
      await slow.run();
      expect(await slow.become()).toEqual({ gone: [], moved: [], fresh: [] });
      expect(slow.reader.mistakes).toEqual([]);
    });
  });
}

test("a chosen look with its own letters stands on the first picture without flashing or fetching other looks", async ({
  page,
  slow,
}) => {
  const requested: string[] = [];
  page.on("request", (req) => requested.push(new URL(req.url()).pathname));
  await page.addInitScript(() => {
    localStorage.setItem("quickdraw-ui:kept-dinner:look", JSON.stringify("harbour"));
    let transitions = 0;
    document.addEventListener("transitionrun", () => {
      transitions += 1;
    });
    Object.assign(window, { transitionsOf: () => transitions });
  });

  await slow.open("/");
  const beforeScript = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Harbour");
    const style = btn ? getComputedStyle(btn) : undefined;
    const preloads = [...document.head.querySelectorAll('link[rel="preload"][as="font"]')].map(
      (l) => l.getAttribute("href") ?? "",
    );
    return {
      scheme: document.documentElement.style.colorScheme,
      fill: style?.backgroundColor,
      font: style?.fontFamily,
      preloads,
      transitions: (window as unknown as { transitionsOf: () => number }).transitionsOf(),
    };
  });
  expect(beforeScript.scheme).toBe("dark");
  expect(beforeScript.fill).toBe("rgb(56, 189, 248)");
  expect(beforeScript.font).toContain("HarbourSans");
  expect(beforeScript.preloads).toHaveLength(1);
  expect(beforeScript.preloads[0]).toMatch(/\/assets\/harbour-.*\.woff2$/);
  expect(beforeScript.transitions).toBe(0);
  expect(requested.filter((p) => /evening/i.test(p))).toEqual([]);

  await slow.mark();
  await slow.run();
  expect(await slow.become()).toEqual({ gone: [], moved: [], fresh: [] });
  expect(slow.reader.mistakes).toEqual([]);
});

test.describe("chosen language and folded bar on a wide window", () => {
  test.use({ viewport: DESK });
  test("shows German words and a folded bar before scripts, keeps early typing, and nothing shifts", async ({
    page,
    slow,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("quickdraw-ui:kept-dinner:language", JSON.stringify("de"));
        localStorage.setItem("quickdraw-ui:kept-dinner:isFolded", "true");
      }
    });

    await slow.open("/");
    await expect(page).toHaveTitle("Gerichte");
    await expect(slow.reader.title("Was essen wir heute?")).toBeVisible();
    await expect(page.getByText("Folded", { exact: true })).toBeVisible();
    const sideWidth = await page
      .getByText("Folded", { exact: true })
      .evaluate((el) => el.closest(".b1")?.getBoundingClientRect().width ?? 0);
    expect(sideWidth).toBeLessThan(120);

    await slow.mark();
    await slow.run();
    expect(await slow.become()).toEqual({ gone: [], moved: [], fresh: [] });

    // Early typing before scripts on a reload with kept choices still replays cleanly.
    await slow.open("/");
    const search = page.getByRole("textbox", { name: "Gericht suchen" });
    await search.pressSequentially("24");
    await slow.run();
    await expect(search).toHaveValue("24");
    await expect(page.getByText("Suppe 24", { exact: true })).toBeVisible();
    expect(slow.reader.mistakes).toEqual([]);
  });
});

test("runtime choices sweep in, remove defaults from storage, sync across tabs, and survive forbidden storage", async ({
  context,
  page,
  site,
  slow,
}) => {
  await slow.open("/");
  await slow.run();

  await page.getByRole("button", { name: "Evening", exact: true }).click();
  await quiet(page);
  expect(
    await page.evaluate(() => [
      localStorage.getItem("quickdraw-ui:kept-dinner:look"),
      document.documentElement.style.colorScheme,
    ]),
  ).toEqual(['"evening"', "dark"]);

  // Choosing the default or signing out removes keys rather than storing `"en"` or `"false"`.
  await page.getByRole("button", { name: "Deutsch", exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem("quickdraw-ui:kept-dinner:language"))).toBe(
    '"de"',
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await quiet(page);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith("quickdraw-ui:")),
    ),
  ).toEqual([]);

  // Another tab changing a kept choice transitions this open tab automatically.
  const other = await context.newPage();
  await other.goto(site.address);
  await expect(other.locator("canvas").first()).toBeVisible();
  await other.getByRole("button", { name: "Deutsch", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Was essen wir heute?" })).toBeVisible();
  await other.close();

  // A browser that throws SecurityError on `localStorage` still opens and switches looks cleanly.
  const locked = await context.newPage();
  const lockedErrors: string[] = [];
  locked.on("pageerror", (err) => lockedErrors.push(err.message));
  await locked.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await locked.goto(site.address);
  await expect(locked.locator("canvas").first()).toBeVisible();
  await locked.getByRole("button", { name: "Evening", exact: true }).click();
  await quiet(locked);
  expect(await locked.evaluate(() => document.documentElement.style.colorScheme)).toBe("dark");
  expect(lockedErrors).toEqual([]);
  await locked.close();
});
