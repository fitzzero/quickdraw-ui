// The runner: what it does when it is stopped, and when an answer does not count.
import { appendFileSync, chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Call, callsOf, makePapers, nameOf } from "../calls";
import { claude, Failed, readAgy, type Reader, READERS, start } from "../readers";
import { Runner } from "../runner";
import { writeResults } from "../score";
import { Store } from "../store";
import { TRACES } from "../traces";
import { inFolder, knows, options, printed, sleep } from "./home";
import type { Found } from "./shared";

/** Stopped in the middle and started again: no call is made twice, and none is lost. */
export function stopAndGo(): Promise<Found> {
  return inFolder(async (home) => {
    let asked = 0;
    // From the 17th call on each one takes longer than the first start may go on.
    const last = 1000;
    let slowed = true;
    const slow: Reader = {
      ...knows,
      ask: async (prompt, stop, right) => {
        asked += 1;
        await sleep(slowed && asked > 16 ? last : 1);
        return knows.ask(prompt, stop, right);
      },
    };
    const store = new Store(home, "1");
    const file = join(home, "results", "1", `${slow.name}.jsonl`);
    const count = (): number => store.lines(slow.name).length;
    const { open: left } = await new Runner({ ...options(home, "1", [slow]), last }).run();
    slowed = false;
    const first = count();
    // Somebody pulled the plug while a line was written.
    appendFileSync(file, '{"task":"read","form":"marks","draw');
    await new Runner(options(home, "1", [slow])).run();
    const [all, before] = [store.lines(slow.name), asked];
    await new Runner(options(home, "1", [slow])).run();
    const names = new Set(all.map((line) => nameOf(line as Call)));
    const whole = readFileSync(file, "utf8").split("\n").filter(Boolean).length;
    const total = first + left;
    return {
      said: `stopped after ${first} of ${total} calls and started again: none twice, none lost`,
      wrong: [
        ...(first > 0 && left > 0 ? [] : ["it didn't stop in the middle"]),
        ...(names.size === total && all.length === total
          ? []
          : [`${all.length} of ${total} answers`]),
        ...(before === total ? [] : [`${before} calls were made for ${total} answers`]),
        ...(asked === before ? [] : ["a third start asked again"]),
        ...(whole === all.length ? [] : ["the line that was cut off is still in the file"]),
      ],
    };
  });
}

/** Some calls first, and the others later: none of them is asked twice. */
export function onlySome(): Promise<Found> {
  return inFolder(async (home) => {
    const store = new Store(home, "1");
    const names = (): string[] => store.lines(knows.name).map((line) => nameOf(line as Call));
    await new Runner({ ...options(home, "1", [knows]), only: /^read marks .* 1$/ }).run();
    const first = names();
    const { open } = await new Runner(options(home, "1", [knows])).run();
    const all = names();
    const strange = first.filter((name) => !/^read marks .* 1$/.test(name));
    return {
      said: `${first.length} calls that were asked first, and ${all.length - first.length} others later`,
      wrong: [
        ...(first.length === 6 ? [] : [`${first.length} calls fit, and not 6`]),
        ...strange.map((name) => `${name} was asked as well`),
        ...(open === 0 && new Set(all).size === all.length
          ? []
          : ["one was asked twice, or never"]),
      ],
    };
  });
}

/** What a program tells its model about somebody. Put together, so that this file holds none. */
const PATH = ["", "home", "somebody", "work"].join("/");
const ADDRESS = ["somebody", "example.org"].join("@");
const CONTEXT =
  "<system-reminder>\nAs you answer the user's questions, you can use the following context:\n" +
  `# userEmail\n${ADDRESS}\n</system-reminder>\n`;

