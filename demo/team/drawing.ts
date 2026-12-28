import {
  button,
  column,
  drawing,
  field,
  link,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Team: screen.wide(390).high(844)({
    Head: row({
      Menu: button("Menu").to("Actions", "opens"),
      Code: field("Code").rest,
      Quiet: toggle("Quiet"),
    }),
    Groups: column.rest.scrolls({
      Group: column.many({
        Name: title("Attic").example,
        Member: row.many({
          Who: text("Zora").example.rest,
          Remove: button("Remove"),
        }),
      }),
    }),
    Foot: row({
      Said: text("Hello Zora").example.rest,
      Help: link("Help"),
      Rules: button("Rules").to("Paper", "opens"),
    }),
    Actions: column.over("Groups").at("top left")({
      Rename: button("Rename"),
      Leave: button("Leave"),
    }),
    Paper: column.over("Team").at("middle")({
      Head: title("The rules"),
      More: button("More").to("Fine print", "opens"),
    }),
    "Fine print": column.over("Team").at("right")({
      Agree: button("Agree"),
    }),
    Toast: row.over("Team").at("bottom")({
      Undo: button("Undo"),
    }),
  }),
});
