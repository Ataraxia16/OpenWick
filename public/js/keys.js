// Keyboard: what you type for an interval, and the list of shortcuts shown with "?".

// What you type in the interval box ("15", "4h", "1D", "2w", "D", "30s") as an interval the
// chart understands, or null. A bare number is minutes, and whole hours become hours (60 → 1h,
// 240 → 4h), as on other charting apps. Lower-case m is minutes and capital M is months.
export function parseIntervalInput(raw) {
  const t = String(raw || "").replace(/\s+/g, "");
  const m = /^(\d*)([smhHdDwWM]?)$/.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  const n = m[1] ? Number(m[1]) : 1;
  if (!Number.isInteger(n) || n < 1 || n > 9999) return null;
  const unit = { "": "m", s: "s", m: "m", h: "h", H: "h", d: "D", D: "D", w: "W", W: "W", M: "M" }[m[2]];
  if (unit === "m" && n >= 60 && n % 60 === 0) return `${n / 60}h`;
  return `${n}${unit}`;
}

// Marks the text for scripts/i18n-keys.js; app.js translates it where the list is shown. (This
// file also runs in Node tests, so it doesn't load i18n.js.)
const locx = (s) => s;

// [keys, what they do] in sections, for the shortcuts list.
export function shortcutSections(drawKeys, toolLabel) {
  return [
    {
      title: locx("Chart"),
      rows: [
        [locx("Type a name"), locx("Symbol search")],
        [locx("Type a number or ,"), locx("Change interval: 15, 4h, 1D, 2W…")],
        ["Ctrl + Z", locx("Undo")],
        ["Ctrl + Y  /  Ctrl + Shift + Z", locx("Redo")],
        ["Ctrl + S", locx("Save layout")],
        ["Alt + R", locx("Reset chart view")],
        ["Alt + A", locx("Add an alert (on the selected line or rectangle, if any)")],
        ["/", locx("Add an indicator")],
        ["Alt + Shift + S", locx("Save a chart image")],
        [locx("Right-click the chart"), locx("Chart menu: price actions, drawings, indicators, image, settings")],
        [locx("Shift + click the chart"), locx("Measure from there: price change, percent, bars and time. Click again to fix the end; Esc or the next click clears it")],
        ["Esc", locx("Close a dialog, stop drawing or deselect")],
        ["?", locx("This list")],
      ],
    },
    {
      title: locx("Drawing"),
      rows: [
        ...Object.entries(drawKeys).map(([code, tool]) => [`Alt + ${code.replace(/^Key/, "")}`, toolLabel(tool)]),
        ["Delete  /  Backspace", locx("Remove the selected drawing")],
        ["Ctrl + D", locx("Clone the selected drawing")],
        ["Ctrl + C  /  Ctrl + V", locx("Copy the selected drawing, paste it on any chart")],
        [locx("Arrow keys"), locx("Move the selected drawing (Shift: 10 pixels)")],
        ["Alt + Shift + H", locx("Hide or show all drawings")],
        ["Alt + Shift + L", locx("Lock or unlock all drawings")],
        [locx("Right-click while drawing"), locx("Cancel the tool")],
        [locx("Shift while drawing"), locx("Lock the line to 45° steps")],
        [locx("Ctrl while drawing"), locx("Snap to the candle's open, high, low or close")],
        [locx("Right-click a tool group"), locx("Every tool in the group")],
      ],
    },
    {
      title: locx("Other pages"),
      rows: [["Ctrl + K", locx("Search (home, screener, news and other pages)")]],
    },
  ];
}
