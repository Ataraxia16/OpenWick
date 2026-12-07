// Starts the OpenWick desktop app: the version this installer came with, or a newer one the app
// downloaded by itself (electron/updater.cjs keeps those in your user folder). Kept tiny on
// purpose: this file is the one part an update can't replace, so the app itself is in app.cjs.
const { app, dialog } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

app.setName("OpenWick"); // before anything asks for the user folder
const updater = require("./updater.cjs");
const installed = path.join(__dirname, "..");
let root = installed;
// The portable Windows app keeps everything (Electron's own files included) in OpenWick-data next
// to its .exe, and runs the version it came with.
// If that folder can't be made (a read-only folder or disc), it stops rather than use AppData.
const portable = updater.portableHome();
let ok = true;
if (portable) {
  try {
    fs.mkdirSync(portable, { recursive: true });
    app.setPath("userData", portable);
  } catch (e) {
    ok = false;
    dialog.showErrorBox(
      "OpenWick can't start from this folder",
      `The portable app keeps your charts and settings in a folder named ${updater.PORTABLE_DATA} next to the .exe, and couldn't create it here:\n${path.dirname(portable)}\n\n(${e.message})\n\nMove the .exe to a folder you can write to, such as Documents, the Desktop or a USB drive, and open it from there.`,
    );
    app.exit(1);
  }
}
// Only an installed app updates itself; a source copy (npm run desktop) runs as it is.
else if (app.isPackaged || process.env.OW_TEST_UPDATES === "1") {
  try {
    const picked = updater.pickVersion(app.getPath("userData"), installed, parseInt(process.versions.electron, 10));
    if (picked) root = picked;
  } catch {
    /* anything wrong with the downloads: run the installed version */
  }
}
if (ok) {
  process.env.OW_INSTALLED_ROOT = installed;
  require(path.join(root, "electron", "app.cjs"));
}
