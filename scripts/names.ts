// Writes the list of all names that an app can import into docs/names.md. Each of them is a promise, so whoever has made a new
// one or taken one away first thinks about it, and then says yes with this: bun run names
import { readFileSync, writeFileSync } from "node:fs";
import { changesIn, namesNow, namesOn, PAGE, withNames } from "./names/doors";

const page = readFileSync(PAGE, "utf8");
const names = namesNow();
writeFileSync(PAGE, withNames(page, names));
console.log([...changesIn(namesOn(page), names), `${PAGE} has ${names.length} names.`].join("\n"));
