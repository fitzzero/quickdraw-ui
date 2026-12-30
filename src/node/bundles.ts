// What `quickdraw-ui dev` makes of an app's code, all in memory. Each file of the app stays one of its own, and its name says what is in
// it and in all that it imports. So a page that is open only takes in what is another one, and shares all the rest with what it has.
// Packages are most of the code and hardly ever change, so they are bundled apart.
import { createHash } from "node:crypto";
import { relative, resolve } from "node:path";
import type {
  BuildContext,
  BuildOptions,
  Metafile,
  OnResolveArgs,
  OnResolveResult,
  Plugin,
} from "esbuild";
import { type Core, coreIn } from "#node/core";
import { about, DEVELOPS, type Esbuild, MAIN, nameOf, OPTIONS, type Values } from "#node/esbuild";
import { MADE_IN } from "#node/found";

/** What stands in the place of the address of code that comes later. The page knows where that is by now (src/web/develop/changes.ts). */
const LATER = "later:";
/** It's only the name of a folder: nothing gets written. */
const FOLDER = "made";
const SETTINGS = {
  ...OPTIONS,
  splitting: true,
  sourcemap: "linked",
  outdir: FOLDER,
  entryNames: `${MADE_IN}/[dir]/[name]-[hash]`,
  chunkNames: `${MADE_IN}/[hash]`,
  conditions: DEVELOPS,
} satisfies BuildOptions;
type Context = BuildContext<{ write: false; metafile: true }>;

export interface Bundled {
  /** What is at each address. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** The address of what begins with this file, or with this package. */
  readonly at: ReadonlyMap<string, string>;
  /** All that it's made of, by the paths from the app's folder. */
  readonly inputs: readonly string[];
}
export interface Made {
  readonly own: Bundled;
  readonly packages: Bundled;
}
const isCode = (file: string): boolean => /\.[cm]?[jt]sx?$/.test(file);
/** A name for all of this together. Something else has another one. */
export const nameFor = (...all: readonly string[]): string =>
  createHash("sha256").update(all.join("\n")).digest("hex").slice(0, 12);
