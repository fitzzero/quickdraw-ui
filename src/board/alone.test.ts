import { expect, it } from "vitest";
import { alone, type Start } from "#board/wire";

it("hands out all that is on a board, and another one goes on with it", async () => {
  const wire = alone("Home: screen, 390 x 844\n");
  const kept: string[] = [];
  // As an app without a server keeps it: at first, and after each stroke.
  const stop = wire.follow(() => kept.push(JSON.stringify(wire.start())));
  await wire.send({
    ...{ id: "1", page: wire.page, at: 0 },
    changes: [{ do: "add", into: "Home", box: { name: "Save", kind: "button" } }],
    beside: { places: { Home: [10, 20] } },
  });
  stop();
  expect(kept).toHaveLength(2);
  const next = alone(JSON.parse(kept[1] ?? "") as Start);
  expect(next.start()).toMatchObject({
    ...{ n: 1, text: "Home: screen, 390 x 844\n  Save: button\n" },
    beside: { places: { Home: [10, 20] } },
  });
});
