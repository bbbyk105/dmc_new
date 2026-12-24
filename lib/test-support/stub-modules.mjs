// node --test から、Next の別名（@/…）と拡張子なしの import を使うファイルを読むための道具。
// 差し替えたいモジュール（Supabase・Stripe・メールなど）は、読み込む前に stubModules に渡す
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = new URL("../../", import.meta.url);
const stubs = (globalThis.__stubModules ??= {});

function withExtension(url) {
  const path = fileURLToPath(url);
  for (const candidate of [path, `${path}.ts`, `${path}/index.ts`]) {
    if (/\.\w+$/.test(candidate) && existsSync(candidate)) return pathToFileURL(candidate).href;
  }
  return url.href;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in stubs || specifier === "server-only") {
      return { url: `stub:${specifier}`, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) return nextResolve(withExtension(new URL(specifier.slice(2), ROOT)), context);
    if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith("file:") && !context.parentURL.includes("/node_modules/")) {
      return nextResolve(withExtension(new URL(specifier, context.parentURL)), context);
    }
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith("stub:")) return nextLoad(url, context);
    const name = url.slice("stub:".length);
    const source = Object.keys(stubs[name] ?? {})
      .map((key) => `export const ${key} = globalThis.__stubModules[${JSON.stringify(name)}][${JSON.stringify(key)}];`)
      .join("\n");
    return { format: "module", source: source || "export {};", shortCircuit: true };
  },
});

/** { "@/lib/stripe": { stripe: () => fake } } のように、モジュールの中身を差し替える */
export function stubModules(modules) {
  Object.assign(stubs, modules);
}