/** A browser would ask for the address that stands there. So a function of the page takes its place, which knows the one by now. */
export const withLately = (code: string): string =>
  code.replaceAll(
    // Both words are as long, so every place in the source map stays right.
    /\bimport(\((?:\s|\/\*[\s\S]*?\*\/)*"later:)/g,
    (_, rest: string) => `lately${rest}`,
  );

/** The files of the app that belong to one build. */
interface Met {
  readonly files: Set<string>;
  /** Names of packages. */
  readonly packages: Set<string>;
}
const nobody = (): Met => ({ files: new Set(), packages: new Set() });

export class Bundles {
  private readonly esbuild: Esbuild;
  private readonly folder: string;
  private readonly values: Values;
  /** What a page begins with, and the code of `MAIN`. */
  private readonly begins: readonly string[];
  private readonly main: string;
  /**
   * All of the app's own files, and the packages that these need. Each of these files is an entry, so none of them gets into the same
   * file as another one.
   */
  private known = nobody();
  private met = nobody();
  private own: { readonly has: string; readonly its: Context } | undefined;
  private apart:
    | { readonly has: string; readonly version: number; readonly bundled: Bundled }
    | undefined;
  /** What quickdraw-core says about the app's contracts. */
  private core: Core | undefined;
  /** Whether each package can be one of its own. */
  private isApart = true;
  private version = 0;

  constructor(
    esbuild: Esbuild,
    folder: string,
    { begins, main }: { readonly begins: readonly string[]; readonly main: string },
    values: Values,
  ) {
    [this.esbuild, this.folder, this.values] = [esbuild, folder, values];
    [this.begins, this.main] = [begins, main];
  }
  /** Something in a package is another one: a folder that somebody has linked, or a part of the same repository. */
  forget(): void {
    this.version += 1;
  }

  private bundledFrom(
    files: readonly { readonly path: string; readonly contents: Uint8Array }[],
    { outputs, inputs }: Metafile,
  ): Bundled {
    const home = resolve(this.folder, FOLDER);
    const addressOf = (path: string): string =>
      `/${relative(home, resolve(this.folder, path)).replaceAll("\\", "/")}`;
    return {
      files: new Map(files.map(({ path, contents }) => [addressOf(path), contents])),
      at: new Map(
        Object.entries(outputs).flatMap(([path, { entryPoint }]) =>
          entryPoint === undefined ? [] : [[nameOf(entryPoint), addressOf(path)] as const],
        ),
      ),
      inputs: Object.keys(inputs),
    };
  }
  private entry(file: string): string | { readonly in: string; readonly out: string } {
    return file === MAIN ? { in: file, out: "app/main" } : `./${file}`;
  }
  /**
   * Says for whatever the app's own code imports whether that's a file of the app, a package, or code that only comes later. When `isLook`,
   * it goes after that as well, because it only looks what there is.
   */
  private edges(isLook: boolean): Plugin {
    return {
      name: "edges",
      setup: (build) => {
        const ask = async (asked: OnResolveArgs): Promise<OnResolveResult | undefined> => {
          const { path, kind, importer, namespace, resolveDir } = asked;
          const found = await build.resolve(path, {
            ...{ kind, importer, namespace, resolveDir, pluginData: LATER },
          });
          if (found.errors.length > 0) {
            // So the line says which file asks for it.
            return { errors: found.errors };
          }
          const file = relative(this.folder, found.path).replaceAll("\\", "/");
          // A name from `paths` in tsconfig.json also begins like a package, and leads to a file of the app.
          const isOwn =
            !/(?:^|\/)node_modules\//.test(file) && (/^[./#]/.test(path) || !file.startsWith(".."));
          if (!isOwn) {
            this.met.packages.add(path);
            const address = this.apart?.bundled.at.get(path) ?? path;
            return isLook || this.isApart ? { path: address, external: true } : undefined;
          }
          const isLater = kind === "dynamic-import";
          if (isLater || isCode(file)) {
            this.met.files.add(file);
          }
          return isLater && !isLook
            ? { path: LATER + file, external: true }
            : { path: found.path, sideEffects: found.sideEffects };
        };
        build.onResolve({ filter: /./ }, (asked) => {
          const { path, kind, importer, namespace, pluginData } = asked;
          const isAsked = pluginData === LATER || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(path);
          // What stands in a style sheet belongs to that. And whatever a package imports is its own matter.
          const isImport = /^(?:import-statement|dynamic-import|require)/.test(kind);
          const file = relative(this.folder, importer).replaceAll("\\", "/");
          const isOurs = namespace !== "file" || this.met.files.has(file);
          return isAsked || !isImport || !isOurs ? undefined : ask(asked);
        });
      },
    };
  }
  private plugins(isLook: boolean): Plugin[] {
    const { forContracts } = this.core ?? {};
    const contracts = forContracts ? [forContracts] : [];
    return [about(this.folder, this.main), ...contracts, this.edges(isLook)];
  }

  private async packages(): Promise<Bundled> {
    const [names, { version }] = [[...this.known.packages].sort(), this];
    const has = names.join("\n");
    if (this.apart?.has !== has || this.apart.version !== version) {
      const { outputFiles, metafile } = await this.esbuild.build({
        ...{ ...SETTINGS, define: this.values, absWorkingDir: this.folder },
        entryPoints: names.map((name) => ({ in: name, out: `packages/${name}` })),
      });
      const { files, inputs } = this.bundledFrom(outputFiles, metafile);
      // For esbuild, each of them begins with a file. The app asks for it by its name.
      const byName = names.flatMap((name) => {
        const start = `/${MADE_IN}/packages/${name}-`;
        const its = [...files.keys()].find(
          (address) =>
            address.startsWith(start) && /^[A-Z0-9]{8}\.js$/.test(address.slice(start.length)),
        );
        return its === undefined ? [] : [[name, its] as const];
      });
      this.isApart = !needsImporter(metafile, outputFiles);
      this.apart = { has, version, bundled: { files, at: new Map(byName), inputs } };
    }
    return this.apart.bundled;
  }
  private async mine(): Promise<Bundled> {
    const has = [...this.known.files, "", ...(this.core?.contracts ?? [])].join("\n");
    if (this.own?.has !== has) {
      await this.own?.its.dispose();
      const its = await this.esbuild.context({
        ...{ ...SETTINGS, define: this.values, absWorkingDir: this.folder, outbase: "." },
        ...{ entryPoints: [...this.known.files].map((file) => this.entry(file)) },
        plugins: this.plugins(false),
      });
      this.own = { has, its };
    }
    this.met = { files: new Set(this.known.files), packages: new Set(this.known.packages) };
    const { outputFiles, metafile } = await this.own.its.rebuild();
    return this.bundledFrom(outputFiles, metafile);
  }
  /** Which files and packages belong to the app right now. That's one build without a result, and it throws when there's a mistake. */
  private async look(): Promise<void> {
    this.met = { files: new Set(this.begins), packages: new Set() };
    await this.esbuild.build({
      ...{ ...SETTINGS, define: this.values, absWorkingDir: this.folder, outbase: "." },
      ...{ sourcemap: false, splitting: false, plugins: this.plugins(true) },
      ...{ entryPoints: this.begins.map((file) => this.entry(file)) },
    });
    this.known = this.met;
  }
  /** Nothing, when something belongs to it that it hasn't known. */
  private async tries(): Promise<Made | undefined> {
    const { known } = this;
    const packages = await this.packages();
    const own = await this.mine();
    const isKnown =
      this.met.files.size === known.files.size && this.met.packages.size === known.packages.size;
    return isKnown ? { own, packages } : undefined;
  }
  /** All of the app as its files are now. It throws when there's a mistake in one. */
  async make(): Promise<Made> {
    this.core = await coreIn(this.folder);
    // Mostly, the same files belong to it as before. When it goes wrong, the mistake can be in a file that nobody asks for any more, or
    // that isn't there any more, as can a package. So then it looks again which ones belong to it.
    let made = this.known.files.size > 0 ? await this.tries().catch(() => undefined) : undefined;
    while (!made) {
      await this.look();
      made = await this.tries();
    }
    return made;
  }
  async close(): Promise<void> {
    await this.own?.its.dispose();
  }
}

/**
 * A package that isn't written as a module only says in its code which names it has. esbuild finds them where somebody imports them, and
 * not in a bundle of its own. So then all packages come into the same build as the app. That takes a bit longer.
 */
function needsImporter(
  { inputs, outputs }: Metafile,
  files: readonly { readonly text: string }[],
): boolean {
  const begins = Object.values(outputs).flatMap(({ entryPoint = "" }) => inputs[entryPoint] ?? []);
  return (
    begins.some(({ format }) => format === "cjs") ||
    files.some(({ text }) => text.includes("__reExport("))
  );
}
