// The code of a page: nobody asks for it twice. While somebody develops, develops.ts stands in the place of this file and keeps a page
// that is open, whatever becomes of its code. Which of the two it is, package.json says with the name `#code-of`. For the compiler and
// in every finished app, it's this one.
import type { Values, Way } from "#web/pages/address";
import type { Options } from "#web/pages/turns";
import type { Loose } from "#web/pages/visit";

export type Entry = Loose | (() => Promise<{ readonly default: Loose } | undefined>);
export type LookLoader = () => Promise<unknown>;

export interface Told {
  readonly ways: readonly Way<Entry>[];
  readonly options: Options;
}
export function tell(_app: object, _told: Told): void {}
export const appScope = (): string | undefined => undefined;
export const takeLookWave = (): boolean => false;
export const watchLookRenew = (_own: Values): void => {};

const LITERAL_IMPORT =
  /^\(\s*\)\s*=>\s*\(?\s*(?:import|[A-Za-z_$][\w$]*)\s*\((?:\s|\/\*[\s\S]*?\*\/)*(["'])([^"']+)\1\s*\)\s*\)?$/;
export const literalLookKey = (entry: () => unknown): string | undefined =>
  LITERAL_IMPORT.exec(String(entry).trim())?.[2];

const NO_DEFAULT = (kind: string): Error =>
  new Error(`The file of a ${kind} has no \`export default\``);
const NO_IMPORT = (says: string): TypeError => new TypeError(`Importing a ${says}`);

export function unwrapLook(file: unknown): unknown {
  if (!file || (typeof file !== "object" && typeof file !== "function")) {
    throw NO_IMPORT("look gave nothing");
  }
  const value = typeof file === "object" && "default" in file ? file.default : file;
  if (
    !value ||
    (typeof value === "object" && Symbol.toStringTag in value && Object.keys(value).length === 0)
  ) {
    throw NO_DEFAULT("look");
  }
  return value;
}

/** How long to wait for a script, look or server request before treating it as lost. */
export const PATIENCE = 8000;
/** Rejects if a dynamic import never settles, clearing its timer as soon as it does. */
export function inPatience<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(NO_IMPORT("module script timed out.")), PATIENCE);
    }),
  ]).finally(() => clearTimeout(timer));
}

const cached = new WeakMap<() => Promise<unknown>, unknown>();
const cachedByLiteral = new Map<string, unknown>();
function once<T>(
  entry: () => Promise<unknown>,
  unwrap: (raw: unknown) => T,
  begun?: Promise<unknown>,
): T | Promise<T> {
  const lit = literalLookKey(entry);
  const hit = cached.get(entry) ?? (lit === undefined ? undefined : cachedByLiteral.get(lit));
  if (hit !== undefined) {
    return hit as T | Promise<T>;
  }
  const put = (value: unknown): void => {
    cached.set(entry, value);
    if (lit !== undefined) {
      cachedByLiteral.set(lit, value);
    }
  };
  const ready = (begun ?? entry()).then((file) => {
    const value = unwrap(file);
    put(value);
    return value;
  });
  ready.catch(() => undefined);
  const coming = inPatience(ready);
  put(coming);
  coming.catch(() => {
    if (cached.get(entry) === coming) {
      cached.delete(entry);
    }
    if (lit !== undefined && cachedByLiteral.get(lit) === coming) {
      cachedByLiteral.delete(lit);
    }
  });
  return coming;
}

export const codeOf = (entry: Entry): Loose | Promise<Loose> =>
  typeof entry === "function"
    ? once(entry, (file) => {
        if (!file) {
          throw NO_IMPORT("page gave nothing");
        }
        const { default: page } = file as { readonly default?: Loose };
        if (!page) {
          throw NO_DEFAULT("page");
        }
        return page;
      })
    : entry;

export const lookCodeOf = (entry: LookLoader, begun?: Promise<unknown>): unknown =>
  once(entry, unwrapLook, begun);
