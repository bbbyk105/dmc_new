// app/components/(contact)/ContactForm.tsx
"use client";

import { motion } from "framer-motion";
import { useLocale } from "next-intl";
import { useState } from "react";
import { MapPin, Phone, Mail, Clock, Car } from "lucide-react";
import { MAX_MESSAGE, MAX_NAME, MAX_PHONE } from "@/lib/contact/validate";

type FormData = {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
};

export default function ContactForm() {
  const locale = useLocale();
  const [formData, setFormData] = useState<FormData>({
    name: "",
    email: "",
    phone: "",
    service: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<"success" | "error" | "limited" | null>(
    null
  );

  const content = {
    ja: {
      title: "お問い合わせ",
      subtitle: "ご予約・ご質問はこちらから",
      note: "ご希望日・人数・ご希望のプラン（花夢／Chloe／カフェ）を添えてお送りいただくと、ご案内がスムーズです。お電話でも受け付けています（11:00〜17:00、水曜定休）。お車でお越しの方は無料駐車場をご利用ください。",
      formHeading: "お問い合わせフォーム",
      form: {
        name: "お名前",
        email: "メールアドレス",
        phone: "電話番号",
        service: "ご希望のサービス",
        message: "お問い合わせ内容",
        submit: "送信する",
        submitting: "送信中...",
        namePlaceholder: "山田 太郎",
        emailPlaceholder: "example@email.com",
        phonePlaceholder: "090-1234-5678",
        messagePlaceholder: "ご質問やご要望をお聞かせください",
      },
      services: [
        { value: "", label: "選択してください" },
        { value: "camu", label: "花夢 (CAMU) - 着物撮影" },
        { value: "chloe", label: "Chloe - レンタルスタジオ" },
        { value: "cafe", label: "アンティークカフェ" },
        { value: "other", label: "その他" },
      ],
      info: {
        title: "店舗情報",
        address: {
          label: "住所",
          value: "〒417-0043\n静岡県富士市荒田島町1-13 ラシェット1",
        },
        parking: { label: "駐車場", value: "駐車場あり（無料）" },
        phone: { label: "電話番号", value: "+81-545-55-4550" },
        email: { label: "メール", value: "dmc.fuji0823@gmail.com" },
        hours: { label: "営業時間", value: "11:00〜17:00\n定休日: 水曜日" },
      },
      success: {
        title: "送信完了",
        message:
          "お問い合わせありがとうございます。2営業日以内にご連絡させていただきます。",
      },
      error: {
        title: "送信エラー",
        message:
          "送信に失敗しました。お手数ですが、もう一度お試しいただくか、お電話にてお問い合わせください。",
        limited:
          "続けて送信されたため、受け付けられませんでした。1時間ほどおいてからもう一度お送りいただくか、お電話にてお問い合わせください。",
      },
    },
    en: {
      title: "Contact Us",
      subtitle: "Get in touch for reservations and inquiries",
      note: "Include your preferred date, number of guests, and plan (CAMU / Chloe / Café) so we can reply with details. Phone inquiries are welcome during opening hours (11:00–17:00, closed Wednesdays). Free parking is available if you come by car.",
      formHeading: "Inquiry Form",
      form: {
        name: "Name",
        email: "Email",
        phone: "Phone",
        service: "Service",
        message: "Message",
        submit: "Send Message",
        submitting: "Sending...",
        namePlaceholder: "John Doe",
        emailPlaceholder: "example@email.com",
        phonePlaceholder: "+81-90-1234-5678",
        messagePlaceholder: "Tell us about your inquiry",
      },
      services: [
        { value: "", label: "Select a service" },
        { value: "camu", label: "CAMU - Ceremonial Kimono Photography" },
        { value: "chloe", label: "Chloe - Rental Studio" },
        { value: "cafe", label: "Antique Cafe" },
        { value: "other", label: "Other" },
      ],
      info: {
        title: "Studio Information",
        address: {
          label: "Address",
          value: "1-13 Aratajima-cho, Fuji City, Shizuoka 417-0043, Japan",
        },
        parking: { label: "Parking", value: "Free parking available" },
        phone: { label: "Phone", value: "+81-545-55-4550" },
        email: { label: "Email", value: "dmc.fuji0823@gmail.com" },
        hours: {
          label: "Business Hours",
          value: "11:00–17:00\nClosed: Wednesday",
        },
      },
      success: {
        title: "Message Sent",
        message:
          "Thank you for contacting us. We will respond within 2 business days.",
      },
      error: {
        title: "Send Error",
        message:
          "Failed to send message. Please try again or contact us by phone.",
        limited:
          "We've received several messages from you in a short time. Please try again in about an hour, or contact us by phone.",
      },
    },
  } as const;

  const t = content[(locale as "ja" | "en") ?? "ja"] ?? content.ja;

  // ✅ 型を正しく付け直し（ここが原因）
  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name as keyof FormData]: value }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus(null);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, locale }),
      });

      if (response.status === 429) {
        setSubmitStatus("limited");
        return;
      }
      const data = await response.json();
      if (!response.ok)
        throw new Error(data?.error || "Failed to send message");

      setSubmitStatus("success");
      setFormData({ name: "", email: "", phone: "", service: "", message: "" });
    } catch {
      setSubmitStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <section className="border-b border-border bg-background py-20">
        <div className="container mx-auto px-6 lg:px-12">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="text-center"
          >
            <h1 className="mb-6 font-serif text-4xl font-light tracking-wide text-text md:text-5xl">
              {t.title}
            </h1>
            <div className="mx-auto mb-6 h-px w-16 bg-text" />
            <p className="text-base text-text-muted md:text-lg">{t.subtitle}</p>
            <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-text-muted">
              {t.note}
            </p>
          </motion.div>
        </div>
      </section>

      <section className="py-20">
        <div className="container mx-auto px-6 lg:px-12">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:gap-16">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
            >
              <form
                onSubmit={handleSubmit}
                className="space-y-6 border border-border bg-surface p-8 shadow-lg shadow-text/5 md:p-10"
              >
                <div className="mb-2">
                  <h2 className="font-serif text-2xl font-light tracking-wide text-text md:text-3xl">
                    {t.formHeading}
                  </h2>
                  <div className="mt-3 h-px w-12 bg-text" />
                </div>

                <div>
                  <label
                    htmlFor="name"
                    className="mb-2 block font-light tracking-wide text-text-muted"
                  >
                    {t.form.name}
                    <span className="ml-1 text-text-muted">*</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    maxLength={MAX_NAME}
                    value={formData.name}
                    onChange={handleChange}
                    required
                    placeholder={t.form.namePlaceholder}
                    autoComplete="name"
                    className="w-full border border-border bg-surface px-4 py-3 text-text transition-colors focus:border-text focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block font-light tracking-wide text-text-muted"
                  >
                    {t.form.email}
                    <span className="ml-1 text-text-muted">*</span>
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    maxLength={254}
                    value={formData.email}
                    onChange={handleChange}
                    required
                    placeholder={t.form.emailPlaceholder}
                    autoComplete="email"
                    className="w-full border border-border bg-surface px-4 py-3 text-text transition-colors focus:border-text focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="phone"
                    className="mb-2 block font-light tracking-wide text-text-muted"
                  >
                    {t.form.phone}
                  </label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    maxLength={MAX_PHONE}
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder={t.form.phonePlaceholder}
                    autoComplete="tel"
                    className="w-full border border-border bg-surface px-4 py-3 text-text transition-colors focus:border-text focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="service"
                    className="mb-2 block font-light tracking-wide text-text-muted"
                  >
                    {t.form.service}
                  </label>
                  <select
                    id="service"
                    name="service"
                    value={formData.service}
                    onChange={handleChange}
                    className="w-full border border-border bg-surface px-4 py-3 text-text transition-colors focus:border-text focus:outline-none"
                  >
                    {t.services.map((service) => (
                      <option key={service.value} value={service.value}>
                        {service.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="message"
                    className="mb-2 block font-light tracking-wide text-text-muted"
                  >
                    {t.form.message}
                    <span className="ml-1 text-text-muted">*</span>
                  </label>
                  <textarea
                    id="message"
                    name="message"
                    maxLength={MAX_MESSAGE}
                    value={formData.message}
                    onChange={handleChange}
                    required
                    rows={6}
                    placeholder={t.form.messagePlaceholder}
                    className="w-full resize-none border border-border bg-surface px-4 py-3 text-text transition-colors focus:border-text focus:outline-none"
                  />
                </div>

                <motion.button
                  type="submit"
                  disabled={isSubmitting}
                  whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
                  whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
                  className="btn-primary w-full"
                >
                  {isSubmitting ? t.form.submitting : t.form.submit}
                </motion.button>

                {submitStatus === "success" && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="border-l border-text bg-background p-4"
                  >
                    <p className="font-medium text-text">
                      {t.success.title}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      {t.success.message}
                    </p>
                  </motion.div>
                )}

                {(submitStatus === "error" || submitStatus === "limited") && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="border-l border-text bg-background p-4"
                  >
                    <p className="font-medium text-text">{t.error.title}</p>
                    <p className="mt-1 text-sm text-text-muted">
                      {submitStatus === "limited"
                        ? t.error.limited
                        : t.error.message}
                    </p>
                  </motion.div>
                )}
              </form>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
              className="space-y-8"
            >
              <div>
                <h2 className="mb-8 font-serif text-3xl font-light tracking-wide text-text">
                  {t.info.title}
                </h2>
                <div className="h-px w-12 bg-text" />
              </div>

              <div className="space-y-8 border border-border bg-surface p-8 shadow-lg shadow-text/5">
                <div className="flex gap-4">
                  <MapPin className="mt-1 h-5 w-5 shrink-0 text-text-muted" />
                  <div>
                    <p className="mb-2 font-light tracking-wide text-text">
                      {t.info.address.label}
                    </p>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-text-muted">
                      {t.info.address.value}
                    </p>
                  </div>
                </div>

                <div className="flex gap-4 border-t border-border pt-8">
                  <Car className="mt-1 h-5 w-5 shrink-0 text-text-muted" />
                  <div>
                    <p className="mb-2 font-light tracking-wide text-text">
                      {t.info.parking.label}
                    </p>
                    <p className="text-sm leading-relaxed text-text-muted">
                      {t.info.parking.value}
                    </p>
                  </div>
                </div>

                <div className="flex gap-4 border-t border-border pt-8">
                  <Phone className="mt-1 h-5 w-5 shrink-0 text-text-muted" />
                  <div>
                    <p className="mb-2 font-light tracking-wide text-text">
                      {t.info.phone.label}
                    </p>
                    <a
                      href={`tel:${t.info.phone.value.replace(/[^+\d]/g, "")}`}
                      className="text-sm text-text-muted transition-colors hover:text-text"
                    >
                      {t.info.phone.value}
                    </a>
                  </div>
                </div>

                <div className="flex gap-4 border-t border-border pt-8">
                  <Mail className="mt-1 h-5 w-5 shrink-0 text-text-muted" />
                  <div>
                    <p className="mb-2 font-light tracking-wide text-text">
                      {t.info.email.label}
                    </p>
                    <a
                      href={`mailto:${t.info.email.value}`}
                      className="text-sm text-text-muted transition-colors hover:text-text"
                    >
                      {t.info.email.value}
                    </a>
                  </div>
                </div>

                <div className="flex gap-4 border-t border-border pt-8">
                  <Clock className="mt-1 h-5 w-5 shrink-0 text-text-muted" />
                  <div>
                    <p className="mb-2 font-light tracking-wide text-text">
                      {t.info.hours.label}
                    </p>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-text-muted">
                      {t.info.hours.value}
                    </p>
                  </div>
                </div>
              </div>

              {/* Google Map */}
              <div className="h-[300px] overflow-hidden border border-border shadow-lg shadow-text/10">
                <iframe
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3261.935887267429!2d138.68353227668302!3d35.15821965852564!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x601a2b006bb14195%3A0x5dfbf3ad2e789fda!2zRE1D44OJ44Os44K544Oe44Oz44Kz44O844OJ!5e0!3m2!1sja!2sjp!4v1763086557169!5m2!1sja!2sjp"
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="DMC Photo Studio Location"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  );
}
