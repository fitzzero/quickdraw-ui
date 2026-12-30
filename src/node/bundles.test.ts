import * as esbuild from "esbuild";
import { expect, it, type TestContext, vi } from "vitest";
import { Bundles, type Made, withLately } from "#node/bundles";
import { lineFor, MAIN } from "#node/esbuild";
import { App, SEVERAL } from "#node/fixture";
import { valuesOf } from "#node/found";

vi.setConfig({ testTimeout: 60_000 });

const main = `import { app } from "./src/app.ts";\napp.play(document.body);`;
/** An app with these files, and all that is made of it. */
function newApp({ onTestFinished }: TestContext, files = SEVERAL, environment = {}) {
  const app = new App(files);
  const bundles = new Bundles(
    esbuild,
    app.folder,
    { begins: [MAIN], main },
    valuesOf(environment, "development"),
  );
  onTestFinished(async () => {
    await bundles.close();
    app.end();
  });
  /** The mistake, in one line. */
  const mistake = (): Promise<string> =>
    bundles.make().then(
      () => "",
      (error: unknown) => lineFor(error, "?"),
    );
  return { app, bundles, mistake };
}
/** Which of these begin with another address by now. */
const others = (one: Made, other: Made): readonly string[] =>
  [...other.own.at].flatMap(([file, address]) => (one.own.at.get(file) === address ? [] : file));
const codeAt = ({ own }: Made, file: string): string => {
  const text = (address: string): string => new TextDecoder().decode(own.files.get(address));
  const first = text(own.at.get(file) ?? "");
  // Each file is an entry, and what others import of it stands in a file of its own.
  return [first, ...Array.from(first.matchAll(/from "([^"]+)"/g), ([, at = ""]) => text(at))].join(
    "\n",
  );
};

