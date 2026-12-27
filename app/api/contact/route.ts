import { NextRequest, NextResponse } from "next/server";
import { createContactEmailTemplate, createAutoReplyTemplate } from "@/lib/email";
import { takeContactSlot } from "@/lib/contact/limit";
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

    const slot = await takeContactSlot(request.headers, body.email);
    if (slot === "limited") {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }

    const contactEmail = createContactEmailTemplate(body);
    const autoReply = createAutoReplyTemplate(body.name, body.locale);
    const mails = [
      // お店へ（返信するとお客さまに届く）
      { to: shopInbox(), subject: contactEmail.subject, text: contactEmail.text, html: contactEmail.html, replyTo: body.email },
      // お客さまへの自動返信（返信するとお店に届く）
      ...(slot === "reply"
        ? [{ to: body.email, subject: autoReply.subject, text: autoReply.text, html: autoReply.html, replyTo: shopInbox() }]
        : []),
    ];

    // 手元の確認では送らずにログへ出す（予約・注文のメールと同じ）
    if (process.env.MAIL_MODE === "log") {
      for (const m of mails) console.info(`[mail] to=${m.to} subject=${m.subject}`);
      return NextResponse.json({ success: true, message: "Email logged" }, { status: 200 });
    }

    // メールは Resend で送る（RESEND_API_KEY が無いと送れない）
    const client = resendClient();
    if (!client) {
      return NextResponse.json(
        {
          success: false,
          error: "Server configuration error",
        },
        { status: 500 }
      );
    }

    await sendViaResend(mails, { client, from: mailFrom() });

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
