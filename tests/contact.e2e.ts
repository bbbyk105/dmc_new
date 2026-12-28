import { describe, test } from "@e2e-dev/web";
import { expect } from "e2e";

/** お問い合わせの送信。テストでは MAIL_MODE=log なので、メールは送らずにログへ出す */
describe("お問い合わせ", () => {
  // 流すたびに別の利用者として送る（続けて流しても、前の回の送信に影響されないように）
  const run = Date.now();

  test("内容がそろっていれば受け付ける（メールはログへ出し、送らない）", async ({ app }) => {
    const res = await fetch(new URL("/api/contact", app.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-real-ip": `e2e-${run}` },
      body: JSON.stringify({
        name: "E2E 太郎",
        email: `e2e-${run}@dmc.test`,
        phone: "",
        service: "chloe",
        message: "テストのお問い合わせです。",
        locale: "ja",
      }),
    });
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
  });

  test("メールアドレスが正しくなければ受け付けない", async ({ app }) => {
    const res = await fetch(new URL("/api/contact", app.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "E2E", email: "not-an-email", phone: "", service: "", message: "x", locale: "ja" }),
    });
    expect(res.status).toBe(400);
  });

  test("続けて送りすぎて断られたら、時間をおくか電話で、と案内する", async ({ app, screen, browser }) => {
    await app.open("/ja/contact");
    await screen.getByLabel("お名前", { exact: false }).fill("E2E 太郎");
    await screen.getByLabel("メールアドレス", { exact: false }).fill("e2e@dmc.test");
    await screen.getByLabel("お問い合わせ内容", { exact: false }).fill("テストのお問い合わせです。");
    // 本当に上限まで送らずに、断られたときの返事だけを差し替える
    await browser.evaluate(() => {
      window.fetch = async () => Response.json({ success: false, error: "Too many requests" }, { status: 429 });
      return null;
    });
    await screen.getByRole("button", "送信する").tap();
    await expect(screen.getByText("1時間ほどおいてから", { exact: false })).toBeVisible();
  });
});
