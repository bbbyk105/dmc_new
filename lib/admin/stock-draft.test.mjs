// 商品の編集で、入力中の在庫（lib/admin/stock-draft.ts）。node --test で流す（npm run test:unit）
import { test } from "node:test";
import assert from "node:assert/strict";
import { editStock, stockFields } from "./stock-draft.ts";

test("触っていなければ、画面が再読み込みされるたびに今の在庫にそろう", () => {
  assert.deepEqual(stockFields(null, 5), { stock: "5", loadedStock: 5 });
  assert.deepEqual(stockFields(null, 4), { stock: "4", loadedStock: 4 });
});

test("入力中に在庫が変わっても、入力した値と、入力を始めた時の在庫を残す", () => {
  let draft = editStock(null, "1", 5);
  assert.deepEqual(stockFields(draft, 4), { stock: "1", loadedStock: 5 });
  draft = editStock(draft, "10", 4);
  assert.deepEqual(stockFields(draft, 4), { stock: "10", loadedStock: 5 });
});

test("空にした入力も、そのまま残す", () => {
  assert.deepEqual(stockFields(editStock(null, "", 5), 4), { stock: "", loadedStock: 5 });
});
