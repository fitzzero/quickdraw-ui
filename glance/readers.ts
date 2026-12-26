// The programs that ask a model. Every call is a new session in an empty folder, without
// tools, and with as little thinking as the model allows.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Family, Size } from "./calls";

export interface Prompt {
  readonly text: string;
  readonly picture?: Buffer;
}

export interface Reply {
  readonly answer: string;
  readonly model: string;
  /** Tokens that went in and came out, the program's own ones included. */
  readonly input: number;
  readonly output: number;
  /** The session that a program keeps, so that it can be deleted. */
  readonly session?: string;
}

/** Why a call has no answer that counts. */
export class Failed extends Error {
  /** Whether the model takes no calls at the moment. Then the others would fail as well. */
  readonly limit: boolean;
  /** The session that the program keeps all the same. */
  session: string | undefined;

  constructor(why: string, limit = false) {
    super(why);
    this.limit = limit;
  }
}

export interface Reader {
  readonly name: string;
  readonly family: Family;
  readonly size: Size;
  readonly model: string;
  /** Whether it can be shown a picture. */
  readonly sees: boolean;
  /** Whether it has to say first that it remembers nothing. */
  readonly remembers: boolean;
  /** About how many tokens the program adds to every prompt. */
  readonly own: number;
  /** `right` is the answer of somebody who knows everything. Only a made-up reader looks at it. */
  readonly ask: (prompt: Prompt, stop: AbortSignal, right: () => string) => Promise<Reply>;
}

export interface Program {
  readonly command: string;
  readonly args: readonly string[];
  readonly input?: string;
  readonly read: (output: string) => Reply;
}

/** The variables that tell a program it runs inside another session of itself. */
const isOurs = (name: string): boolean =>
  /^(?:CLAUDE|MAX_THINKING)/.test(name) &&
  !["CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN"].includes(name);

/** Runs a program in an empty folder and stops it when it's told to. */
export function start({ command, args, input, read }: Program, stop: AbortSignal): Promise<Reply> {
  const folder = mkdtempSync(join(tmpdir(), "glance-"));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !isOurs(name)));
  return new Promise<Reply>((resolve, reject) => {
    const child = spawn(command, args, { cwd: folder, env, stdio: ["pipe", "pipe", "pipe"] });
    let [output, errors] = ["", ""];
    const end = (): void => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2000).unref();
    };
    stop.addEventListener("abort", end, { once: true });
    child.stdout.setEncoding("utf8").on("data", (text: string) => (output += text));
    child.stderr.setEncoding("utf8").on("data", (text: string) => (errors += text));
    child.on("error", (error) => {
      reject(new Failed(`${command} doesn't start: ${error.message}`));
    });
    child.on("close", (code) => {
      stop.removeEventListener("abort", end);
      try {
        if (stop.aborted) {
          throw new Failed("stopped before it answered");
        }
        if (output.trim() === "") {
          throw new Failed(
            `${command} said nothing and ended with ${code}. ${errors.slice(0, 300)}`,
          );
        }
        resolve(read(output));
      } catch (error) {
        reject(error instanceof Error ? error : new Failed(String(error)));
      }
    });
    // A program that has ended already doesn't read any more.
    child.stdin.on("error", () => undefined);
    child.stdin.end(input ?? "");
  }).finally(() => {
    rmSync(folder, { recursive: true, force: true });
  });
}

type Json = Readonly<Record<string, unknown>>;

const isJson = (value: unknown): value is Json => typeof value === "object" && value !== null;
const json = (value: unknown): Json => (isJson(value) ? value : {});
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const sum = (from: Json, names: readonly string[]): number =>
  names.reduce((all, name) => all + (typeof from[name] === "number" ? from[name] : 0), 0);

/** Every JSON object in an output: one a line, or a single one over many lines. */
function events(output: string): Json[] {
  const parse = (from: string): unknown => {
    try {
      return JSON.parse(from);
    } catch {
      return undefined;
    }
  };
  const whole = parse(output);
  const list: unknown[] = Array.isArray(whole) ? whole : [whole];
  return (whole === undefined ? output.split("\n").map(parse) : list).filter(isJson);
}

const isLimit = (why: string): boolean => /limit|quota|exhausted|overloaded|429|529/i.test(why);

function checkModel(used: readonly string[], asked: string): void {
  if (used.length === 0 || used.some((model) => model !== asked)) {
    throw new Failed(`${used.join(" and ") || "nobody"} answered, not ${asked}`);
  }
}

