// What a browser's translator does to the HTML of a page.

/** The two ways in which browsers do that. Each word gets a mark, so a test knows who has written it. */
export const WAYS = {
  // Chrome and Edge put elements of their own in the place of each text.
  "with elements around the words": (): void => {
    for (const text of textsNow()) {
      const [outer, inner] = [document.createElement("font"), document.createElement("font")];
      outer.style.verticalAlign = "inherit";
      inner.style.verticalAlign = "inherit";
      inner.textContent = `«${text.data}»`;
      outer.append(inner);
      text.replaceWith(outer);
    }
    document.documentElement.classList.add("translated-ltr");
    function textsNow(): readonly Text[] {
      const [all, walker] = [[] as Text[], document.createTreeWalker(document.body, 4)];
      while (walker.nextNode()) {
        const { currentNode: node } = walker;
        const { parentElement: around } = node;
        const isMeant = around?.closest("#app") && !around.closest("[translate=no]");
        if (node instanceof Text && isMeant && node.data.trim()) {
          all.push(node);
        }
      }
      return all;
    }
  },
  // Safari and Firefox change the words themselves.
  "in the place of the words": (): void => {
    const walker = document.createTreeWalker(document.getElementById("app") as Element, 4);
    while (walker.nextNode()) {
      const { currentNode: node } = walker;
      const isMeant = !node.parentElement?.closest("[translate=no]");
      if (node instanceof Text && isMeant && node.data.trim()) {
        node.data = `«${node.data}»`;
      }
    }
  },
} as const;
