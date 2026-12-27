// お問い合わせの API（app/api/contact/route.ts）。node --test で流す（npm run test:unit）。メールは送らない
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { stubModules } from "../test-support/stub-modules.mjs";

let sent = [];
/** 送信の回数の記録（take_contact_slot）の返事 */
let slot;
let slotCalls = [];
let hang;
let abort;
/** この宛先へのメールだけ失敗させる */
let failTo;
stubModules({
  "@/lib/supabase-admin": {
    supabaseAdmin: () => ({
      rpc: (name, args) => {
        slotCalls.push({ name, args });
        // 応答しないデータベースは、呼ぶ側が打ち切る（abortSignal）まで返らない
        const reply = new Promise((resolve) => {
          if (!hang) resolve(name === "take_contact_slot" ? slot : { data: null, error: null });
          else abort = () => resolve({ data: null, error: { message: "aborted" } });
        });
        return Object.assign(reply, {
          abortSignal: (signal) => {
            signal.addEventListener("abort", () => abort?.());
            return reply;
          },
        });
      },
    }),
  },
  "@/lib/mail/resend": {
    mailFrom: () => "shop@example.com",
    shopInbox: () => "inbox@example.com",
    resendClient: () => ({}),
    sendViaResend: async (mails) => {
      if (mails.some((m) => m.to === failTo)) throw new Error("Resend: down");
      sent.push(...mails);
    },
  },
});
delete process.env.MAIL_MODE;
const { POST } = await import("../../app/api/contact/route.ts");

