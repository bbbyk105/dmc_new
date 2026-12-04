import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { findSecretsInPublicEnv } from "./lib/public-env";

// NEXT_PUBLIC_ に秘密の鍵が入っていたら、ブラウザに出る前にビルドを止める
const leaked = findSecretsInPublicEnv(process.env);
if (leaked.length > 0) {
  throw new Error(
    `${leaked.join(", ")} に秘密の鍵（Supabase の secret / service_role）が入っています。NEXT_PUBLIC_ の値はブラウザに出るので、公開用の鍵（publishable）を入れてください`,
  );
}

const withNextIntl = createNextIntlPlugin("./i18n.ts");

const nextConfig: NextConfig = {
  // ロケールのない URL（/about など）と末尾スラッシュは proxy.ts でまとめて 1 回のリダイレクトにする。
  // Next 本体の末尾スラッシュの 308 が先に走ると /about/ → /about → /ja/about と 2 回になるので止める。
  // proxy の matcher の外（/api/*、/sitemap.xml などの拡張子つき）は末尾スラッシュを外さなくなる（/sitemap.xml/ が 200 になる）が、
  // 外から使われる URL ではないので許容する
  skipTrailingSlashRedirect: true,
  // next dev が AI 向けの AGENTS.md を自動で作らないようにする（AGENTS.md は人が書く指示の置き場として使う）
  agentRules: false,
  // Vercel の Hobby は画像の変換が 30 日で 5,000 回まで。変換は「元画像 × 幅 × 画質 × 形式」の組ごとに、
  // キャッシュの期限が切れるたびに数えられるので、組を減らしてキャッシュを長く持つ（lib/vercel-usage.test.mjs）
  images: {
    // AVIF と WebP の両方だと同じ画像を 2 回変換する。WebP だけにする（Next の既定と同じ）
    formats: ["image/webp"],
    // Next の既定の 8 種。2560・3200 は 3840 で足りる
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    qualities: [75, 85],
    remotePatterns: [
      {
        // microCMS のアイキャッチ・本文画像
        protocol: "https",
        hostname: "images.microcms-assets.io",
      },
      {
        protocol: "https",
        hostname: "hexahlchflqtbohyshxy.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "hexahlchflqtbohyshxy.supabase.co",
        port: "",
        pathname: "/storage/v1/render/image/public/**",
      },
    ],
    // 変換した画像を 31 日持つ（60 秒だと、期限が切れるたびに変換し直していた）。
    // 再デプロイでは消えないので、public/ の画像を差し替えるときはファイル名を変える
    minimumCacheTTL: 2678400,
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
};

export default withNextIntl(nextConfig);
