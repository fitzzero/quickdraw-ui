// For tests only: an app in a folder of its own, outside of this repository. It has the package as npm links one from the same computer.
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

type Files = Readonly<Record<string, string>>;

export class App {
  readonly folder = realpathSync(mkdtempSync(join(tmpdir(), "an-app-")));

  constructor(files: Files) {
    this.link("node_modules/@fitzzero/quickdraw-ui", resolve("."));
    Object.entries(files).forEach(([file, text]) => this.write(file, text));
  }
  link(file: string, to: string): void {
    mkdirSync(dirname(join(this.folder, file)), { recursive: true });
    symlinkSync(to, join(this.folder, file));
  }
  write(file: string, text: string | Uint8Array): void {
    mkdirSync(dirname(join(this.folder, file)), { recursive: true });
    writeFileSync(join(this.folder, file), text);
  }
  read(file: string): string {
    return readFileSync(join(this.folder, file), "utf8");
  }
  /** Writes this file with other words in it. */
  change(file: string, from: string, to: string): void {
    const text = this.read(file);
    if (!text.includes(from)) {
      throw new Error(`${file} doesn't say ${from}`);
    }
    this.write(
      file,
      text.replace(from, () => to),
    );
  }
  remove(file: string): void {
    rmSync(join(this.folder, file), { recursive: true });
  }
  end(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }
}

const page = (
  tab: string,
  more = "",
): string => `import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import Drawing from "./drawing";
${more}
const page: Page = { tab: "${tab}", show: () => fill(Drawing, "Page", { Says: "${tab}" }) };
export default page;
`;
/** An app with three pages, each in a file of its own. */
export const SEVERAL: Files = {
  "package.json": `{ "private": true, "type": "module" }`,
  "src/drawing.ts": `import { drawing, screen, title } from "@fitzzero/quickdraw-ui/draw";
export default drawing({ Page: screen({ Says: title("Hello").example }) });
`,
  "src/app.ts": `import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { pages } from "@fitzzero/quickdraw-ui/web/pages";
export const app = pages(
  { "/": () => import("./home"), "/dish/new": () => import("./home"), "/dish/[id]": () => import("./dish") },
  { nowhere: () => import("./nowhere"), skin: withoutNames(bones) },
);
`,
  "src/home.ts": page("Dishes"),
  "src/dish.ts": page("A dish"),
  "src/nowhere.ts": page("Not found"),
};
