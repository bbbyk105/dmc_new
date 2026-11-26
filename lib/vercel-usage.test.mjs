// node --test で流す（npm run test:unit）
// Vercel（Hobby）の使用量が上限に近づいた原因（2026-11-26 に確認）を戻さないためのテスト。
// - 画像の変換（Image Transformations）は、キャッシュの期限が切れるたびにやり直しで数えられる
// - ISR の再生成は、そのたびに関数の CPU（Fluid Active CPU）を使う
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const nextConfig = readFileSync(join(root, "next.config.ts"), "utf8");

const THIRTY_ONE_DAYS = 60 * 60 * 24 * 31;
const ONE_HOUR = 60 * 60;

/** 在庫を出すページ。購入では作り直さないので、売り切れを早く出すために短いまま */
const SHORT_REVALIDATE_ALLOWED = new Set([
  "app/[locale]/shop/page.tsx",
  "app/[locale]/shop/[slug]/page.tsx",
]);

function routeFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return routeFiles(p);
    return /^(page|layout|route|sitemap)\.tsx?$/.test(e.name) ? [p] : [];
  });
}

test("最適化した画像のキャッシュを 31 日持つ（短いと期限が切れるたびに変換し直す）", () => {
  const m = nextConfig.match(/minimumCacheTTL:\s*(\d+)/);
  assert.ok(m, "next.config.ts に images.minimumCacheTTL がない");
  assert.ok(Number(m[1]) >= THIRTY_ONE_DAYS, `minimumCacheTTL が ${m[1]} 秒`);
});

test("画像の形式は 1 つにする（AVIF と WebP の両方だと、同じ画像を 2 回変換する）", () => {
  const m = nextConfig.match(/formats:\s*\[([^\]]*)\]/);
  if (!m) return; // 書かなければ Next の既定（WebP だけ）
  const formats = m[1].split(",").map((s) => s.trim()).filter(Boolean);
  assert.equal(formats.length, 1, `formats が ${formats.join(", ")}`);
});

test("画像の幅の候補を Next の既定（8 種）より増やさない（幅ごとに変換が増える）", () => {
  const m = nextConfig.match(/deviceSizes:\s*\[([^\]]*)\]/);
  if (!m) return;
  const sizes = m[1].split(",").map((s) => s.trim()).filter(Boolean);
  assert.ok(sizes.length <= 8, `deviceSizes が ${sizes.length} 種`);
});

test("ISR の再生成は 1 時間以上あける（在庫を出すページを除く）", () => {
  const short = routeFiles(join(root, "app"))
    .map((file) => {
      const m = readFileSync(file, "utf8").match(/export const revalidate = (\d+)/);
      return m ? { file: relative(root, file), seconds: Number(m[1]) } : null;
    })
    .filter((r) => r && r.seconds < ONE_HOUR && !SHORT_REVALIDATE_ALLOWED.has(r.file));
  assert.deepEqual(short, []);
});
