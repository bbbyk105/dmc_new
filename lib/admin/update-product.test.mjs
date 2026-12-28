// 商品の編集（lib/admin/operations.ts の updateProduct）。node --test で流す（npm run test:unit）。Supabase には繋がない
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { stubModules } from "../test-support/stub-modules.mjs";

/** データベースにある商品。画面を開いたあとに売れて、在庫が変わることがある */
let product;
let changeBeforeUpdate;

/** products の update().eq()…select() だけをまねる */
function updateProducts(values) {
  const filters = {};
  const run = () => {
    changeBeforeUpdate?.();
    const hit = Object.entries(filters).every(([key, value]) => product[key] === value);
    if (hit) Object.assign(product, values);
    return { data: hit ? [{ id: product.id }] : [], error: null };
  };
  const query = {
    eq: (key, value) => ((filters[key] = value), query),
    select: () => query,
    then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject),
  };
  return query;
}

/** products の select().eq("id").maybeSingle() だけをまねる */
const selectProduct = () => ({
  eq: (_key, id) => ({ maybeSingle: async () => ({ data: product.id === id ? { id } : null, error: null }) }),
});

const unused = () => assert.fail("このテストでは呼ばれない");
stubModules({
  "@/lib/supabase-admin": { supabaseAdmin: () => ({ from: () => ({ update: updateProducts, select: selectProduct }) }) },
  "@/lib/stripe": { stripe: unused },
  "@/lib/db/reserve": { getBooking: unused, getService: unused, isSlotAvailable: unused },
  "@/lib/db/shop": { getOrder: unused },
  "@/lib/shop/photo": { toShopPhoto: unused },
  "@/lib/mail/notify": {
    sendBookingCancelled: unused,
    sendBookingRescheduled: unused,
    sendOrderCancelled: unused,
    sendOrderShipped: unused,
  },
});
const { updateProduct } = await import("./operations.ts");

const input = (over) => ({
  slug: "obi",
  nameJa: "帯",
  nameEn: "",
  descriptionJa: "",
  descriptionEn: "",
  price: 1000,
  stock: 5,
  sort: 0,
  active: true,
  ...over,
});

beforeEach(() => {
  product = { id: "p1", stock: 5, price: 1000 };
  changeBeforeUpdate = undefined;
});

test("在庫を触らずに保存したら、編集のあいだに売れた分を戻さない", async () => {
  changeBeforeUpdate = () => (product.stock = 3);
  assert.deepEqual(await updateProduct("p1", input({ price: 1200 }), 5), { ok: true });
  assert.equal(product.price, 1200);
  assert.equal(product.stock, 3);
});

test("在庫を変えて保存する直前に売れていたら、保存せずに知らせる", async () => {
  changeBeforeUpdate = () => (product.stock = 4);
  const result = await updateProduct("p1", input({ stock: 10, price: 1200 }), 5);
  assert.equal(product.stock, 4);
  assert.equal(product.price, 1000);
  assert.equal(result.ok, false);
  assert.match(result.message, /在庫/);
});

test("開いた時から在庫が変わっていなければ、入れた在庫で保存する", async () => {
  assert.deepEqual(await updateProduct("p1", input({ stock: 10 }), 5), { ok: true });
  assert.equal(product.stock, 10);
});

test("開いた時の在庫が分からなければ、保存しない", async () => {
  const result = await updateProduct("p1", input({ stock: 10 }), NaN);
  assert.equal(result.ok, false);
  assert.equal(product.stock, 5);
});

test("商品が無くなっていたら、在庫が変わったとは言わない", async () => {
  changeBeforeUpdate = () => (product.id = "deleted");
  for (const stock of [5, 10]) {
    const result = await updateProduct("p1", input({ stock }), 5);
    assert.deepEqual(result, { ok: false, message: "商品が見つかりません" });
  }
});
