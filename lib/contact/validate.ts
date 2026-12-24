/**
 * お問い合わせフォームから届いた値の確認。サーバー（/api/contact）で使う。
 * 名前・メール・電話の上限は、予約フォーム（lib/reserve/validate.ts）と同じ
 */
import { isEmail } from "../reserve/validate.ts";

export type ContactRequest = {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
  locale: string;
};

const MAX_NAME = 100;
const MAX_PHONE = 20;
const MAX_SERVICE = 40;
const MAX_MESSAGE = 5000;

/** 省略できる項目。無ければ空、文字列でなければ null */
function optionalText(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : null;
}

export function parseContactRequest(
  body: unknown,
): { ok: true; value: ContactRequest } | { ok: false; errors: string[] } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: string[] = [];

  // 名前は件名にも入るので、改行を空白にする
  const name = typeof b.name === "string" ? b.name.replace(/[\r\n]+/g, " ") : "";
  if (name.trim().length === 0) errors.push("Name is required");
  if (name.trim().length > MAX_NAME) errors.push(`Name is too long (max ${MAX_NAME} characters)`);

  const email = typeof b.email === "string" ? b.email : "";
  if (!isEmail(email)) errors.push("Valid email is required");

  const phone = optionalText(b.phone);
  if (phone === null || phone.trim().length > MAX_PHONE) errors.push("Valid phone is required");

  const service = optionalText(b.service);
  if (service === null || service.length > MAX_SERVICE) errors.push("Valid service is required");

  const message = typeof b.message === "string" ? b.message : "";
  if (message.trim().length === 0) errors.push("Message is required");
  if (message.length > MAX_MESSAGE) errors.push(`Message is too long (max ${MAX_MESSAGE} characters)`);

  if (errors.length > 0 || phone === null || service === null) return { ok: false, errors };
  const locale = typeof b.locale === "string" ? b.locale : "";
  return { ok: true, value: { name, email, phone, service, message, locale } };
}
