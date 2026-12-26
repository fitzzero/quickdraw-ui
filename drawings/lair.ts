import {
  box,
  button,
  column,
  drawing,
  model,
  row,
  screen,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lair: screen.wide(390).high(844)({
    Bar: row.high(64)({
      Menu: button("Menu").to("Dragon", "opens"),
      "My hoard": title("My hoard").rest,
    }),
    Hoard: column.rest.scrolls({
      Gold: box.high(120).thick(12),
      Ruby: box.high(120).thick(12),
    }),
    Dragon: model.wide(200).high(160).over("Menu").inFrontOf("Gold").behind("Ruby"),
  }),

  Map: screen.wide(390).high(844).behind("Lair", 400).turned(30, "left"),
});
