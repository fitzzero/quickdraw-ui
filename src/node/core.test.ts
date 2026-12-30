// What an app with quickdraw-core gets by itself. That package isn't in here, so a small one stands in for it, with the same door. Somebody
// has tried 5.5.1 by hand: a page with a contract needs 68.8 KB with its plugin, and 158.5 KB without it.
import { join } from "node:path";
import * as esbuild from "esbuild";
import { expect, it, type TestContext, vi } from "vitest";
import { Bundles } from "#node/bundles";
import { contractsIn } from "#node/core";
import { MAIN } from "#node/esbuild";
import { SEVERAL } from "#node/fixture";
import { Finished } from "#node/fixture-finished";
import { valuesOf } from "#node/found";

vi.setConfig({ testTimeout: 60_000 });

const CORE = "node_modules/@fitzzero/quickdraw-core";
/** It does what the real one does, but in a few words: every schema in that folder is another one, and of the client there's only a part. */
const BUNDLER = `import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
export const forPages = {
  esbuild: ({ contracts } = {}) => ({
    name: "stands in",
    setup(build) {
      build.onResolve({ filter: /quickdraw-core\\/client$/ }, () => ({ path: "used", namespace: "client" }));
      build.onLoad({ filter: /./, namespace: "client" }, () => ({ contents: 'export const all = "only what is used";' }));
      if (!contracts) return;
      const { absWorkingDir } = build.initialOptions;
      const errors = existsSync(absWorkingDir + "/src/contracts") ? [] : [{ text: "no contract is in there" }];
      build.onStart(() => ({ errors }));
      build.onLoad({ filter: /\\.ts$/, namespace: "file" }, async ({ path }) => {
        const text = await readFile(path, "utf8");
        return path.startsWith(absWorkingDir + "/" + contracts)
          ? { contents: text.replaceAll(/z\\.\\w+\\(\\)/g, '"no schema"'), loader: "ts" }
          : { warnings: text.includes("defineContract") ? [{ text: "one contract is elsewhere" }] : [] };
      });
    },
  }),
};`;
const page = (begins: string, says: string): string => `${begins}
import { fill } from "@fitzzero/quickdraw-ui/draw";
import Drawing from "./drawing";
export default { tab: "A page", show: () => fill(Drawing, "Page", { Says: ${says} }) };`;
const FILES = {
  ...SEVERAL,
  [`${CORE}/package.json`]: JSON.stringify({
    type: "module",
    exports: {
      ".": "./index.js",
      "./client": "./client.js",
      "./bundler": { types: "./bundler.d.ts", import: "./bundler.js" },
      "./package.json": "./package.json",
    },
  }),
  [`${CORE}/index.js`]: "export const defineContract = (name, about) => ({ name, about });",
  [`${CORE}/client.js`]: `export const all = "all of the client";`,
  [`${CORE}/bundler.js`]: BUNDLER,
  "node_modules/zod/index.js": `export const z = { string: () => "a schema that asks" };`,
  "src/contracts/dish.ts": `import { defineContract } from "@fitzzero/quickdraw-core";
import { Name } from "./names.js";
import type { Page } from "../home";
export const dishes = defineContract("dish", { name: Name, page: null as Page | null });`,
  "src/contracts/names.ts": `import { z } from "zod";\nexport const Name = z.string();`,
  "src/home.ts": page(
    `import { all } from "@fitzzero/quickdraw-core/client";
import { dishes } from "./contracts/dish";
export type Page = string;`,
    "`${all} ${dishes.about.name}`",
  ),
  // This one checks its form, and has nothing to do with the contracts.
  "src/dish.ts": page(`import { z } from "zod";`, "z.string()"),
};
function begin({ onTestFinished }: TestContext, files: Readonly<Record<string, string>>): Finished {
  const app = new Finished(files);
  onTestFinished(() => app.end());
  return app;
}

