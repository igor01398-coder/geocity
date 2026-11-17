import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

const [html, css, gameRules, researchMetrics, app] = await Promise.all([
  fs.readFile(path.join(projectRoot, "web/index.html"), "utf8"),
  fs.readFile(path.join(projectRoot, "web/styles.css"), "utf8"),
  fs.readFile(path.join(projectRoot, "web/game-rules.js"), "utf8"),
  fs.readFile(path.join(projectRoot, "web/research-metrics.js"), "utf8"),
  fs.readFile(path.join(projectRoot, "web/app.js"), "utf8"),
]);

const single = html
  .replaceAll('src="../', 'src="./')
  .replace(/\s*<link rel="stylesheet" href="\.\/styles\.css\?v=[^"]+">/, `\n  <style>\n${css}\n  </style>`)
  .replace(/\s*<script src="\.\/game-rules\.js\?v=[^"]+"><\/script>/, `\n  <script>\n${gameRules}\n  </script>`)
  .replace(/\s*<script src="\.\/research-metrics\.js\?v=[^"]+"><\/script>/, `\n  <script>\n${researchMetrics}\n  </script>`)
  .replace(/\s*<script src="\.\/app\.js\?v=[^"]+"><\/script>/, `\n  <script>\n${app.replaceAll("../", "")}\n  </script>`);

await fs.writeFile(path.join(projectRoot, "index-single.html"), single);
console.log("已重新產生 index-single.html");
