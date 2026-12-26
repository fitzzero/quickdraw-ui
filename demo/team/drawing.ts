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
        Name: title,
        Member: row.many({
          Who: text.rest,
          Remove: button("Remove"),
        }),
      }),
    }),
    Said: text,
    Help: link("Help"),
    Actions: column.over("Groups").at("top left")({
      Rename: button("Rename"),
      Leave: button("Leave"),
    }),
  }),
});
