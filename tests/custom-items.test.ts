import assert from "node:assert/strict";
import test from "node:test";

import {
  addCustomItem,
  customItemProblem,
  customTotalLine,
} from "../src/lib/sales/custom-items.ts";
import { draftTotals } from "../src/lib/sales/draft-items.ts";

const glass = {
  key: 1,
  name: "Vidrio templado iPhone 15",
  quantity: "1",
  unitPrice: "8000",
};

test("the same glass at the same price is one line", () => {
  const items = addCustomItem([glass], { ...glass, key: 2 });
  assert.equal(items.length, 1);
  assert.equal(items[0].quantity, "2");
});

test("another price or a blank name is a separate line", () => {
  assert.equal(addCustomItem([glass], { ...glass, unitPrice: "9000" }).length, 2);
  const blank = { ...glass, name: "", unitPrice: "" };
  assert.equal(addCustomItem([blank], { ...blank, key: 3 }).length, 2);
});

test("a line needs name, price and quantity", () => {
  assert.equal(customItemProblem(glass), null);
  assert.ok(customItemProblem({ ...glass, name: " " }));
  assert.ok(customItemProblem({ ...glass, unitPrice: "" }));
  assert.ok(customItemProblem({ ...glass, quantity: "0" }));
});

test("the typed price is final", () => {
  const line = customTotalLine({ ...glass, quantity: "3" });
  assert.equal(draftTotals([line]).total, 24000);
});