/** The answer in what `claude` prints. */
export function readClaude(output: string, model: string): Reply {
  const all = events(output);
  const result = all.find(({ type }) => type === "result");
  if (!result) {
    throw new Failed(`claude ended without a result. ${output.slice(0, 200)}`);
  }
  const answer = text(result.result);
  if (result.is_error === true || result.subtype !== "success") {
    const why = answer || text(result.subtype);
    throw new Failed(why, isLimit(`${why} ${String(result.api_error_status)}`));
  }
  const tools = all.some(({ message }) => {
    const { content } = json(message);
    return Array.isArray(content) && content.some((block) => json(block).type === "tool_use");
  });
  const denied = Array.isArray(result.permission_denials) && result.permission_denials.length > 0;
  if (tools || denied || result.num_turns !== 1) {
    throw new Failed("it tried a tool");
  }
  checkModel(Object.keys(json(result.modelUsage)), model);
  const usage = json(result.usage);
  const input = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"];
  return { answer, model, input: sum(usage, input), output: sum(usage, ["output_tokens"]) };
}

/** The answer in what `agy` prints: one event a line, each with its content under its own name. */
export function readAgy(output: string, model: string): Reply {
  const all = events(output);
  const of = (name: string): Json[] =>
    all.filter(({ event }) => event === name).map((one) => json(one[name] ?? one));
  const session = [...all, ...["init", "step_update", "result"].flatMap(of)]
    .map((one) => text(one.conversation_id))
    .find(Boolean);
  try {
    return { ...answerOf(of, output, model), ...(session === undefined ? {} : { session }) };
  } catch (error) {
    if (error instanceof Failed) {
      error.session = session;
    }
    throw error;
  }
}

function answerOf(of: (name: string) => Json[], output: string, model: string): Reply {
  const [result] = of("result");
  if (!result) {
    throw new Failed(`agy ended without a result. ${output.slice(0, 200)}`);
  }
  if (result.status !== "SUCCESS") {
    const why = text(result.error) || text(result.status);
    throw new Failed(why, isLimit(why));
  }
  if (of("step_update").some((step) => step.step_type === "tool")) {
    throw new Failed("it tried a tool");
  }
  checkModel(
    of("init").map((init) => text(init.model)),
    model,
  );
  const usage = json(result.usage);
  return {
    answer: text(result.response),
    model,
    input: sum(usage, ["input_tokens"]),
    output: sum(usage, ["output_tokens"]),
  };
}

export function claude(model: string, { text: words, picture }: Prompt): Program {
  const shown = picture && {
    type: "user",
    message: {
      role: "user",
      content: [
        {
          type: "image",
          source: { type: "base64", media_type: "image/png", data: picture.toString("base64") },
        },
        { type: "text", text: words },
      ],
    },
  };
  return {
    command: "claude",
    args: [
      "-p",
      "--safe-mode",
      ...["--setting-sources", ""],
      ...["--permission-mode", "dontAsk"],
      ...["--tools", ""],
      "--strict-mcp-config",
      "--disable-slash-commands",
      "--no-session-persistence",
      ...["--system-prompt", "You read a drawing and answer."],
      ...["--model", model],
      ...["--effort", "low"],
      ...(shown
        ? ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]
        : ["--output-format", "json"]),
    ],
    input: shown ? `${JSON.stringify(shown)}\n` : words,
    read: (output) => readClaude(output, model),
  };
}

const NO_TOOLS = {
  permissions: {
    deny: [
      "read_file(*)",
      "write_file(*)",
      "read_url(*)",
      "execute_url(*)",
      "command(*)",
      "mcp(*)",
    ],
  },
};

export function agy(model: string, { text: words, picture }: Prompt): Program {
  if (picture) {
    throw new Failed("agy takes no pictures");
  }
  return {
    command: "agy",
    args: [
      ...["-p", words],
      ...["--model", model],
      "--disable-slash-commands",
      ...["--output-format", "stream-json"],
      ...["--settings", JSON.stringify(NO_TOOLS)],
    ],
    read: (output) => readAgy(output, model),
  };
}

/** Where the readers run eight or four at once. */
export const AT_ONCE: Readonly<Record<Family, number>> = { claude: 8, gemini: 4, "made-up": 4 };

function reader(
  family: "claude" | "gemini",
  size: Size,
  model: string,
  program: (model: string, prompt: Prompt) => Program,
): Reader {
  return {
    name: `${family}-${size}`,
    family,
    size,
    model,
    sees: family === "claude",
    remembers: family === "gemini",
    own: family === "claude" ? 870 : 14_600,
    ask: (prompt, stop) => start(program(model, prompt), stop),
  };
}

/** Readers that ask nobody. One always knows the answer, the other one never says a word. */
function madeUp(name: string, size: Size, answer: (right: string) => string): Reader {
  const model = "made-up";
  return {
    name,
    family: "made-up",
    size,
    model,
    sees: true,
    remembers: false,
    own: 0,
    ask: (_prompt, _stop, right) =>
      Promise.resolve({ answer: answer(right()), model, input: 0, output: 0 }),
  };
}

export const READERS: readonly Reader[] = [
  reader("claude", "small", "claude-haiku-5-5", claude),
  reader("claude", "large", "claude-opus-5-6", claude),
  reader("gemini", "small", "gemini-helium-low", agy),
  reader("gemini", "large", "gemini-4-carbon-low", agy),
  madeUp("made-up-key", "small", (right) => right),
  madeUp("made-up-nothing", "large", () => ""),
];
