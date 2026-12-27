import "server-only";
import { createHash } from "node:crypto";
import { clientKeyOf } from "@/lib/checkout/ids";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * result … reply: 自動返信もする / no_reply: お店へだけ送る / limited: 送らない
 * sendId … 回数の記録の番号（記録できなかったときは null）
 */
export type ContactSlot = { result: "reply" | "no_reply" | "limited"; sendId: number | null };

/** データベースを待つ時間の上限。応答しなくても、お問い合わせをお店へ送れるように */
const DB_TIMEOUT_MS = 3000;

/**
 * お問い合わせの送信回数の制限（データベースの take_contact_slot）。
 * 回数を確かめられないとき（データベースの不調・マイグレーションの適用前）は、
 * お客さまの問い合わせは止めず、自動返信だけを止める
 */
export async function takeContactSlot(headers: Headers, email: string): Promise<ContactSlot> {
  const emailKey = createHash("sha256").update(`dmc-contact:${email.trim().toLowerCase()}`).digest("hex").slice(0, 32);
  try {
    const { data, error } = await supabaseAdmin()
      .rpc("take_contact_slot", {
        p_client_key: clientKeyOf(headers) ?? "unknown",
        p_email_key: emailKey,
      })
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw error;
    const [row] = data as { result: ContactSlot["result"]; send_id: number | null }[];
    return { result: row.result, sendId: row.send_id };
  } catch (error) {
    console.error("[contact] 送信の回数を確かめられませんでした。自動返信は送りません", error);
    return { result: "no_reply", sendId: null };
  }
}

/** お店へ送れなかった回を、回数から除く。失敗しても、お客さまへの返事は変えない */
export async function releaseContactSlot(sendId: number | null): Promise<void> {
  if (sendId === null) return;
  try {
    const { error } = await supabaseAdmin()
      .rpc("release_contact_slot", { p_send_id: sendId })
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw error;
  } catch (error) {
    console.error("[contact] 送れなかった回の記録を消せませんでした", error);
  }
}
