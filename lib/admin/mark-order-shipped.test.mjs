// 発送済みの操作（lib/admin/operations.ts）。node --test で流す（npm run test:unit）。Supabase・メールには繋がない
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { stubModules } from "../test-support/stub-modules.mjs";

/** status は、画面で読んだあとに別の操作で変わることがある */
let order;
let changeBeforeUpdate;
let shippedMails;

/** orders の update().eq().eq().select() だけをまねる */
function updateOrders(values) {
  const filters = {};
  const run = () => {
    changeBeforeUpdate?.();
    const hit = Object.entries(filters).every(([key, value]) => order[key] === value);
    if (hit) Object.assign(order, values);
    return { data: hit ? [{ id: order.id }] : [], error: null };
  };
  const query = {
    eq: (key, value) => ((filters[key] = value), query),
    select: () => query,
    then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject),
  };
  return query;
}

const unused = () => assert.fail("このテストでは呼ばれない");
stubModules({
  "@/lib/supabase-admin": { supabaseAdmin: () => ({ from: () => ({ update: updateOrders }) }) },
  "@/lib/stripe": { stripe: unused },
  "@/lib/db/reserve": { getBooking: unused, getService: unused, isSlotAvailable: unused },
  "@/lib/db/shop": { getOrder: async () => ({ ...order }) },
  "@/lib/shop/photo": { toShopPhoto: unused },
  "@/lib/mail/notify": {
    sendBookingCancelled: unused,
    sendBookingRescheduled: unused,
    sendOrderCancelled: unused,
    sendOrderShipped: async (o) => shippedMails.push(o),
  },
});
const { markOrderShipped } = await import("./operations.ts");

beforeEach(() => {
  order = { id: "o1", status: "paid", tracking_number: "" };
  changeBeforeUpdate = undefined;
  shippedMails = [];
});

test("支払い済みの注文は、発送済みにしてメールを送る", async () => {
  assert.deepEqual(await markOrderShipped("o1", " 1234 "), { ok: true });
  assert.equal(order.status, "shipped");
  assert.equal(order.tracking_number, "1234");
  assert.equal(shippedMails.length, 1);
});

test("発送済みにする直前に取り消された注文には、発送のメールを送らない", async () => {
  changeBeforeUpdate = () => (order.status = "cancelled");
  const result = await markOrderShipped("o1", "1234");
  assert.equal(shippedMails.length, 0);
  assert.equal(result.ok, false);
  assert.equal(order.status, "cancelled");
});
