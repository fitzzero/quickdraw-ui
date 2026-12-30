import {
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
  Letters: screen.wide(390).high(844)({
    Heading: title("Letters"),
    Letter: row.many({
      From: text("Ada Moss").example.rest,
      More: button("⋯").to("Menu", "opens"),
    }),
    Menu: column.wide(220).over("Letters").at("right").below("More")({
      Read: link("Read"),
      Keep: button("Keep it on top").to("Menu", "closes"),
      Delete: button("Delete").to("Menu", "closes"),
    }),
  }),
});
