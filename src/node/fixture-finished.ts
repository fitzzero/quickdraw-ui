// For tests only: an app, and the files that a build makes of it.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import * as esbuild from "esbuild";
import { type Built, buildApp } from "#node/build";
import { linesFor } from "#node/esbuild";
import { App } from "#node/fixture";

export class Finished extends App {
  build(environment: Readonly<Record<string, string>> = {}): Promise<Built> {
    return buildApp({ esbuild, folder: this.folder, environment });
  }
  /** All that is wrong with it, a line for each. */
  mistakes(): Promise<readonly string[]> {
    return this.build().then(
      () => [],
      (error: unknown) => linesFor(error, "quickdraw-ui"),
    );
  }
  /** All files in there, by their paths. */
  made(): readonly string[] {
    const home = join(this.folder, "dist");
    return readdirSync(home, { recursive: true, encoding: "utf8" })
      .map((path) => path.replaceAll("\\", "/"))
      .filter((path) => statSync(join(home, path)).isFile())
      .sort();
  }
  text(file: string): string {
    return this.read(`dist/${file}`);
  }
  /** What stands in the browser's tab before any script runs. */
  titleOf(html: string): string | undefined {
    return /<title[^>]*>(.*?)<\/title>/.exec(this.text(html))?.[1];
  }
  /** All that one sees and hears of a page before any script runs. */
  shownBy(html: string): string {
    const [, shown = ""] = /<div id="app"[^>]*>([\s\S]*)<\/div>\n/.exec(this.text(html)) ?? [];
    return shown.replaceAll(/<[^>]*>/g, "").trim();
  }
  /** What a page asks for, and in which kind of element. */
  askedBy(html: string): readonly string[] {
    return Array.from(
      this.text(html).matchAll(/<(script|link)\b[^>]*?\s(?:src|href)="(\/[^"]*)"/g),
      ([, tag, address]) => `${tag} ${address}`,
    );
  }
}