/** A reader that repeats all of that. None of it may be saved, and its answers still count. */
export function nothingPrivate(): Promise<Found> {
  return inFolder(async (home) => {
    const talks: Reader = {
      ...knows,
      ask: async (prompt, stop, right) => {
        const reply = await knows.ask(prompt, stop, right);
        const answer = `<system-reminder>\n${reply.answer}\n</system-reminder>\n`;
        return { ...reply, answer: `${CONTEXT}${answer}I am in ${PATH}, write to ${ADDRESS}` };
      },
    };
    await new Runner({ ...options(home, "1", [talks]), only: / marks .* 1$/ }).run();
    const saved = new Store(home, "1").lines(talks.name).map(({ answer }) => answer);
    const [round] = [...writeResults(home).values()];
    const [reads, changes] = [round?.reads ?? [], round?.changes ?? []];
    const found = TRACES.filter(([, find]) => saved.some((answer) => answer.search(find) >= 0));
    return {
      said: `${saved.length} answers that repeat an address and a path, saved without them`,
      wrong: [
        ...found.map(([what]) => `an answer was saved with ${what}`),
        ...(saved.some((answer) => answer.includes("<system-reminder>")) ? ["and with tags"] : []),
        ...(reads.length > 0 && reads.every(({ right }) => right === 1) ? [] : ["reading fails"]),
        ...(changes.length > 0 && changes.every(({ done }) => done.same === done.of)
          ? []
          : ["changing fails"]),
      ],
    };
  });
}

/** What the made-up program does the first few times, before it answers as it should. */
const FAULTS: readonly string[] = [
  `say success false 1 '[]' other-model`,
  `say success false 2 '[]' "$model"`,
  `say success false 1 '[{}]' "$model"`,
  `say error_during_execution true 1 '[]' "$model"`,
  "exit 1",
  "echo no json at all",
];

/** A program that talks like the real one and misbehaves. It counts its calls in a file. */
function program(folder: string, faults: readonly string[]): string {
  const path = join(folder, "program");
  const cases = faults.map((fault, at) => `  ${at + 1}) ${fault} ;;`).join("\n");
  writeFileSync(
    path,
    `#!/bin/sh
while [ $# -gt 0 ]; do [ "$1" = "--model" ] && model="$2"; shift; done
cat > /dev/null
echo x >> "${folder}/calls"
say() {
  printf '{"type":"result","subtype":"%s","is_error":%s,"num_turns":%s,"permission_denials":%s,' "$1" "$2" "$3" "$4"
  printf '"result":"1: usage limit","modelUsage":{"%s":{}},"usage":{"input_tokens":3,"output_tokens":2}}\\n' "$5"
}
case $(wc -l < "${folder}/calls" | tr -d ' ') in
${cases}
  *) say success false 1 '[]' "$model" ;;
esac
`,
  );
  chmodSync(path, 0o755);
  return path;
}

/** A real reader, but with a made-up program in the place of the real one. */
function withProgram(path: string): Reader {
  const [real] = READERS.filter(({ family }) => family === "claude") as [Reader];
  return {
    ...real,
    ask: (prompt, stop) => start({ ...claude(real.model, prompt), command: path }, stop),
  };
}

