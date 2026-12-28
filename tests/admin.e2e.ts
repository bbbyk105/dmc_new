import { afterAll, describe, test } from "@e2e-dev/web";
import { credentials, expect, type App, type Screen } from "e2e";
import { db, freeDate, insertBooking, optionId, removeBookings } from "./support/db";
import { addDays, jstDateString } from "../lib/reserve/schedule.ts";

/**
 * 管理画面。ログインしていない人を入れないことと、電話の予約がサイトの予約と同じ枠を使うこと
 * （重なる時間に登録できず、登録した予約はサイトで満席になる）を確かめる。
 * 管理者のテスト用アカウント（ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD）が手元の Supabase に要る
 */
test.setup("管理画面にログインする", { sessions: ["admin"] }, async ({ app, screen, session, browser }) => {
  const admin = credentials.user("admin");
  await app.open("/admin/login");
  await screen.getByLabel("メールアドレス").fill(admin.username);
  await screen.getByLabel("パスワード").fill(admin.password);
  await screen.getByRole("button", "ログイン").tap();
  await expect(browser).toHaveURL("/admin");
  await session.save("admin");
});

test("ログインしていなければ、管理画面はログインへ送る", async ({ app }) => {
  for (const path of ["/admin", "/admin/orders", "/admin/products"]) {
    const res = await fetch(new URL(path, app.baseUrl), { redirect: "manual" });
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location") ?? "", app.baseUrl).pathname).toBe("/admin/login");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  }
});

describe("電話の予約", { session: "admin" }, () => {
  const created: string[] = [];
  afterAll(async () => {
    const { data } = await db().from("bookings").select("id").eq("customer_name", "E2E 電話");
    await removeBookings([...created, ...((data ?? []) as { id: string }[]).map((b) => b.id)]);
  });

  /** 花夢プランを電話の予約として登録する */
  async function register({ app, screen }: { app: App; screen: Screen }, date: string, time: string) {
    await app.open("/admin/bookings/new");
    await screen.getByLabel("サービス・プラン").selectOption({ label: "花夢（ハナユメ） / 花夢プラン（60分・¥5,000）" });
    await screen.getByLabel("日付").fill(date);
    await screen.getByLabel("開始").selectOption({ value: time });
    await screen.getByLabel("お名前").fill("E2E 電話");
    await screen.getByRole("button", "予約を登録").tap();
  }

  test("過ぎた日時には登録できない", async ({ app, screen }) => {
    await register({ app, screen }, addDays(jstDateString(new Date()), -1), "15:00");
    await expect(screen.getByRole("status")).toHaveText("過ぎた日時には登録できません");
  });

  test("サイトの予約と重なる時間には登録できず、空いている時間は登録できて、サイトでは満席になる", async ({ app, screen }) => {
    // 予約のテスト（tests/reserve.e2e.ts）と同じ日を取り合わないよう、先の日から探す
    const date = await freeDate("kimono", 45);
    const camu = await optionId("camu", "Kimono Experience");
    const web = await insertBooking({ serviceId: "camu", optionId: camu, resource: "kimono", date, time: "12:00", minutes: 180 });
    created.push(web.id);

    // CAMU 12:00〜15:00 と重なる
    await register({ app, screen }, date, "14:00");
    await expect(screen.getByRole("status")).toHaveText("その時間はほかの予約と重なっているか、受付の時間外です");

    await register({ app, screen }, date, "15:00");
    await expect(screen.getByRole("status")).toHaveText("予約を登録しました");

    // サイトの花夢では 15:00 が埋まる
    const hanayume = await optionId("hanayume");
    const res = await fetch(new URL(`/api/reserve/availability?service=hanayume&option=${hanayume}&month=${date.slice(0, 7)}`, app.baseUrl));
    const day = (await res.json()).days[date] as { slots: { time: string; status: string }[] };
    expect(day.slots.find((s) => s.time === "15:00")?.status).toBe("booked");
  });
});

describe("商品の編集", { session: "admin" }, () => {
  const slug = `e2e-stock-${Date.now()}`;
  afterAll(async () => {
    await db().from("products").delete().eq("slug", slug);
  });

  test("在庫を Enter で保存したあと値段だけ直して保存しても、在庫は戻らない。失敗したら入力した在庫が残る", async ({ app, screen }) => {
    const { data, error } = await db().from("products").insert({ slug, name_ja: "E2E 在庫", price: 1000, stock: 5, active: false }).select("id").single();
    if (error) throw new Error(error.message);
    const { id } = data as { id: string };
    const saved = async () => (await db().from("products").select("stock, price").eq("id", id).single()).data;

    await app.open(`/admin/products/${id}`);
    const stock = screen.getByLabel("在庫", { exact: true });
    await stock.fill("10");
    await stock.press("Enter");
    await expect(screen.getByRole("status")).toHaveText("商品を保存しました");
    await expect(stock).toHaveValue("10");

    await screen.getByLabel("値段（税込・円）").fill("1200");
    await screen.getByRole("button", "商品を保存").tap();
    await expect.poll(saved).toEqual({ stock: 10, price: 1200 });

    // 編集のあいだに売れた
    await stock.fill("20");
    await db().from("products").update({ stock: 9 }).eq("id", id);
    await stock.press("Enter");
    await expect(screen.getByText("今の在庫は 9 です")).toBeVisible();
    await expect(stock).toHaveValue("20");
    expect(await saved()).toEqual({ stock: 9, price: 1200 });
  });
});
