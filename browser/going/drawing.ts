import {
  button,
  column,
  drawing,
  field,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Bar: column({
    Pages: row({
      Dishes: link("Dishes"),
      Week: link("Our week"),
      First: link("Dish 1"),
      Broken: link("A broken one"),
      Wrong: link("A wrong one"),
      Old: link("The old list"),
    }),
    Others: row({
      Kitchen: link("The kitchen"),
      Elsewhere: link("Another site"),
      Hash: link("Further down"),
      Own: link("This page"),
      Guests: button("Guests"),
      Waits: text("").example,
    }),
    All: row.states({ open: { Who: text("Ada").example } }),
  }),
  "All dishes": screen({
    Bar: same("Bar"),
    Question: title("What do we eat tonight?"),
    Find: field("Find a dish"),
    Dishes: column.rest.scrolls({ Dish: row.many.high(40)({ Name: link("Soup").example }) }),
  }),
  "One dish": screen({
    Bar: same("Bar"),
    Name: title("Soup").example,
    From: text("From the list").example,
    Next: button("The next picture"),
    Draft: field("What do you think of it?"),
    Close: button("Close"),
  }),
  Weeks: column({
    Before: button("The week before"),
    After: button("The week after"),
  }),
  Meals: column.rest({
    Called: title("Week 1").example,
    Note: field("A note"),
    More: button("More"),
    Rest: column.states({ open: { Says: text("Soup on Monday") } }),
  }),
  "Our week": screen({
    Bar: same("Bar"),
    Both: row.rest({ Weeks: same("Weeks").wide(200), Meals: same("Meals") }),
  }),
  "Our week phone": screen({
    Bar: same("Bar"),
    Meals: same("Meals"),
    Weeks: same("Weeks"),
  }),
  "Signed out": screen({
    Bar: same("Bar"),
    Please: title("Sign in to see your week"),
  }),
  "Not found": screen({
    Bar: same("Bar"),
    Sorry: title("There is nothing here"),
    Hint: text("").example,
  }),
});
