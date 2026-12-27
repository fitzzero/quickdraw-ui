// What the checks of strokes and of hands have in common: plain objects and lists, clean texts, names, addresses, and
// points on the board. None of these ever throws.
import { isOneLine, wrongName } from "#bones/names";

export const MAX_NAME = 120;
export const MAX_WORDS = 10_000;
export const MAX_COORD = 1_000_000;

export type Dict = Record<string, unknown>;

export function isPlainObject(value: unknown): value is Dict {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return (
    (proto === Object.prototype || proto === null) &&
    Object.getOwnPropertySymbols(value).length === 0
  );
}

export function isPlainArray(value: unknown): value is readonly unknown[] {
  return (
    Array.isArray(value) &&
    Object.getPrototypeOf(value) === Array.prototype &&
    Object.keys(value).length === value.length &&
    Object.getOwnPropertySymbols(value).length === 0
  );
}

export function checkList(
  value: unknown,
  max: number,
  label: string,
  each: (item: unknown) => string | undefined,
): string | undefined {
  if (!isPlainArray(value) || value.length > max) {
    return label;
  }
  for (const item of value) {
    const why = each(item);
    if (why !== undefined) {
      return why;
    }
  }
  return undefined;
}

export function optField(
  obj: Dict,
  key: string,
  check: (value: unknown) => string | undefined,
): string | undefined {
  return Object.hasOwn(obj, key) ? check(obj[key]) : undefined;
}

export function unknownKey(
  obj: Dict,
  allowed: Readonly<Record<string, true>>,
  where: string,
): string | undefined {
  for (const key of Object.keys(obj)) {
    if (!Object.hasOwn(allowed, key)) {
      return `${where}: unknown field "${key}"`;
    }
  }
  return undefined;
}

const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
export const hasBadChars = (text: string): boolean => text.includes("\0") || LONE.test(text);

export function checkId(label: string, value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_NAME) {
    return `${label} must be a text of 1 to ${MAX_NAME} letters`;
  }
  return isOneLine(value) && !hasBadChars(value) ? undefined : `${label} must be one clean line`;
}

export function checkFreeText(label: string, value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_WORDS) {
    return `${label} must be a text of at most ${MAX_WORDS} letters`;
  }
  return hasBadChars(value) ? `${label} can't hold a null byte or a broken letter` : undefined;
}

export function checkBoxName(label: string, value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_NAME || hasBadChars(value)) {
    return `${label} must be a name of at most ${MAX_NAME} letters`;
  }
  const why = wrongName(value);
  return why === undefined ? undefined : `${label}: ${why}`;
}

export function checkAddress(
  label: string,
  value: unknown,
  allowEmpty = false,
): string | undefined {
  if (typeof value !== "string") {
    return `${label} must be an address`;
  }
  if (value === "") {
    return allowEmpty ? undefined : `${label} can't be empty`;
  }
  const parts = value.split(".");
  if (parts.length > (allowEmpty ? 99 : 100)) {
    return `${label}: a drawing is at most 100 levels deep`;
  }
  for (const part of parts) {
    const why = checkBoxName(label, part);
    if (why !== undefined) {
      return why;
    }
  }
  return undefined;
}

export const checkCoord = (label: string, v: unknown): string | undefined =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_COORD
    ? undefined
    : `${label} must be a finite number within ${MAX_COORD}`;

export const checkPoint = (label: string, v: unknown): string | undefined =>
  !isPlainArray(v) || v.length !== 2
    ? `${label} must be [x, y]`
    : (checkCoord(`${label}[0]`, v[0]) ?? checkCoord(`${label}[1]`, v[1]));
