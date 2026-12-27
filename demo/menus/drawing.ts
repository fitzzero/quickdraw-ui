import {
  button,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Plans: screen.wide(390).high(844)({
    Bar: row({
      Heading: title("Plans").rest,
      Sort: button("Sort").to("Order", "opens"),
    }),
    List: column.rest.scrolls({
      Plan: row.many.high(56)({
        Name: text.rest,
        More: button("More").to("Plan menu", "opens"),
      }),
    }),
    Add: button("Add").to("New plan", "opens"),
    Map: picture.rest,
    Order: column.wide(160).over("Plans").below("Sort").at("right")({
      Way: row.many({
        Says: text.rest,
      }),
    }),
    "Plan menu": column.wide(200).over("Plans").below("More").at("right")({
      "To the top": button("To the top").to("Plan menu", "closes"),
      Share: button("Share"),
      Help: link("What is a plan?"),
      "Its name": field("Another name"),
      Remove: button("Remove").to("Plan menu", "closes"),
    }),
    "New plan": column.over("Plans").below("Add")({
      Topic: field("What for?"),
      Create: button("Create").to("New plan", "closes"),
    }),
  }),
});
