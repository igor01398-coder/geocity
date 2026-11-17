import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");
const distDirectory = path.join(projectRoot, "dist");
const runtimeAssetsDirectory = path.join(projectRoot, "assets/runtime");
const buildingFallbackDirectory = path.join(projectRoot, "assets/buildings/source");
const musicSource = path.join(projectRoot, "assets/audio/read-land-theme.mp3");

await import("./build-single.mjs");

const runtimeManifest = JSON.parse(
  await fs.readFile(path.join(runtimeAssetsDirectory, "manifest.json"), "utf8"),
);
if (runtimeManifest.assetCount !== 84) {
  throw new Error(`正式執行素材應有 84 張，目前為 ${runtimeManifest.assetCount} 張。`);
}

await fs.rm(distDirectory, { recursive: true, force: true });
await fs.mkdir(path.join(distDirectory, "assets"), { recursive: true });
await fs.cp(runtimeAssetsDirectory, path.join(distDirectory, "assets/runtime"), { recursive: true });
await fs.cp(
  buildingFallbackDirectory,
  path.join(distDirectory, "assets/buildings/source"),
  { recursive: true },
);

let deploymentHtml = await fs.readFile(path.join(projectRoot, "index-single.html"), "utf8");
let musicIncluded = false;
try {
  const musicStat = await fs.stat(musicSource);
  if (musicStat.isFile() && musicStat.size > 0) {
    const musicDestination = path.join(distDirectory, "assets/audio/read-land-theme.mp3");
    await fs.mkdir(path.dirname(musicDestination), { recursive: true });
    await fs.copyFile(musicSource, musicDestination);
    musicIncluded = true;
  }
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

if (!musicIncluded) {
  deploymentHtml = deploymentHtml
    .replace(
      '<span id="musicStatus" role="status" aria-live="polite">音樂尚未播放</span>',
      '<span id="musicStatus" role="status" aria-live="polite">背景音樂尚未提供</span>',
    )
    .replace(
      "</head>",
      `  <style id="deployment-music-unavailable">
    .music-playback-toggle,
    .music-volume-control,
    .dialogue-sound-control { display: none !important; }
  </style>
</head>`,
    );
}

await fs.writeFile(path.join(distDirectory, "index.html"), deploymentHtml);

const missingAssets = [];
for (const match of deploymentHtml.matchAll(/["'`](assets\/[^"'`$?]+\.(?:png|mp3))(?:\?[^"'`]*)?["'`]/g)) {
  const relativeAssetPath = match[1];
  if (!musicIncluded && relativeAssetPath === "assets/audio/read-land-theme.mp3") continue;
  try {
    const assetStat = await fs.stat(path.join(distDirectory, relativeAssetPath));
    if (!assetStat.isFile()) missingAssets.push(relativeAssetPath);
  } catch {
    missingAssets.push(relativeAssetPath);
  }
}
if (missingAssets.length) {
  throw new Error(`部署包缺少引用素材：${[...new Set(missingAssets)].join("、")}`);
}

console.log(`已建立 Vercel 部署包：dist/（背景音樂：${musicIncluded ? "已包含" : "未提供，已隱藏播放控制"}）`);
