// The code of a part, as its page in the docs has it. So people, agents and this page read one and the same.
import page from "../../docs/parts.md";
import type { Part } from "./parts";

export interface File {
  readonly id: string;
  readonly words: string;
}
/** All code below a heading, block by block. */
function codeBelow(heading: string): readonly string[] {
  const [, after = ""] = page.split(`\n## ${heading}\n`);
  const [own = ""] = after.split("\n## ");
  return [...own.matchAll(/^```\w*\n([\s\S]*?)^```$/gm)].map(([, code = ""]) => code);
}
/** What one takes of a part: what's drawn, the code behind it, and what stands in for a server where it asks one. */
export function filesOn({ title }: Part): readonly File[] {
  const [drawing = "", app = ""] = codeBelow(title);
  const [server = ""] = app.includes('"../server"') ? codeBelow("A server to begin with") : [];
  const files = { "drawing.ts": drawing, "app.ts": app, "../server.ts": server };
  return Object.entries(files).flatMap(([id, words]) => (words === "" ? [] : [{ id, words }]));
}
