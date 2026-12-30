import {
  box,
  button,
  column,
  drawing,
  link,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Trip: screen.wide(390).high(844)({
    Back: link("‹ All trips"),
    Head: row({
      What: column.rest({
        Name: title("Weekend trip").example,
        About: text("Three days, five people").example,
      }),
      Edit: button("Edit").at("right middle"),
    }),
    Message: row.onlyIn("with news")({
      Says: text("Somebody else has changed this trip.").example.rest,
      Show: button("Show it").at("right middle"),
    }),
    Main: box.rest,
  }),
});
