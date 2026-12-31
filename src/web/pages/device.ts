// What a device keeps of what all pages share: a look, a language, whether a bar is folded. Each app has its own keys, and whoever
// chooses what the app begins with anyway leaves nothing stored. No browser is asked here until a page runs.
import { appScope } from "#code-of";
import { FIRST_ID } from "#web/early";
import { nameOf, partsOf, type Values, type Way } from "#web/pages/address";

export type KeepsMap = Readonly<Record<string, readonly unknown[] | undefined>>;

export const keyFor = (scope: string, name: string): string =>
  `quickdraw-ui:${scope ? `${scope}:` : ""}${name}`;

export function prefixOf(paths: readonly string[]): string {
  const first = paths[0] ? partsOf(paths[0])[0] : undefined;
  return first && !nameOf(first) && paths.every((p) => partsOf(p)[0] === first) ? first : "";
}

export function scopeIn(ways: readonly Way<unknown>[]): string {
  if (typeof document !== "undefined") {
    try {
      const { app } = JSON.parse(document.getElementById(FIRST_ID)?.textContent ?? "") as {
        readonly app?: unknown;
      };
      if (typeof app === "string") {
        return app;
      }
    } catch {}
    const dev = appScope();
    if (dev !== undefined) {
      return dev;
    }
  }
  return prefixOf(ways.map(({ path }) => path));
}

export function storageNow(): Storage | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function matchKept(
  raw: string | null,
  allowed: readonly unknown[],
): readonly [value: unknown] | undefined {
  if (raw === null) {
    return undefined;
  }
  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {}
  return allowed.some((one) => Object.is(one, parsed)) ? [parsed] : undefined;
}

export function keptFromStorage(keeps: KeepsMap | undefined, scope: string): Values {
  const storage = keeps && storageNow();
  if (!keeps || !storage) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(keeps).flatMap(([name, allowed]) => {
      if (!allowed) {
        return [];
      }
      try {
        const hit = matchKept(storage.getItem(keyFor(scope, name)), allowed);
        return hit ? [[name, hit[0]] as const] : [];
      } catch {
        return [];
      }
    }),
  );
}

export function keepInStorage(
  keeps: KeepsMap | undefined,
  scope: string,
  initial: Values,
  now: Values,
): void {
  const storage = keeps && storageNow();
  if (!keeps || !storage) {
    return;
  }
  for (const [name, allowed] of Object.entries(keeps)) {
    if (!allowed) {
      continue;
    }
    const [key, value] = [keyFor(scope, name), now[name]];
    const keep = !Object.is(value, initial[name]) && allowed.some((one) => Object.is(one, value));
    try {
      if (keep) {
        storage.setItem(key, JSON.stringify(value));
      } else {
        storage.removeItem(key);
      }
    } catch {}
  }
}