it("the schemas of a contract are those in its file, and in what that takes from others", (test) => {
  const app = begin(test, {
    ...FILES,
    "src/meal.ts": `// defineContract( stands in a remark
import { dishes } from "./contracts/dish";`,
    "src/shop/contract.ts": `import { defineContract as make } from "@fitzzero/quickdraw-core";
export { prices } from "../prices";
import {
  Coin,
} from './coin';
export const shop = make("shop", {});`,
    ...{ "src/prices/index.ts": `export * from "./coin.js";`, "src/prices/coin.ts": "" },
    ...{ "src/shop/coin.js": "", "src/node_modules/one/contract.ts": "defineContract()" },
  });
  const home = join(app.folder, "src");
  const files = [...contractsIn(home)].map((path) => path.slice(home.length + 1)).sort();
  expect(files).toEqual([
    ...["contracts/dish.ts", "contracts/names.ts", "prices/coin.ts", "prices/index.ts"],
    ...["shop/coin.js", "shop/contract.ts"],
  ]);
  expect(contractsIn(join(app.folder, "none")).size).toBe(0);
});
it.concurrent("a finished page has no schema of a contract, and what it checks itself still works", async (test) => {
  const app = begin(test, FILES);
  const codeOf = (html: string): string =>
    app
      .askedBy(html)
      .map((one) => app.text(one.replace(/^\w+ \//, "")))
      .join("\n");
  expect((await app.build()).doubts).toEqual([]);
  expect(codeOf("index.html")).toContain("no schema");
  expect(codeOf("index.html")).toContain("only what is used");
  expect(codeOf("index.html")).not.toMatch(/a schema that asks|all of the client/);
  expect(codeOf("dish/any.html")).toContain("a schema that asks");
  // One that comes from another folder is whole, and somebody hears why their page is so large.
  app.write("shared/shop.ts", `export const defineContract = "shop";`);
  app.change("src/home.ts", "import { all }", `import "../shared/shop";\nimport { all }`);
  expect((await app.build()).doubts).toEqual([
    expect.stringContaining("one contract is elsewhere"),
  ]);
});
it.concurrent("an app without any contract, or with an older version, gets what there is", async (test) => {
  const app = begin(test, FILES);
  app.remove("src/contracts");
  app.write("src/home.ts", page(`import { all } from "@fitzzero/quickdraw-core/client";`, "all"));
  await app.build();
  const all = (): string =>
    app
      .made()
      .map((file) => app.text(file))
      .join("\n");
  expect(all()).toContain("only what is used");
  app.change(`${CORE}/package.json`, "./bundler", "./other");
  await app.build();
  expect(all()).toContain("all of the client");
});
it.concurrent("while somebody develops, a page has no schema either, also of a contract that is new", async (test) => {
  const app = begin(test, FILES);
  const main = `import { app } from "./src/app.ts";\napp.play(document.body);`;
  const bundles = new Bundles(
    esbuild,
    app.folder,
    { begins: [MAIN], main },
    valuesOf({}, "development"),
  );
  test.onTestFinished(() => bundles.close());
  const all = async (): Promise<string> => {
    const { own, packages } = await bundles.make();
    const files = [...own.files, ...packages.files].filter(([address]) => address.endsWith(".js"));
    return files.map(([, contents]) => new TextDecoder().decode(contents)).join("\n");
  };
  const code = await all();
  expect(code.match(/"no schema"/g)).toHaveLength(1);
  // Packages stay whole, because each of them is loaded once for all pages.
  expect(code).toContain("all of the client");
  // Until now, this was a page's own.
  app.write(
    "src/nowhere.ts",
    page(
      `import { z } from "zod";
import { defineContract } from "@fitzzero/quickdraw-core";`,
      `defineContract("shop", { coin: z.string() }).about.coin`,
    ),
  );
  expect((await all()).match(/"no schema"/g)).toHaveLength(2);
});
