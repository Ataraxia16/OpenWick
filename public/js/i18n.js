// The interface language. English is written in the code itself; every other language is a file in
// public/locales/ that maps the English text to its translation, and only the language in use is
// loaded. Text that isn't in that file yet stays in English, so a missing line never breaks a page.
//
//   loc("Settings")                        -> "设置"
//   loc("{n} min ago", { n: 5 })            -> "5 分钟前"
//
// The choice is remembered on this computer (Settings → General → Language); until then the
// system's language is used when it's one of these, and English otherwise.
// Static text in a page's HTML is translated once when this module loads: a text node or a title,
// placeholder or aria-label attribute whose whole text is a known line, or the inner HTML of an
// element marked data-i18n (for a sentence with markup inside it).
// test/i18n.test.js checks that every loc() line has a translation in every language, and that no
// translation is left over for text the code no longer has.

export const LANGS = [
  ["en", "English"],
  ["zh-CN", "简体中文"],
  ["zh-TW", "繁體中文"],
  ["ja", "日本語"],
  ["ko", "한국어"],
  ["es", "Español"],
  ["pt-BR", "Português (Brasil)"],
  ["de", "Deutsch"],
  ["fr", "Français"],
  ["it", "Italiano"],
];
const KEY = "ow.lang";
const known = new Set(LANGS.map(([code]) => code));

// The system's language, when it's one of ours. Chinese written in traditional characters (zh-Hant,
// Taiwan, Hong Kong, Macau) gets Traditional Chinese; other Chinese gets Simplified.
export function systemLang() {
  for (const l of (typeof navigator !== "undefined" && (navigator.languages?.length ? navigator.languages : [navigator.language])) || []) {
    const s = String(l || "").toLowerCase();
    if (/^en\b/.test(s)) return "en";
    if (/^zh\b/.test(s)) return /hant|-(tw|hk|mo)\b/.test(s) ? "zh-TW" : "zh-CN";
    if (/^ja\b/.test(s)) return "ja";
    if (/^ko\b/.test(s)) return "ko";
    if (/^es\b/.test(s)) return "es";
    if (/^pt\b/.test(s)) return "pt-BR";
    if (/^de\b/.test(s)) return "de";
    if (/^fr\b/.test(s)) return "fr";
    if (/^it\b/.test(s)) return "it";
  }
  return "en";
}

// The saved choice: a language code, or "auto" (follow the system).
export function savedLang() {
  if (typeof document === "undefined") return "auto"; // Node (tests, the server): English
  try {
    const v = localStorage.getItem(KEY);
    return known.has(v) ? v : "auto";
  } catch {
    return "auto";
  }
}
export function setLang(code) {
  try {
    if (known.has(code)) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the choice lasts this page only */
  }
}

export const lang = typeof document === "undefined" ? "en" : savedLang() === "auto" ? systemLang() : savedLang();

let DICT = {};
if (lang !== "en") {
  try {
    DICT = (await import(new URL(`../locales/${lang}.js`, import.meta.url).href)).default || {};
  } catch {
    DICT = {}; // the file is missing: English it is
  }
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);
export const loc = (s, vars) => fill(DICT[s] ?? s, vars);
// Marks a line for translation where it's defined (a table of labels, say) and returns it as it is;
// loc() translates it where it's shown.
export const locx = (s) => s;

const norm = (s) => s.replace(/\s+/g, " ").trim();
export function translateDom(root) {
  if (lang === "en" || !root) return;
  if (root === document.body && DICT[norm(document.title)]) document.title = DICT[norm(document.title)];
  for (const el of root.querySelectorAll("[data-i18n]")) {
    const tr = DICT[norm(el.innerHTML)];
    if (tr) el.innerHTML = tr;
  }
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest("script, style, svg, [data-i18n]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const k = norm(n.nodeValue);
    if (k && DICT[k]) n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, DICT[k]);
  }
  for (const el of root.querySelectorAll("[title], [placeholder], [aria-label]"))
    for (const a of ["title", "placeholder", "aria-label"]) {
      const v = el.getAttribute(a);
      if (v && DICT[norm(v)]) el.setAttribute(a, DICT[norm(v)]);
    }
}

if (typeof document !== "undefined") {
  document.documentElement.lang = lang;
  translateDom(document.body);
}
