// Runs in <head> before the page paints: the theme saved on this computer (theme.js writes it), or
// with none saved the system's light or dark setting. Without this every page started dark and then
// switched, a flash on light themes. A plain script, not a module, so it runs straight away.
(function () {
  var root = document.documentElement, saved = null;
  try {
    saved = JSON.parse(localStorage.getItem("ow.theme.css") || "null");
  } catch (e) {
    saved = null;
  }
  var base = saved && (saved.base === "light" || saved.base === "dark") ? saved.base
    : window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  root.setAttribute("data-theme", base);
  if (saved && saved.vars) {
    for (var name in saved.vars) {
      if (/^--[a-z0-9-]+$/.test(name) && typeof saved.vars[name] === "string") root.style.setProperty(name, saved.vars[name]);
    }
  }
})();