it.concurrent("after a change, only that file has another name, and whatever imports it", async (test) => {
  const { app, bundles } = newApp(test);
  const first = await bundles.make();
  expect([...first.own.at.keys()].sort()).toEqual([
    MAIN,
    ...["app", "dish", "drawing", "home", "nowhere"].map((name) => `src/${name}.ts`),
  ]);
  app.change("src/dish.ts", "A dish", "One dish");
  const second = await bundles.make();
  expect(others(first, second)).toEqual(["src/dish.ts"]);
  // It's the very same code of all packages, so a browser has it already.
  expect([...second.packages.at]).toEqual([...first.packages.at]);
  app.change("src/drawing.ts", "Hello", "Good day");
  const third = await bundles.make();
  // The app only says how the code of its pages comes, and never where that is.
  expect([...others(second, third)].sort()).toEqual(
    ["dish", "drawing", "home", "nowhere"].map((name) => `src/${name}.ts`),
  );
  app.change("src/dish.ts", "One dish", "A dish");
  app.change("src/drawing.ts", "Good day", "Hello");
  expect(others(first, await bundles.make())).toEqual([]);
  app.change("src/app.ts", "/dish/[id]", "/meal/[id]");
  expect([...others(first, await bundles.make())].sort()).toEqual([MAIN, "src/app.ts"]);
});
it.concurrent("each address that stands in the code is there, but for what comes later", async (test) => {
  const { bundles } = newApp(test);
  const made = await bundles.make();
  const files = new Map([...made.own.files, ...made.packages.files]);
  const text = new TextDecoder();
  const all = [...files].filter(([address]) => address.endsWith(".js"));
  const asked = all.flatMap(([, contents]) =>
    Array.from(
      text.decode(contents).matchAll(/^(?:import|export|\} from).*?"(\/[^"]+)";$/gm),
      ([, address]) => address,
    ),
  );
  expect(asked.length).toBeGreaterThan(20);
  expect(asked.filter((address = "") => !files.has(address))).toEqual([]);
  expect(withLately(codeAt(made, "src/app.ts"))).toContain(`lately("later:src/dish.ts")`);
});
it("a remark in an import() doesn't hide what comes later", () => {
  const code = `a = import("later:src/a.ts"); b = import(\n  /* webpackIgnore: true */\n  "later:src/b.ts"\n);`;
  const lately = withLately(code);
  expect(lately.match(/lately/g)).toHaveLength(2);
  expect(lately).toHaveLength(code.length);
  expect(withLately(`import("/assets/a.js"); import x from "later:x"`)).not.toContain("lately");
});
it.concurrent("a file with another name, and one that is gone", async (test) => {
  const { app, bundles, mistake } = newApp(test);
  await bundles.make();
  const dish = app.read("src/dish.ts");
  app.remove("src/dish.ts");
  expect(await mistake()).toMatch(/^src\/app\.ts:4: Could not resolve "\.\/dish"/);
  app.write("src/meal.ts", dish);
  app.change("src/app.ts", "./dish", "./meal");
  const made = await bundles.make();
  expect([...made.own.at.keys()]).toContain("src/meal.ts");
  expect([...made.own.at.keys()]).not.toContain("src/dish.ts");
  // Nobody asks for it any more, so nobody hears of a mistake in it.
  app.write("src/other.ts", dish);
  app.change("src/app.ts", "./meal", "./other");
  app.write("src/meal.ts", "export default {");
  expect([...(await bundles.make()).own.at.keys()]).toContain("src/other.ts");
});
it.concurrent("a mistake says the file and the line, and it's fine again when that is gone", async (test) => {
  const { app, bundles, mistake } = newApp(test);
  const first = await bundles.make();
  const before = app.read("src/home.ts");
  app.write("src/home.ts", `${before}const x = (;\n`);
  expect(await mistake()).toMatch(/^src\/home\.ts:7: Unexpected ";"/);
  app.write("src/home.ts", before);
  expect(others(first, await bundles.make())).toEqual([]);
});
it.concurrent("a package that isn't there, and once somebody has installed it", async (test) => {
  const { app, bundles, mistake } = newApp(test);
  await bundles.make();
  app.write("src/dish.ts", `import { cut } from "knives";\ncut();\n${app.read("src/dish.ts")}`);
  expect(await mistake()).toMatch(/^src\/dish\.ts:1: Could not resolve "knives"/);
  app.write("node_modules/knives/package.json", `{ "type": "module", "exports": "./index.js" }`);
  app.write("node_modules/knives/index.js", "export const cut = () => {};");
  expect((await bundles.make()).packages.at.get("knives")).toMatch(/^\/assets\/packages\/knives-/);
});
it.concurrent("two packages whose names begin alike each have their own code", async (test) => {
  const { app, bundles } = newApp(test);
  for (const name of ["knife", "knife-dom", "@kitchen/knife"]) {
    app.write(`node_modules/${name}/package.json`, `{ "type": "module", "main": "index.js" }`);
    app.write(`node_modules/${name}/index.js`, `export default "${name}";`);
  }
  app.write(
    "src/dish.ts",
    `import a from "knife";\nimport b from "knife-dom";\nimport c from "@kitchen/knife";\nconsole.log(a, b, c);\n${app.read("src/dish.ts")}`,
  );
  const { packages } = await bundles.make();
  const says = (name: string): string =>
    new TextDecoder().decode(packages.files.get(packages.at.get(name) ?? ""));
  for (const name of ["knife", "knife-dom", "@kitchen/knife"]) {
    expect(says(name)).toContain(`= "${name}"`);
  }
});
it.concurrent("a package that isn't written as a module gives all of its names", async (test) => {
  const { app, bundles } = newApp(test);
  await bundles.make();
  app.write("node_modules/old/package.json", `{ "main": "index.js" }`);
  app.write("node_modules/old/index.js", `exports.cut = () => "all cut";`);
  const dish = app.read("src/dish.ts");
  app.write("src/dish.ts", `import { cut } from "old";\nconsole.log(cut());\n${dish}`);
  const made = await bundles.make();
  // It's in the same build as whoever imports it, so esbuild knows what `cut` is.
  expect(codeAt(made, "src/dish.ts")).not.toMatch(/from "[^"]*old/);
  const all = [...made.own.files.values()].map((one) => new TextDecoder().decode(one));
  expect(
    all.filter((text) => text.includes(`"all cut"`) && text.includes("exports.cut")),
  ).not.toEqual([]);
  const address = [...made.own.files.keys()].find((one) => one.includes("node_modules"));
  expect(address).toBeUndefined();
  // Without it, everything goes on.
  app.write("src/dish.ts", dish);
  expect(codeAt(await bundles.make(), "src/dish.ts")).not.toContain("cut");
});
it.concurrent("a name from `paths` leads to a file of the app, although it looks like a package", async (test) => {
  const { app, bundles } = newApp(test, {
    ...SEVERAL,
    "tsconfig.json": `{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }`,
  });
  app.change("src/dish.ts", "./drawing", "@/drawing");
  app.change("src/app.ts", "./home", "@/home");
  const { own, packages } = await bundles.make();
  expect([...own.at.keys()]).toEqual(expect.arrayContaining(["src/drawing.ts", "src/home.ts"]));
  expect([...packages.at.keys()].filter((name) => name.startsWith("@/"))).toEqual([]);
});
it.concurrent("a part of the same repository is a package, and somebody can change that as well", async (test) => {
  const { app, bundles } = newApp(test);
  const shared = new App({
    "package.json": `{ "type": "module", "exports": "./index.ts" }`,
    "index.ts": `export const word: string = "one";`,
  });
  test.onTestFinished(() => shared.end());
  app.link("node_modules/shared", shared.folder);
  app.write(
    "src/dish.ts",
    `import { word } from "shared";\nconsole.log(word);\n${app.read("src/dish.ts")}`,
  );
  const first = await bundles.make();
  expect(
    first.packages.inputs.filter((file) => file.endsWith("index.ts") && file.includes("an-app-")),
  ).toHaveLength(1);
  shared.change("index.ts", `"one"`, `"two"`);
  // Nobody looks into a package without a reason.
  expect(others(first, await bundles.make())).toEqual([]);
  bundles.forget();
  expect(others(first, await bundles.make())).toEqual(["src/dish.ts"]);
});
it.concurrent("whatever else code can import comes later as well, and a picture is an address", async (test) => {
  const { app, bundles, mistake } = newApp(test);
  app.write("src/dishes.json", `[{ "name": "Soup" }]`);
  app.write("src/dot.svg", "<svg />");
  const dish = app.read("src/dish.ts");
  app.write(
    "src/dish.ts",
    `import dot from "./dot.svg";\nexport const more = [dot, () => import("./dishes.json")];\n${dish}`,
  );
  const made = await bundles.make();
  expect(made.own.at.get("src/dishes.json")).toMatch(/^\/assets\/src\/dishes-\w+\.js$/);
  const [picture = ""] = [...made.own.files.keys()].filter((address) => address.endsWith(".svg"));
  expect(picture).toMatch(/^\/assets\/dot-\w+\.svg$/);
  expect(codeAt(made, "src/dish.ts")).toContain(`"${picture}"`);
  app.write("src/dish.css", "p { color: red }");
  app.write("src/dish.ts", `import "./dish.css";\n${dish}`);
  expect(await mistake()).toBe(
    "src/dish.ts:1: Code can't import a style sheet: name it in an HTML file",
  );
});
it.concurrent("the code gets the values that are open to everybody, and no other", async (test) => {
  const says = `[process.env.PUBLIC_API, process.env["PUBLIC_API"], process.env.SECRET, process.env.NODE_ENV]`;
  const { app, bundles } = newApp(test, SEVERAL, {
    PUBLIC_API: "https://api.test",
    SECRET: "a secret",
  });
  app.write("src/dish.ts", `export const all = ${says};\n${app.read("src/dish.ts")}`);
  const made = await bundles.make();
  const all = [...made.own.files.values()].map((one) => new TextDecoder().decode(one)).join("\n");
  expect(all).toMatch(
    /\["https:\/\/api\.test", "https:\/\/api\.test", \w+\.SECRET, "development"\]/,
  );
  expect(all).not.toContain("a secret");
});
