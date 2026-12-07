// The interface text that needs translating, for test/i18n.test.js and for whoever translates:
//   node scripts/i18n-keys.js ja      lists, as JSON, the lines public/locales/ja.js lacks or no longer needs
// public/js/i18n.js explains the scheme.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pub = path.join(root, "public");
export const LANG_FILES = ["zh-CN", "zh-TW", "ja", "ko", "es", "pt-BR", "de", "fr", "it"];
// Pages whose own HTML is translated in full. The others are translated where they use shared code
// (the top bar, menus) and otherwise stay English for now.
export const MAIN_PAGES = fs.readdirSync(pub).filter((f) => f.endsWith(".html"));
// HTML text that stays as it is in every language: names and symbols.
const SAME = new Set(["OpenWick", "GitHub", "log", "Cointelegraph, Decrypt"]);

const norm = (s) => s.replace(/\s+/g, " ").trim();
const unescapeHtml = (s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&hellip;/g, "…").replace(/&rsaquo;/g, "›").replace(/&middot;/g, "·");

// The string literals inside every loc(…) and locx(…) call in a source file: the text itself, at
// the call's own level (ternaries included), not the values inside its { placeholders } object.
export function codeKeys(src, file = "") {
  const keys = [];
  // Reads the string or template literal starting at i; returns [text or null, index after it].
  // A template with ${…} in it isn't a line of text (null); its insides are skipped whole.
  const readLiteral = (i) => {
    const q = src[i];
    let j = i + 1, s = "", plain = true;
    while (j < src.length && src[j] !== q) {
      if (src[j] === "\\") { s += { n: "\n", t: "\t" }[src[j + 1]] ?? src[j + 1]; j += 2; continue; }
      if (q === "`" && src[j] === "$" && src[j + 1] === "{") { plain = false; j = skipCode(j + 2, "}"); continue; }
      s += src[j++];
    }
    return [plain ? s : null, j + 1];
  };
  // Skips code up to the closing `close`, past nested brackets and literals.
  const skipCode = (i, close) => {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '"' || c === "'" || c === "`") { i = readLiteral(i)[1]; continue; }
      if (c === "(" || c === "{" || c === "[") depth++;
      else if (c === ")" || c === "}" || c === "]") { if (!depth && c === close) return i + 1; depth--; }
      i++;
    }
    return i;
  };
  const re = /(^|[^.\w$])(loc|locx)\(/g;
  for (let m; (m = re.exec(src)); ) {
    let i = m.index + m[0].length, paren = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '"' || c === "'" || c === "`") {
        const [text, next] = readLiteral(i);
        if (text != null) keys.push(text);
        else if (c === "`") throw new Error(`${file}: a template with \${} as loc() text; use {placeholders}: ${src.slice(m.index, m.index + 80)}`);
        i = next;
        continue;
      }
      if (c === "{" || c === "[") { i = skipCode(i + 1, c === "{" ? "}" : "]"); continue; }
      if (c === "(") paren++;
      else if (c === ")") { if (!paren) break; paren--; }
      i++;
    }
  }
  return keys;
}

// A page's own text: text between tags, title / placeholder / aria-label attributes, and the inner
// HTML of elements marked data-i18n (whole, markup included).
export function htmlKeys(src) {
  const keys = [];
  let s = src.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, "");
  s = s.replace(/<(\w+)([^>]*\sdata-i18n\b[^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
    keys.push(norm(inner));
    return `<${tag}${attrs.replace(/\sdata-i18n\b/, "")}></${tag}>`;
  });
  for (const m of s.matchAll(/>([^<>]+)</g)) keys.push(norm(unescapeHtml(m[1])));
  for (const m of s.matchAll(/\s(?:title|placeholder|aria-label)="([^"]*)"/g)) keys.push(norm(unescapeHtml(m[1])));
  return keys.filter((k) => /\p{L}{2}/u.test(k) && !SAME.has(k));
}

export const jsFiles = fs.readdirSync(path.join(pub, "js")).filter((f) => f.endsWith(".js") && f !== "i18n.js").map((f) => path.join(pub, "js", f));
export const used = new Set(jsFiles.flatMap((f) => codeKeys(fs.readFileSync(f, "utf8"), f)));
export const pageText = new Set(MAIN_PAGES.flatMap((p) => htmlKeys(fs.readFileSync(path.join(pub, p), "utf8"))));
export const allHtml = new Set(fs.readdirSync(pub).filter((f) => f.endsWith(".html")).flatMap((p) => htmlKeys(fs.readFileSync(path.join(pub, p), "utf8"))));
export const needed = new Set([...used, ...pageText]);
export const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

export const loadLang = async (code) => (await import(pathToFileURL(path.join(pub, "locales", `${code}.js`)).href)).default;
export async function report(code) {
  const dict = await loadLang(code);
  return {
    missing: [...needed].filter((k) => typeof dict[k] !== "string" || !dict[k].trim()),
    extra: Object.keys(dict).filter((k) => !used.has(k) && !allHtml.has(k)),
    placeholders: Object.entries(dict).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const code = process.argv[2];
  if (!code) console.log(JSON.stringify([...needed], null, 1));
  else console.log(JSON.stringify(await report(code), null, 1));
}
