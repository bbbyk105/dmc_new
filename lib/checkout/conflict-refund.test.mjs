// 支払いの途中で枠が取られた予約の自動返金（Stripe の Webhook から）。
// node --test で流す（npm run test:unit）。Stripe・Supabase・メールには繋がない
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { stubModules } from "../test-support/stub-modules.mjs";

const AMOUNT = 10000;
const DAY_MS = 24 * 60 * 60 * 1000;
let now;
let booking;
let charge;
let mails;
let failGetBooking;
let failUpdate;
let refuseRefund;

/** Stripe の返金のまね: 同じ冪等キーは（24 時間は）最初の結果を返し、全額返金ずみなら断る */
const refunds = {
  async create({ payment_intent }, { idempotencyKey }) {
    assert.equal(payment_intent, "pi_1");
    charge.calls.push(idempotencyKey);
    if (refuseRefund) throw Object.assign(new Error("refused"), { code: refuseRefund });
    const used = charge.keys.get(idempotencyKey);
    if (used !== undefined && now - used < DAY_MS) return { id: "re_1" };
    if (charge.refunded >= AMOUNT) throw Object.assign(new Error("already"), { code: "charge_already_refunded" });
    charge.refunded += AMOUNT;
    charge.keys.set(idempotencyKey, now);
    return { id: "re_1" };
  },
};

/** データベースの confirm_booking（枠が埋まっていれば conflict で取り消し、次からは cancelled） */
async function rpc(name) {
  assert.equal(name, "confirm_booking");
  if (booking.status === "cancelled") return { data: [{ result: "cancelled", booking_id: "b1" }], error: null };
  Object.assign(booking, { status: "cancelled", cancel_reason: "conflict" });
  return { data: [{ result: "conflict", booking_id: "b1" }], error: null };
}

function update(values) {
  const filters = {};
  const run = () => {
    if (failUpdate) return { data: null, error: new Error("db down") };
    const hit = Object.entries(filters).every(([key, value]) => booking[key] === value);
    if (hit) Object.assign(booking, values);
    return { data: hit ? [{ id: booking.id }] : [], error: null };
  };
  const query = {
    eq: (key, value) => ((filters[key] = value), query),
    select: () => query,
    then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject),
  };
  return query;
}

const session = { id: "cs_1", payment_status: "paid", payment_intent: "pi_1", metadata: { kind: "booking" } };
const unused = () => assert.fail("このテストでは呼ばれない");
stubModules({
  "@/lib/supabase-admin": { supabaseAdmin: () => ({ rpc, from: () => ({ update }) }) },
  "@/lib/stripe": {
    CHECKOUT_MINUTES: 31,
    HOLD_MINUTES: 32,
    paymentIntentId: (s) => s.payment_intent,
    stripe: () => ({
      refunds,
      webhooks: { constructEvent: () => ({ type: "checkout.session.completed", data: { object: session } }) },
    }),
  },
  "@/lib/db/reserve": {
    getService: unused,
    isSlotAvailable: unused,
    getBooking: async () => {
      if (failGetBooking) throw new Error("途中で止まった");
      return { ...booking };
    },
  },
  "@/lib/checkout/order": { completeOrderSession: unused, expireOrderSession: unused },
  "@/lib/mail/notify": {
    sendBookingConfirmed: unused,
    sendBookingConflictRefunded: async (_, refunded) => mails.push(refunded),
  },
});
process.env.STRIPE_WEBHOOK_SECRET = "dummy";
const { POST } = await import("../../app/api/stripe/webhook/route.ts");
const { completeBookingSession } = await import("./booking.ts");

const webhook = async () =>
  (await POST(new Request("http://localhost/", { method: "POST", headers: { "stripe-signature": "s" }, body: "{}" }))).status;

beforeEach(() => {
  now = 0;
  booking = { id: "b1", code: "R-1", status: "expired", cancel_reason: null, amount: AMOUNT, refunded_amount: 0 };
  charge = { refunded: 0, keys: new Map(), calls: [] };
  mails = [];
  failGetBooking = failUpdate = false;
  refuseRefund = null;
});

test("枠が取られていたら、全額を一度だけ返金してメールを一度だけ送る（再送されても増えない）", async () => {
  assert.equal(await webhook(), 200);
  assert.equal(await webhook(), 200);
  assert.equal(charge.refunded, AMOUNT);
  assert.equal(booking.refunded_amount, AMOUNT);
  assert.deepEqual(mails, [true]);
});

test("取り消したあと、返金の前に止まったら、Webhook の再送で返金する", async () => {
  failGetBooking = true;
  assert.equal(await webhook(), 500);
  assert.equal(charge.refunded, 0);

  failGetBooking = false;
  assert.equal(await webhook(), 200);
  assert.equal(charge.refunded, AMOUNT);
  assert.equal(booking.refunded_amount, AMOUNT);
  assert.deepEqual(mails, [true]);
  assert.deepEqual(charge.calls, ["booking-conflict-refund-b1"]);
});

for (const [label, wait] of [
  ["すぐの再送（冪等キーが効く）", 60_000],
  ["冪等キーの切れた 2 日後の再送（返金ずみと断られる）", 2 * DAY_MS],
]) {
  test(`返金したあと記録の前に止まっても、二重に返金しない: ${label}`, async () => {
    failUpdate = true;
    assert.equal(await webhook(), 500);
    assert.equal(charge.refunded, AMOUNT);

    failUpdate = false;
    now += wait;
    assert.equal(await webhook(), 200);
    assert.equal(charge.refunded, AMOUNT);
    assert.equal(booking.refunded_amount, AMOUNT);
    assert.deepEqual(mails, [true]);
    assert.equal(new Set(charge.calls).size, 1);
  });
}

test("完了ページと Webhook が同時に来ても、返金とメールは一度だけ", async () => {
  await Promise.all([completeBookingSession(session), webhook()]);
  assert.equal(charge.refunded, AMOUNT);
  assert.deepEqual(mails, [true]);
});

test("ほかが返金の途中なら「返金に失敗」のメールを出さず、再送に任せる", async () => {
  refuseRefund = "idempotency_key_in_use";
  assert.equal(await webhook(), 500);
  assert.deepEqual(mails, []);
});

test("Stripe が返金を断ったら、今までどおり失敗のお知らせを送る", async () => {
  refuseRefund = "insufficient_funds";
  assert.equal(await webhook(), 200);
  assert.equal(booking.refunded_amount, 0);
  assert.deepEqual(mails, [false]);
});

test("完了ページからの返金に失敗しても失敗のお知らせは出さず、Webhook が返金して一度だけ知らせる", async () => {
  refuseRefund = "insufficient_funds";
  await completeBookingSession(session);
  assert.equal(booking.refunded_amount, 0);
  assert.deepEqual(mails, []);

  refuseRefund = null;
  assert.equal(await webhook(), 200);
  assert.equal(charge.refunded, AMOUNT);
  assert.deepEqual(mails, [true]);
});

test("お店が取り消した予約と、完了ページの読み直しでは、返金しない", async () => {
  Object.assign(booking, { status: "cancelled", cancel_reason: "admin" });
  assert.equal(await webhook(), 200);
  Object.assign(booking, { cancel_reason: "conflict" });
  await completeBookingSession(session);
  assert.equal(charge.calls.length, 0);
  assert.deepEqual(mails, []);
});
