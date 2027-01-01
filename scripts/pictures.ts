// Makes the film and the pictures that the README and the pages in docs/ show: bun run pictures
// Each comes from what stands there or in demo/, so nobody draws one by hand, and they can be made anew for each release.
// With names, it only makes those: bun run pictures states film
import { chromium } from "playwright";
import { depthStills } from "./pictures/depth";
import { film } from "./pictures/film";
import {
  boardStill,
  labStill,
  nightStill,
  partStill,
  STILLS,
  still,
  twoStill,
  walkStill,
} from "./pictures/stills";

const FOLDER = "docs/pictures";
/** The engine's painter in software, as in the tests. */
const CHROME = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

const browser = await chromium.launch({ args: CHROME });
const all = new Map([
  ...STILLS.map((one) => [one.name, () => still(browser, one, FOLDER)] as const),
  ["board", () => boardStill(browser, FOLDER)] as const,
  ["lab", () => labStill(browser, FOLDER)] as const,
  ["night", () => nightStill(browser, FOLDER)] as const,
  ["looks-of-a-part", () => partStill(browser, FOLDER)] as const,
  ["in-two-states", () => twoStill(browser, FOLDER)] as const,
  ["walk", () => walkStill(browser, FOLDER)] as const,
  ...depthStills.map(([name, make]) => [name, () => make(browser, FOLDER)] as const),
  ["film", () => film(browser, FOLDER)] as const,
]);
try {
  const asked = process.argv.slice(2);
  const names = asked.length > 0 ? asked : [...all.keys()];
  const unknown = names.filter((name) => !all.has(name));
  if (unknown.length > 0) {
    throw new Error(`There is no ${unknown.join(", ")}, only ${[...all.keys()].join(", ")}.`);
  }
  await Promise.all(names.map((name) => all.get(name)?.()));
} finally {
  await browser.close();
}
