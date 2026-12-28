// 商品の編集で、入力中の在庫（lib/admin/stock-draft.ts）。node --test で流す（npm run test:unit）
import { test } from "node:test";
import assert from "node:assert/strict";
import { editStock, rejectedStock, stockFields } from "./stock-draft.ts";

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

test("保存に失敗して戻った画面では、入力した在庫を残す", () => {
  const draft = rejectedStock({ error: "保存できません", stock: "10", loadedStock: "5" });
  // 同じ内容のまま送り直しても、開いた時の在庫のままのときだけ保存される
  assert.deepEqual(stockFields(draft, 4), { stock: "10", loadedStock: 5 });
});

test("失敗のあとに入力し直したら、今の在庫をもとに保存する", () => {
  let draft = editStock(rejectedStock({ error: "保存できません", stock: "10", loadedStock: "5" }), "1", 4);
  assert.deepEqual(stockFields(draft, 4), { stock: "1", loadedStock: 4 });
  // 入力し直している間にまた売れたら、前と同じく気づける
  draft = editStock(draft, "12", 3);
  assert.deepEqual(stockFields(draft, 3), { stock: "12", loadedStock: 4 });
});

test("失敗していないとき・在庫として読めないときは、今の在庫を出す", () => {
  assert.equal(rejectedStock({ stock: "10", loadedStock: "5" }), null);
  assert.equal(rejectedStock({ error: "保存できません" }), null);
  assert.equal(rejectedStock({ error: "保存できません", stock: "abc", loadedStock: "5" }), null);
  assert.equal(rejectedStock({ error: "保存できません", stock: ["1", "2"], loadedStock: "5" }), null);
});
