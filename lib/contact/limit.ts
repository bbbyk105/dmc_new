import "server-only";
import { createHash } from "node:crypto";
import { clientKeyOf } from "@/lib/checkout/ids";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** reply: 自動返信もする / no_reply: お店へだけ送る / limited: 送らない */
export type ContactSlot = "reply" | "no_reply" | "limited";

/**
 * お問い合わせの送信回数の制限（データベースの take_contact_slot）。
 * 回数を確かめられないとき（データベースの不調・マイグレーションの適用前）は、
 * お客さまの問い合わせは止めず、自動返信だけを止める
 */
export async function takeContactSlot(headers: Headers, email: string): Promise<ContactSlot> {
  const emailKey = createHash("sha256").update(`dmc-contact:${email.trim().toLowerCase()}`).digest("hex").slice(0, 32);
  try {
    const { data, error } = await supabaseAdmin().rpc("take_contact_slot", {
      p_client_key: clientKeyOf(headers) ?? "unknown",
      p_email_key: emailKey,
    });
    if (error) throw error;
    return data === "reply" || data === "limited" ? data : "no_reply";
  } catch (error) {
    console.error("[contact] 送信の回数を確かめられませんでした。自動返信は送りません", error);
    return "no_reply";
  }
}
