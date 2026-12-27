import {
  button,
  column,
  drawing,
  field,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Members: screen.wide(390).high(844)({
    Head: row.states({
      shown: {
        Title: title("Night walk").example.rest,
        Edit: button("Edit"),
      },
      changing: {
        "New title": field("Chat title").rest,
      },
    }),
    People: column.rest.scrolls({
      Person: row.many.states({
        shown: {
          Who: text("Ada").example.rest,
          Rename: button("Rename"),
          Remove: button("Remove"),
        },
        changing: {
          Name: field("Name").rest,
          Save: button("Save"),
          Cancel: button("Cancel"),
        },
      }),
      Alone: text("Nobody is left in here.").onlyIn("empty"),
    }),
    Note: field("Write a message").linesUpTo(5),
  }),
});
