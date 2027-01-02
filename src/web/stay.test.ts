import { expect, it } from "vitest";
import { choice, column, drawing, row, screen, text } from "#draw/index";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { namesOf } from "#web/stay";

const Invite = drawing({
  Invite: screen.wide(390).high(844)({
    Who: choice("A name").takes("search"),
    Guests: choice("Names").takes("search").several,
    Tasks: column({
      Task: row.many({
        Duty: text.rest,
        Assignee: choice("Assign").takes("search"),
      }),
    }),
    Dialog: column.over("Invite")({
      Inside: choice("Inside").takes("search"),
    }),
  }),
});

it("scopes synthetic <Choice>.Option row cells to their owning choice and honors owner renames", () => {
  const page = prepare(Invite, "Invite", bones);
  const optionPopups = page.cells.filter(({ isOptions }) => isOptions === true);
  expect(optionPopups).toHaveLength(4);

  const optionPaths = (to: (path: string) => string) => {
    const names = namesOf(page, to);
    return optionPopups.map((popup) => {
      const list = page.cells[popup.at + 1];
      const rowCell = list?.rows?.cells[0];
      if (!list || !rowCell) {
        throw new Error(`missing option rows for popup ${popup.at}`);
      }
      return {
        popup: names.get(`b${popup.id}`),
        list: names.get(`b${list.id}`),
        row: names.get(`b${rowCell.id}`),
      };
    });
  };

  const identity = optionPaths((path) => path);
  expect(identity).toEqual([
    {
      popup: "Invite.Who.Options",
      list: "Invite.Who.Options.Option many",
      row: "Invite.Who.Options.Option",
    },
    {
      popup: "Invite.Guests.Options",
      list: "Invite.Guests.Options.Option many",
      row: "Invite.Guests.Options.Option",
    },
    {
      popup: "Invite.Tasks.Task.Assignee.Options",
      list: "Invite.Tasks.Task.Assignee.Options.Option many",
      row: "Invite.Tasks.Task.Assignee.Options.Option",
    },
    {
      popup: "Invite.Dialog.Inside.Options",
      list: "Invite.Dialog.Inside.Options.Option many",
      row: "Invite.Dialog.Inside.Options.Option",
    },
  ]);
  expect(new Set(identity.map(({ row: r }) => r)).size).toBe(4);

  const renamed = optionPaths((path) => {
    if (path === "Invite.Who") {
      return "Invite.Primary";
    }
    if (path === "Invite.Tasks.Task.Assignee") {
      return "Invite.Tasks.Task.Owner";
    }
    if (path.endsWith(".Option")) {
      return "WRONG.DOUBLE.MAP";
    }
    return path;
  });
  expect(renamed).toEqual([
    {
      popup: "Invite.Primary.Options",
      list: "Invite.Primary.Options.Option many",
      row: "Invite.Primary.Options.Option",
    },
    {
      popup: "Invite.Guests.Options",
      list: "Invite.Guests.Options.Option many",
      row: "Invite.Guests.Options.Option",
    },
    {
      popup: "Invite.Tasks.Task.Owner.Options",
      list: "Invite.Tasks.Task.Owner.Options.Option many",
      row: "Invite.Tasks.Task.Owner.Options.Option",
    },
    {
      popup: "Invite.Dialog.Inside.Options",
      list: "Invite.Dialog.Inside.Options.Option many",
      row: "Invite.Dialog.Inside.Options.Option",
    },
  ]);
});
