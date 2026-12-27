import { NextRequest, NextResponse } from "next/server";
import { createContactEmailTemplate, createAutoReplyTemplate } from "@/lib/email";
import { releaseContactSlot, takeContactSlot } from "@/lib/contact/limit";
import { parseContactRequest } from "@/lib/contact/validate";
import { mailFrom, resendClient, sendViaResend, shopInbox } from "@/lib/mail/resend";

export async function POST(request: NextRequest) {
  try {
    const parsed = parseContactRequest(await request.json());
    if (!parsed.ok) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: parsed.errors,
        },
        { status: 400 }
      );
    }
    const body = parsed.value;

    // メールは Resend で送る（RESEND_API_KEY が無いと送れない）。手元の確認では送らずにログへ出す（予約・注文のメールと同じ）
    const logOnly = process.env.MAIL_MODE === "log";
    const client = logOnly ? null : resendClient();
    if (!logOnly && !client) {
      return NextResponse.json(
        {
          success: false,
          error: "Server configuration error",
        },
        { status: 500 }
      );
    }

    const slot = await takeContactSlot(request.headers, body.email);
    if (slot.result === "limited") {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }

    const contactEmail = createContactEmailTemplate(body);
    const autoReply = createAutoReplyTemplate(body.name, body.locale);
    // お店へ（返信するとお客さまに届く）
    const toShop = { to: shopInbox(), subject: contactEmail.subject, text: contactEmail.text, html: contactEmail.html, replyTo: body.email };
    // お客さまへの自動返信（返信するとお店に届く）
    const toCustomer =
      slot.result === "reply"
        ? { to: body.email, subject: autoReply.subject, text: autoReply.text, html: autoReply.html, replyTo: shopInbox() }
        : null;

    if (!client) {
      for (const m of [toShop, toCustomer]) if (m) console.info(`[mail] to=${m.to} subject=${m.subject}`);
      return NextResponse.json({ success: true, message: "Email logged" }, { status: 200 });
    }

    try {
      await sendViaResend([toShop], { client, from: mailFrom() });
    } catch (error) {
      await releaseContactSlot(slot.sendId);
      throw error;
    }

    // お店には届いているので、自動返信だけ失敗しても受け付けたことにする（送り直しで二重に届かないように）
    if (toCustomer) {
      try {
        await sendViaResend([toCustomer], { client, from: mailFrom() });
      } catch (error) {
        console.error("[contact] 自動返信を送れませんでした", error);
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "Email sent successfully",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Contact form error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to send email",
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
