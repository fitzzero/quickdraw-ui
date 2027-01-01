// Writes a drawing as plain data. Data has no words that could bring anything along, so the file does that itself.
import { entries, type Tree } from "#bones/tree";
import { WORDS } from "#code/write";
import { BRINGS, bringsIn } from "#engine/kits";

/**
 * A drawing as a file of JavaScript, for the build of an app: the drawing as data, and before it whatever its tables, choices and sliders
 * need. So no page has to put its drawing in order when it begins. `from` is where the file takes that from, when that's another place
 * than this package.
 */
export function writeData(
  tree: Tree,
  { from = WORDS }: { readonly from?: string | undefined } = {},
): string {
  const said = new Set<string | undefined>(entries(tree).map(({ box }) => bringsIn(box)));
  const brings = Object.entries(BRINGS).filter(([word]) => said.has(word));
  return [
    ...brings.map(([word, bring]) => `import { ${bring} } from "${from}/${word}";`),
    ...brings.map(([, bring]) => `${bring}();`),
    // As it is, with its own names and in its own order: a page that a build has written is known by exactly this text.
    `export default ${JSON.stringify(tree)};`,
    "",
  ].join("\n");
}
