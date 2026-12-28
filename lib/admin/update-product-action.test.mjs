// 商品の保存のあとに戻る先（app/admin/actions.ts の updateProductAction）。node --test で流す（npm run test:unit）
import { test } from "node:test";
import assert from "node:assert/strict";
import { stubModules } from "../test-support/stub-modules.mjs";

let result;
stubModules({
  "next/navigation": {
    redirect: (url) => {
      throw Object.assign(new Error("redirect"), { url });
    },
  },
  "next/cache": { revalidatePath: () => {} },
  "@/lib/admin/auth": { authClient: () => assert.fail("このテストでは呼ばれない"), requireAdmin: async () => {} },
  "@/lib/admin/operations": { updateProduct: async () => result },
});
const { updateProductAction } = await import("../../app/admin/actions.ts");

/** 在庫 5 の画面で 10 と入力して保存し、戻る先を返す */
async function save() {
  const form = new FormData();
  for (const [key, value] of Object.entries({ id: "p1", price: "1000", stock: "10", loadedStock: "5" })) form.set(key, value);
  const { url } = await updateProductAction(form).catch((e) => e);
  const { pathname, searchParams } = new URL(url, "http://localhost");
  return { pathname, ...Object.fromEntries(searchParams) };
}

test("保存に失敗したら、入力した在庫と、開いた時の在庫を画面に戻す", async () => {
  result = { ok: false, message: "保存できません" };
  assert.deepEqual(await save(), { pathname: "/admin/products/p1", error: "保存できません", stock: "10", loadedStock: "5" });
});

test("保存できたら、入力した在庫は戻さない（今の在庫を出す）", async () => {
  result = { ok: true };
  assert.deepEqual(await save(), { pathname: "/admin/products/p1", done: "商品を保存しました" });
});
