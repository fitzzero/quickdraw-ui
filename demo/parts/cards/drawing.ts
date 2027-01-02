import {
  button,
  column,
  drawing,
  link,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Recipes: screen.wide(1280).high(800)({
    Heading: title("Recipes"),
    List: row.wraps.rest.scrolls({
      Recipe: column.rest.many.wide(300)({
        Dish: picture.high(160),
        Name: link("Potato soup").example,
        About: text("Half an hour, four people").example,
        Keep: button("Keep").at("left"),
      }),
    }),
  }),
});
