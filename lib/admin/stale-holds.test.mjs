// 期限切れの仮押さえが残っている時間への、予約の登録・日時の変更（lib/admin/operations.ts）。
// node --test で流す（npm run test:unit）。Supabase・メールには繋がない
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { stubModules } from "../test-support/stub-modules.mjs";

/** 期限切れなのに pending のまま残っている仮押さえ。排他制約（bookings_no_overlap）は期限を見ないので、残っていると重なりになる */
let staleHold;

const write = () => {
  const result = () =>
    staleHold ? { data: null, error: { code: "23P01" } } : { data: { id: "b1" }, error: null };
  const query = {
    eq: () => query,
    select: () => query,
    single: () => query,
    then: (resolve, reject) =>
      Promise.resolve()
        .then(() => {
          const { data, error } = result();
          return { data: data && Object.assign([data], data), error };
        })
        .then(resolve, reject),
  };
  return query;
};
const supabase = {
  from: () => ({ insert: write, update: write }),
  rpc: async (name) => {
    assert.equal(name, "expire_stale_bookings");
    staleHold = false;
    return { data: null, error: null };
  },
};

const OPTION_ID = "00000000-0000-4000-8000-000000000001";
const service = {
  id: "camu",
  resource: "kimono",
  service_options: [{ id: OPTION_ID, duration_minutes: 60, price: 5000, extra_person_price: 0, max_people: 2 }],
};
const unused = () => assert.fail("このテストでは呼ばれない");
stubModules({
  "@/lib/supabase-admin": { supabaseAdmin: () => supabase },
  "@/lib/stripe": { stripe: unused },
  "@/lib/db/reserve": {
    getBooking: async () => ({
      id: "b1",
      status: "confirmed",
      service_id: "camu",
      option_id: OPTION_ID,
      change_count: 0,
      customer_email: "",
    }),
    getService: async () => service,
    // 空きの確認は、期限切れの仮押さえを埋まっている扱いにしない（lib/db/reserve.ts の getBusyRanges）
    isSlotAvailable: async () => true,
  },
  "@/lib/db/shop": { getOrder: unused },
  "@/lib/shop/photo": { toShopPhoto: unused },
  "@/lib/mail/notify": {
    sendBookingCancelled: unused,
    sendBookingRescheduled: unused,
    sendOrderCancelled: unused,
    sendOrderShipped: unused,
  },
});
const { createAdminBooking, rescheduleBooking } = await import("./operations.ts");

beforeEach(() => {
  staleHold = true;
});

test("期限切れの仮押さえが残っている時間にも、予約を登録できる", async () => {
  const result = await createAdminBooking({
    serviceId: "camu",
    optionId: OPTION_ID,
    date: "2999-01-01",
    time: "11:00",
    people: 1,
    name: "山田",
    phone: "",
    email: "",
    note: "",
    locale: "ja",
  });
  assert.deepEqual(result, { ok: true, id: "b1" });
});

test("期限切れの仮押さえが残っている時間へも、日時を変えられる", async () => {
  assert.deepEqual(await rescheduleBooking("b1", "2999-01-01", "11:00"), { ok: true });
});
