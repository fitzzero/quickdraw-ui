// Says what is still wrong with a look in garden/, and takes pictures of it: bun run look office
// First what the compiler says, and then what a browser sees. Without a name, it does that for all of them.
import { mkdirSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { type BrowserContext, chromium, type Page } from "playwright";
import { checksOf, inWindows, LOOKS, momentsOf, openLook, wrongAt } from "../browser/looks";
import { Compiler, type Said } from "./compiler";

const PICTURES = "test-results/looks";
/** The engine's painter in software, as in the tests. But shadows of the HTML are ten times quicker without it. */
const CHROME = [
  ...["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  "--disable-gpu-rasterization",
];
const asked = process.argv.slice(2).map((name) => name.replace(/^garden\/|\.ts$/g, ""));
const names = asked.length > 0 ? asked : LOOKS;

/** A sentence of ours stands in quotes in what the compiler says. Of anything else, the first line is enough. */
function plainly(says: string): string {
  const [, own] = /Property '"(.+?)"' is missing in type/.exec(says) ?? [];
  // About some words it has a sentence itself, and that only names a type.
  const [, word] = /'(\w+)' does not exist in type '(?:Box|Own|Whole)Look<Paint>'/.exec(says) ?? [];
  const why = /^(?:font|size|weight|track|caps)$/.test(word ?? "")
    ? "it's about letters, so it belongs into words"
    : "a look has no such word, because it can't touch the bones";
  if (word === "pressed") {
    return "pressed: in a look, that is press: { fill: … }, or on: { fill: … } for a switch that is on";
  }
  return own ?? (word === undefined ? (says.split("\n")[0] as string) : `${word}: ${why}`);
}
/** With a digit too many or too few, a color is another one. The compiler only sees that it's a number. */
const miscounted = (code: string): readonly Said[] =>
  [...code.matchAll(/\b0x([\da-f]+)\b/gi)]
    .filter(([, digits = ""]) => digits.length !== 8)
    .map(({ 0: color, index }) => ({
      line: code.slice(0, index).split("\n").length,
      says: `${color} has ${color.length - 2} digits, and a color has 8: 0xRRGGBBAA`,
    }));
function compile(name: string): readonly string[] {
  const file = `garden/${name}.ts`;
  if (!LOOKS.includes(name)) {
    return [`${file}: there is no such file`];
  }
  const code = readFileSync(file, "utf8");
  const said = [...new Compiler(file).check(code), ...miscounted(code)];
  return said.map(({ line, says }) => `${file}:${line}: ${plainly(says)}`);
}

/** The garden, built once and without any server. Gives the browser what it asks for. */
async function newGarden(): Promise<(context: BrowserContext) => Promise<void>> {
  const { outputFiles } = await build({
    ...{ entryPoints: ["demo/garden/main.ts"], bundle: true, write: false, logLevel: "error" },
  });
  const fileOf = (name: string): string => readFileSync(`demo/garden/${name}`, "utf8");
  const page = { body: fileOf("index.html"), contentType: "text/html" };
  const files = [
    { end: ".js", body: outputFiles[0]?.text ?? "", contentType: "text/javascript" },
    { end: "/logo.svg", body: fileOf("logo.svg"), contentType: "image/svg+xml" },
  ];
  return async (context) => {
    await context.route("**/*", (route) => {
      const { body, contentType } =
        files.find(({ end }) => route.request().url().endsWith(end)) ?? page;
      return route.fulfill({ body, contentType });
    });
  };
}

async function check(): Promise<readonly string[]> {
  const [serve, browser] = await Promise.all([newGarden(), chromium.launch({ args: CHROME })]);
  const open = async (): Promise<Page> => {
    const context = await browser.newContext({ baseURL: "http://localhost", locale: "en-US" });
    await serve(context);
    return context.newPage();
  };
  const wrong: string[] = [];
  for (const name of names) {
    const found = await wrongAt(open, Object.values(checksOf(name)).flat());
    wrong.push(...found.map((one) => `garden/${name}.ts: ${one}`));
  }
  mkdirSync(PICTURES, { recursive: true });
  const all = names.flatMap((name) => [...momentsOf(name, "light"), ...momentsOf(name, "dark")]);
  const shown = all.filter(({ moment }) => SHOWN.has(moment.name));
  const pictures = await inWindows(open, shown, async (page, one) => {
    const { look, light, moment } = one;
    const path = `${PICTURES}/${[look, moment.on, light, moment.name].join("-").replaceAll(" ", "-")}.png`;
    await openLook(page, one, false);
    await page.screenshot({ path });
    return path;
  });
  await browser.close();
  console.log(`Pictures:\n${pictures.join("\n")}\n`);
  return wrong;
}
/** These show most of it. */
const SHOWN = new Set(["the page", "a name in the dialog"]);

const refused = names.flatMap(compile);
const wrong = refused.length > 0 ? refused : await check();
const all = wrong.map((one) => `- ${one}`).join("\n");
console.log(wrong.length === 0 ? "Everything holds." : `${wrong.length} to put right:\n${all}`);
process.exitCode = wrong.length === 0 ? 0 : 1;
