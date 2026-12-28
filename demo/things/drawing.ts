import {
  button,
  column,
  drawing,
  field,
  picture,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Repairs: screen.wide(760).high(800)({
    Head: row({
      Heading: title("Repairs").rest,
      New: button("New").to("New one", "opens"),
    }),
    Urgent: toggle("Only urgent ones"),
    List: column.rest.scrolls({
      Repair: row.many.high(68)({
        Face: picture.wide(36).high(36),
        What: column.rest({
          Name: text("Toaster").example,
          About: text("Ada · since Monday").example,
        }),
        Done: button("Done"),
      }),
    }),
    "New one": column.wide(358).over("Repairs").at("middle")({
      Question: title("What is broken?"),
      Thing: field("A toaster, a bike"),
      Buttons: row.at("right")({
        Cancel: button("Cancel").to("New one", "closes"),
        Add: button("Add").to("New one", "closes"),
      }),
    }),
  }),
});
