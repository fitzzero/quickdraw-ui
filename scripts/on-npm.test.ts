// What a release does with each answer of npm. The server here gives those that npm gives.
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it } from "vitest";

const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
let npm: Server;
let [status, body, asked] = [200, "", ""];
let folder = "";
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "on-npm-"));
  npm = createServer(({ url = "" }, answer) => {
    asked = url;
    answer.writeHead(status, { "content-type": "application/json" }).end(body);
  });
  await once(npm.listen(0, "127.0.0.1"), "listening");
});
afterEach(() => {
  npm.close();
  rmSync(folder, { recursive: true });
});

/** Asks as the workflow does. Gives what the script says, and what the other jobs hear. */
async function ask(
  code: number,
  answer: unknown,
): Promise<readonly [says: string, output: string]> {
  [status, body] = [code, JSON.stringify(answer)];
  const { port } = npm.address() as AddressInfo;
  const output = join(folder, "output");
  const env = { ...process.env, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: join(folder, "said") };
  const address = `http://127.0.0.1:${port}`;
  const { stdout } = await promisify(execFile)("node", ["scripts/on-npm.ts", address], { env });
  expect(readFileSync(env.GITHUB_STEP_SUMMARY, "utf8")).toBe(stdout);
  return [stdout, readFileSync(output, "utf8")];
}
const having = (...versions: readonly string[]): object => ({
  "dist-tags": { latest: versions.at(-1) },
  versions: Object.fromEntries(versions.map((one) => [one, { version: one }])),
});

it("publishes nothing while the package isn't there at all, and says who has to begin", async () => {
  const [says, output] = await ask(404, { error: "Not found" });
  expect(asked).toBe("/@fitzzero%2fquickdraw-ui");
  expect(says).toContain("isn't on npm yet");
  expect(says).toContain("docs/releasing.md");
  expect(output).toBe(`version=${version}\nis-new=false\n`);
});
it("publishes when npm only has other versions", async () => {
  const [says, output] = await ask(200, having("0.0.1", `${version}-rc.1`));
  expect(says).toContain(`npm doesn't have @fitzzero/quickdraw-ui ${version} yet`);
  expect(output).toBe(`version=${version}\nis-new=true\n`);
});
it("publishes nothing twice", async () => {
  const [says, output] = await ask(200, having("0.0.1", version));
  expect(says).toContain(`npm has @fitzzero/quickdraw-ui ${version} already`);
  expect(output).toBe(`version=${version}\nis-new=false\n`);
});
it("is red when npm has no answer, because nobody knows then", async () => {
  await expect(ask(503, { error: "Later" })).rejects.toThrow("npm can't say whether it has");
});
it("publishes only where the page lets nobody but `main` in, and npm hears the same name", () => {
  const workflow = readFileSync(".github/workflows/publish.yml", "utf8");
  const [, place] = /^ {4}environment: (\S+)$/m.exec(workflow) ?? [];
  const page = readFileSync("docs/releasing.md", "utf8");
  expect(page).toContain(`/environments/${place}/deployment-branch-policies -f name=main`);
  expect(page).toMatch(new RegExp(`^\\| Environment name +\\| \`${place}\` `, "m"));
  expect(page).toContain(`--file publish.yml --env ${place} `);
});
