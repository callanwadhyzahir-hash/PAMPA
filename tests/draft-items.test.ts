import assert from "node:assert/strict";
import test from "node:test";

import {
  addProductToDraft,
  draftTotals,
  draftUnitPrice,
  withDiscount,
  withUnitPrice,
} from "../src/lib/sales/draft-items.ts";

test("appends a new product with quantity 1", () => {
  const result = addProductToDraft([], "product-a");

  assert.deepEqual(result, [
    { productId: "product-a", quantity: "1", discountPercent: "0" },
  ]);
});

test("re-scanning an already-added product increments its quantity instead of duplicating it", () => {
  const first = addProductToDraft([], "product-a");
  const second = addProductToDraft(first, "product-a");
  const third = addProductToDraft(second, "product-a");

  assert.equal(third.length, 1);
  assert.equal(third[0].quantity, "3");
});

test("keeps other draft items and their discount untouched", () => {
  const items = [
    { productId: "product-a", quantity: "2", discountPercent: "10" },
    { productId: "product-b", quantity: "1", discountPercent: "0" },
  ];

  const result = addProductToDraft(items, "product-a");

  assert.deepEqual(result, [
    { productId: "product-a", quantity: "3", discountPercent: "10" },
    { productId: "product-b", quantity: "1", discountPercent: "0" },
  ]);
});

const line = { productId: "product-a", quantity: "3", discountPercent: "0" };

test("a price typed by hand shows its discount and is charged exactly", () => {
  const item = withUnitPrice(line, "66.67", 100);

  assert.equal(item.discountPercent, "33.33");
  assert.equal(draftTotals([{ item, listPrice: 100, taxRate: 0 }]).total, 200.01);
});

test("a price above the list one is not a discount", () => {
  const item = withUnitPrice(line, "120", 100);

  assert.equal(item.discountPercent, "0");
  assert.equal(draftTotals([{ item, listPrice: 100, taxRate: 0 }]).total, 360);
});

test("typing a discount replaces the price typed by hand", () => {
  const item = withDiscount(withUnitPrice(line, "50", 100), "20");

  assert.equal(item.unitPrice, undefined);
  assert.equal(draftUnitPrice(item, 100), 80);
});

test("the card surcharge applies over the taxed total", () => {
  const totals = draftTotals(
    [{ item: { ...line, quantity: "1" }, listPrice: 100, taxRate: 21 }],
    15,
  );

  assert.equal(totals.surcharge, 18.15);
  assert.equal(totals.total, 139.15);
});