/** An answer of another model, one that used a tool, and a program that fails: all asked again. */
export function thrownAway(): Promise<Found> {
  return inFolder(async (home) => {
    const reader = withProgram(program(home, FAULTS));
    const quick = { ...options(home, "1", [reader]), atOnce: 1, waits: [1, 1, 1, 1, 1, 1, 1] };
    const { open: left } = await new Runner(quick).run();
    const saved = new Store(home, "1").lines(reader.name);
    const calls = readFileSync(join(home, "calls"), "utf8").split("\n").filter(Boolean).length;
    const strange = saved.filter(({ model, answer }) => model !== reader.model || answer === "");
    const total = callsOf("1", makePapers("1"), reader).length;
    const events = [
      `{"event":"init","init":{"model":"m"}}`,
      `{"event":"step_update","step_update":{"conversation_id":"c","step_type":"agent_response"}}`,
      `{"event":"result","result":{"status":"SUCCESS","response":"1: x","usage":{"input_tokens":5}}}`,
    ];
    const agy = (change: (lines: string[]) => string[], model = "m"): string => {
      try {
        const { answer, session, input } = readAgy(change(events).join("\n"), model);
        return `${answer} ${session} ${input}`;
      } catch (error) {
        // Its session has to be deleted all the same.
        return error instanceof Failed
          ? `failed${error.limit ? " at a limit" : ""} ${error.session}`
          : "crashed";
      }
    };
    const tool = `{"event":"step_update","step_update":{"step_type":"tool","tool_name":"read_file"}}`;
    const limit = `{"event":"result","result":{"status":"ERROR","error":"quota exhausted"}}`;
    const told = [
      agy((all) => all),
      agy((all) => [...all, tool]),
      agy((all) => all, "n"),
      agy(() => [limit]),
      agy(() => ["nothing"]),
    ].join(" | ");
    return {
      said: `${FAULTS.length} answers that don't count were thrown away and asked again`,
      wrong: [
        ...(left === 0 && saved.length === total
          ? []
          : [`${saved.length} of ${total} calls answered`]),
        ...(calls === total + FAULTS.length ? [] : [`${calls} calls for ${total} answers`]),
        ...(strange.length === 0 ? [] : [`${strange.length} answers were saved that don't count`]),
        ...(told ===
        "1: x c 5 | failed c | failed c | failed at a limit undefined | failed undefined"
          ? []
          : [`agy's events are read as ${told}`]),
      ],
    };
  });
}

/** A call that always fails stays open and is listed. A program that hangs is stopped in time. */
export function staysOpen(): Promise<Found> {
  return inFolder(async (home) => {
    printed.length = 0;
    const fussy: Reader = {
      ...knows,
      ask: (prompt, stop, right) =>
        prompt.text.includes("Reader app: external")
          ? Promise.reject(new Failed("it never works"))
          : knows.ask(prompt, stop, right),
    };
    const quick = { ...options(home, "1", [fussy]), waits: [1, 1, 1] };
    const { open: left, stuck } = await new Runner(quick).run();
    const open = printed.filter(
      (line) => line.includes("open: ") && line.includes("it never works"),
    );
    const [first] = [...writeResults(home).values()];
    const tries = [...new Store(home, "1").tries(fussy.name).values()];

    const path = join(home, "hangs");
    writeFileSync(path, `#!/bin/sh\necho $$ >> "${home}/ids"\nexec sleep 10\n`);
    chmodSync(path, 0o755);
    const began = performance.now();
    const other = join(home, "other");
    const hangs = { ...options(other, "1", [withProgram(path)]), last: 2500, end: 3000 };
    await new Runner(hangs).run();
    const took = performance.now() - began;
    await sleep(100);
    const alive = readFileSync(join(home, "ids"), "utf8")
      .split("\n")
      .filter(Boolean)
      .filter((id) => {
        try {
          return process.kill(Number(id), 0);
        } catch {
          return false;
        }
      });
    const blamed = new Store(other, "1").tries(withProgram(path).name).size;
    return {
      said: `${open.length} calls that always fail stay open and are listed, and one that hangs is stopped`,
      wrong: [
        ...(left === 0 && stuck === 4 && open.length === 4
          ? []
          : [`${open.length} calls are listed as open, ${stuck} are`]),
        ...(tries.every(({ failed }) => failed === 4) ? [] : ["a call wasn't tried four times"]),
        ...(first?.reads.every(({ right }) => right === 1) ? [] : ["an open call counts as wrong"]),
        ...(took < 6000 ? [] : [`it took ${Math.round(took)} ms to stop`]),
        ...(alive.length === 0 ? [] : [`${alive.length} programs still run`]),
        ...(blamed === 0 ? [] : ["a call that was stopped too early counts as failed"]),
      ],
    };
  });
}
