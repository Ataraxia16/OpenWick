// The release notes on /whats-new and the version badge on the home page. Only the bits of Markdown
// CHANGELOG.md uses: **bold**, `code` and [links](https://…). Everything else is shown as text.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function mdInline(text) {
  // Code first, kept aside so nothing inside it is read as Markdown, then put back (bold may wrap it).
  const codes = [];
  const out = esc(String(text ?? "").replace(/\u0000/g, "").replace(/`([^`]*)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`))
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)"'<>]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[i])}</code>`);
}

// One release as HTML: its paragraphs, headings and items, nested points under an item.
export function releaseHtml(rel, { current = false, label = (t) => t } = {}) {
  const groups = rel.groups
    .map((g) => `${g.title ? `<h3>${esc(label(g.title))}</h3>` : ""}<ul>${g.items
      .map((it) => `<li>${mdInline(it.text)}${it.sub.length ? `<ul>${it.sub.map((s) => `<li>${mdInline(s)}</li>`).join("")}</ul>` : ""}</li>`)
      .join("")}</ul>`)
    .join("");
  const text = (rel.text || []).map((t) => `<p>${mdInline(t)}</p>`).join("");
  return `<section class="wn-rel${current ? " current" : ""}" id="v${esc(rel.version)}"><h2>v${esc(rel.version)}</h2>${text}${groups}</section>`;
}