const valid = {
  name: "山田 花子",
  email: "hanako@example.com",
  phone: "090-1234-5678",
  service: "chloe",
  message: "撮影の相談です。\n2 名です。",
  locale: "ja",
};
const post = (body) =>
  POST(
    new Request("http://localhost/api/contact", {
      method: "POST",
      headers: { "x-real-ip": "203.0.113.5" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  sent = [];
  slot = { data: [{ result: "reply", send_id: 7 }], error: null };
  slotCalls = [];
  hang = false;
  abort = undefined;
  failTo = undefined;
});

for (const locale of ["ja", "en"]) {
  test(`入力の HTML は、お店あて・お客さまあてのどちらのメールでもタグにならない（${locale}）`, async () => {
    const tag = '<a href="https://evil.example">x</a>';
    const res = await post({
      ...valid,
      locale,
      name: tag,
      email: '"<b>"@example.com',
      phone: "<i>1</i>",
      service: "<u>s</u>",
      message: `${tag}<img src=x>`,
    });
    assert.equal(res.status, 200);
    assert.equal(sent.length, 2);
    for (const { html } of sent) assert.doesNotMatch(html, /<a href="https:|<b>|<i>|<u>|<img/);
    assert.ok(sent[1].html.includes("&lt;a href=&quot;https://evil.example&quot;&gt;"));
  });
}

test("件名に入る名前の改行は落とす", async () => {
  const res = await post({ ...valid, name: "山田\r\nBcc: victim@example.com" });
  assert.equal(res.status, 200);
  assert.doesNotMatch(sent[0].subject, /[\r\n]/);
});

test("ふつうの入力は、今までと同じ件名・宛先・本文で送る", async () => {
  const res = await post(valid);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: true, message: "Email sent successfully" });
  const [toShop, toCustomer] = sent;
  assert.equal(toShop.to, "inbox@example.com");
  assert.equal(toShop.replyTo, "hanako@example.com");
  assert.equal(toShop.subject, "【お問い合わせ】山田 花子様より");
  assert.ok(toShop.html.includes('<a href="mailto:hanako@example.com">'));
  assert.ok(toShop.html.includes("撮影の相談です。\n2 名です。"));
  assert.ok(toShop.text.includes("ご希望のサービス: Chloe - レンタルスタジオ"));
  assert.equal(toCustomer.to, "hanako@example.com");
  assert.ok(toCustomer.html.includes("<p>山田 花子 様</p>"));
});

test("国番号や補足、番号 2 つを書いた電話番号でも送れる", async () => {
  for (const phone of ["+81-90-1234-5678 (WhatsApp)", "090-1234-5678 / 055-123-4567"]) {
    assert.equal((await post({ ...valid, phone })).status, 200, phone);
  }
});

test("名前と電話番号の前後の空白は、件名と本文に入れない", async () => {
  const pad = " ".repeat(5000);
  assert.equal((await post({ ...valid, name: `${pad}山田${pad}`, phone: `${pad}090${pad}` })).status, 200);
  assert.equal(sent[0].subject, "【お問い合わせ】山田様より");
  assert.ok(!sent[0].text.includes(pad));
});

test("電話番号とサービスは空でも送れる", async () => {
  assert.equal((await post({ ...valid, phone: "", service: "" })).status, 200);
  const { name, email, message } = valid;
  assert.equal((await post({ name, email, message })).status, 200);
});

for (const [label, over] of [
  ["長すぎる名前", { name: "あ".repeat(101) }],
  ["長すぎるメールアドレス", { email: `${"a".repeat(250)}@example.com` }],
  ["長すぎる電話番号", { phone: "0".repeat(51) }],
  ["長すぎるサービス", { service: "a".repeat(41) }],
  ["長すぎる本文", { message: "あ".repeat(5001) }],
  ["文字列でない名前", { name: { a: 1 } }],
  ["文字列でない本文", { message: ["x"] }],
  ["文字列でない電話番号", { phone: { a: 1 } }],
  ["文字列でないサービス", { service: ["x"] }],
]) {
  test(`${label}は 400 で、送らない`, async () => {
    const res = await post({ ...valid, ...over });
    assert.equal(res.status, 400);
    assert.equal(sent.length, 0);
  });
}

test("同じ接続元からの送信が多すぎたら 429 で、送らない", async () => {
  slot = { data: [{ result: "limited", send_id: null }], error: null };
  assert.equal((await post(valid)).status, 429);
  assert.equal(sent.length, 0);
});

test("同じ宛先への自動返信が多すぎたら、お店にだけ送る", async () => {
  slot = { data: [{ result: "no_reply", send_id: 7 }], error: null };
  assert.equal((await post(valid)).status, 200);
  assert.deepEqual(sent.map((m) => m.to), ["inbox@example.com"]);
});

test("回数を確かめられないときは、お問い合わせは通し、自動返信は送らない", async (t) => {
  t.mock.method(console, "error", () => {});
  slot = { data: null, error: { code: "PGRST202", message: "not found" } };
  assert.equal((await post(valid)).status, 200);
  assert.deepEqual(sent.map((m) => m.to), ["inbox@example.com"]);
});

test("回数の記録には IP とメールアドレスをそのまま残さず、大文字小文字の違いは同じ宛先に数える", async () => {
  await post(valid);
  await post({ ...valid, email: "Hanako@Example.com" });
  assert.equal(slotCalls.length, 2);
  assert.equal(slotCalls[0].name, "take_contact_slot");
  assert.doesNotMatch(JSON.stringify(slotCalls), /203\.0\.113\.5|hanako/i);
  assert.deepEqual(slotCalls[0].args, slotCalls[1].args);
});

for (const locale of ["ja", "en"]) {
  test(`自動返信は、返信がお店に届くことと食い違う案内をしない（${locale}）`, async () => {
    await post({ ...valid, locale });
    const reply = sent[1];
    assert.equal(reply.replyTo, "inbox@example.com");
    assert.doesNotMatch(reply.html + reply.text, /返信されても対応できません|do not reply/i);
  });
}

test("英語の自動返信の住所は、HTML とテキストで同じ表記にする", async () => {
  await post({ ...valid, locale: "en" });
  for (const body of [sent[1].html, sent[1].text]) assert.match(body, /1-13 Aratajima-cho, Fuji City/);
});

test("お店へ送れなかった回は、回数に残さず、自動返信も送らない", async (t) => {
  t.mock.method(console, "error", () => {});
  failTo = "inbox@example.com";
  assert.equal((await post(valid)).status, 500);
  assert.equal(sent.length, 0);
  assert.deepEqual(slotCalls.at(-1), { name: "release_contact_slot", args: { p_send_id: 7 } });
});

test("自動返信だけ送れなかったら、受け付けた回として数え、成功を返す", async (t) => {
  t.mock.method(console, "error", () => {});
  failTo = "hanako@example.com";
  assert.equal((await post(valid)).status, 200);
  assert.deepEqual(sent.map((m) => m.to), ["inbox@example.com"]);
  assert.deepEqual(slotCalls.map((c) => c.name), ["take_contact_slot"]);
});

test("データベースが応答しなくても、打ち切ってお店へ送る", { timeout: 10_000 }, async (t) => {
  t.mock.method(console, "error", () => {});
  hang = true;
  assert.equal((await post(valid)).status, 200);
  assert.deepEqual(sent.map((m) => m.to), ["inbox@example.com"]);
});

for (const locale of ["ja", "en"]) {
  test(`自動返信のテキスト版にも、返信がお店に届くことを書く（${locale}）`, async () => {
    await post({ ...valid, locale });
    assert.match(sent[1].text, locale === "ja" ? /ご返信いただいた内容は店舗に届きます/ : /your email will reach our shop/);
  });
}
