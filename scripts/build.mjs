/* الفحام للنقل الجامعي — بناء dist نظيف لـ Capacitor/GitHub Pages مع فحص صياغة JS */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
fs.rmSync(DIST, { recursive: true, force: true });

const FILES = ["index.html", "privacy.html", "manifest.json", "service-worker.js",
  "css/style.css", "js/config.js", "js/db.js", "js/export.js", "js/app.js",
  "js/vendor/supabase.js", "js/vendor/xlsx.full.min.js"];
for (const rel of FILES) {
  const src = path.join(ROOT, rel);
  if (rel.endsWith(".js") && !rel.includes("vendor")) new vm.Script(fs.readFileSync(src, "utf8"), { filename: rel });
  const dest = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}
fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
console.log(`Fahham build complete: ${FILES.length} files + assets -> dist/`);
