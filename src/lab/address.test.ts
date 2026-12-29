import { expect, it } from "vitest";
import { addressOf, type Asked, askedBy } from "#lab/address";

const USUAL = askedBy("");
it.each<[address: string, asked: Partial<Asked>]>([
  ["#frame/Frame.Sidebar", { piece: "frame/Frame.Sidebar" }],
  [
    "#frame/Frame.Sidebar?state=signed+out&on=phone&light=dark&skin=Quickdraw",
    {
      ...{ piece: "frame/Frame.Sidebar", look: "signed out" },
      ...{ device: "phone", light: "dark", skin: "Quickdraw" },
    },
  ],
  [
    "#shop/One+tea?words=long&buttons=disabled&fields=filled",
    { piece: "shop/One tea", words: "long", buttons: "disabled", fields: "filled" },
  ],
  // Names can have everything in them that means something in an address.
  [
    "#a%26b/C%2B%2B+%3F?state=50%25+%3D+half&skin=%23+1",
    { piece: "a&b/C++ ?", look: "50% = half", skin: "# 1" },
  ],
])("%s leads there and back", (address, asked) => {
  expect(askedBy(address)).toEqual({ ...USUAL, ...asked });
  expect(addressOf({ ...USUAL, ...asked })).toBe(address);
});
it("shows as usual what nobody knows any more, or what somebody has cut off", () => {
  expect(askedBy("#shop/Tea?on=watch&light=&words&skin=%E0%A4&other=1")).toEqual({
    ...USUAL,
    piece: "shop/Tea",
  });
  expect(askedBy("#")).toEqual(USUAL);
});
