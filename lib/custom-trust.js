// Which custom indicator files you've turned on. A file in the custom folder runs with full access
// to your computer, so one that appears there from outside the app (copied in, downloaded, written by
// another program) waits until you turn it on once, in My scripts. Files saved from the app (the
// Script editor, signal imports) are yours and are turned on as they're saved. It's asked once per
// file name, never again for that file, so editing it in your own editor doesn't ask again.
//
// Kept in <data>/custom-trust.json. The first time there's no such file (a new install, or an update
// from a version without it), everything already in the folder counts as turned on: it already ran.
import fs from "node:fs";
import path from "node:path";

export function createTrust(dataDir, customDir) {
  const file = path.join(dataDir, "custom-trust.json");
  const present = () => {
    try {
      return fs.readdirSync(customDir).filter((f) => f.endsWith(".js"));
    } catch {
      return [];
    }
  };
  let names;
  try {
    names = new Set(JSON.parse(fs.readFileSync(file, "utf8")).files.filter((f) => typeof f === "string"));
  } catch {
    names = null;
  }
  const save = () => {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ files: [...names].sort() }, null, 2) + "\n");
  };
  if (!names) {
    names = new Set(present());
    save();
  }
  return {
    trusted: (f) => names.has(f),
    trust(f) {
      if (names.has(f)) return;
      names.add(f);
      save();
    },
    forget(f) {
      if (!names.delete(f)) return;
      save();
    },
    // Files in the folder that haven't been turned on.
    waiting: () => present().filter((f) => !names.has(f)),
  };
}
