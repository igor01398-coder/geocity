import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ILLUSTRATED_BUILDING_MATERIAL_STANDARD,
  PROCEDURAL_SPRITE_STANDARD,
} from "../asset-pipeline/img2threejs/shared/render-standard.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

const runtimeFiles = ["web/app.js", "web/index.html"];
const artDirectionFiles = [
  "GeoCity_Art_Direction_v1.md",
  "asset-pipeline/img2threejs/shared/art-direction-comparison.html",
  "asset-pipeline/img2threejs/shared/build-art-direction-comparison.mjs",
  "asset-pipeline/img2threejs/shared/render-art-direction-assets.mjs",
  "asset-pipeline/portraits/render-harmonized-portraits.mjs",
  "asset-pipeline/img2threejs/shared/review/art-direction-comparison.png",
];
const requiredDirectories = [
  "assets/terrain/base",
  "assets/terrain/river",
  "assets/terrain/coast",
  "assets/buildings/procedural-3d",
  "assets/buildings/source",
  "assets/portraits/company",
  "assets/portraits/story",
  "asset-pipeline/portraits/source-original/company",
  "asset-pipeline/portraits/source-original/story",
  "assets/ui/badges",
  "assets/runtime/terrain/base",
  "assets/runtime/terrain/river",
  "assets/runtime/terrain/coast",
  "assets/runtime/buildings",
  "assets/runtime/portraits/story",
  "assets/runtime/ui/badges",
];
const requiredCounts = new Map([
  ["assets/terrain/base", 5],
  ["assets/terrain/river", 12],
  ["assets/terrain/coast", 8],
  ["assets/buildings/procedural-3d", 29],
  ["assets/portraits/company", 2],
  ["assets/portraits/story", 9],
  ["asset-pipeline/portraits/source-original/company", 2],
  ["asset-pipeline/portraits/source-original/story", 9],
  ["assets/ui/badges", 21],
  ["assets/runtime/terrain/base", 5],
  ["assets/runtime/terrain/river", 12],
  ["assets/runtime/terrain/coast", 8],
  ["assets/runtime/buildings", 29],
  ["assets/runtime/portraits/story", 9],
  ["assets/runtime/ui/badges", 21],
]);
const forbiddenRuntimePaths = [
  "assets/procedural-3d/",
  "web/assets/",
  "小徽章/",
  "../plain.png",
  "../hill.png",
  "../mountain.png",
  "../river.png",
  "../coast.png",
];

const failures = [];
const isFile = async (filePath) => {
  try {
    return (await fs.stat(filePath)).isFile();
  } catch {
    return false;
  }
};

for (const relativeFile of artDirectionFiles) {
  if (!(await isFile(path.join(projectRoot, relativeFile)))) failures.push(`缺少美術規範或比較頁產物：${relativeFile}`);
}

for (const relativeFile of ["GeoCity_Asset_Bible_v1.md", "DESIGN.md"]) {
  const source = await fs.readFile(path.join(projectRoot, relativeFile), "utf8");
  if (!source.includes("GeoCity_Art_Direction_v1.md")) {
    failures.push(`${relativeFile} 未引用 GeoCity_Art_Direction_v1.md。`);
  }
}

const artDirectionSource = await fs.readFile(path.join(projectRoot, "GeoCity_Art_Direction_v1.md"), "utf8");
for (const requiredStandard of ["#FFF5DF", "#BFD8E8", "#16353D", "#F4F2E8", "45°", "35°", "18～24％", "70～85％", "55～70％"]) {
  if (!artDirectionSource.includes(requiredStandard)) failures.push(`美術規範缺少固定標準：${requiredStandard}`);
}

const comparisonSource = await fs.readFile(path.join(projectRoot, "asset-pipeline/img2threejs/shared/art-direction-comparison.html"), "utf8");
for (const match of comparisonSource.matchAll(/["'`](\/assets\/[^"'`]+\.png)["'`]/g)) {
  const literal = match[1].replace(/^\//, "");
  if (!(await isFile(path.join(projectRoot, literal)))) failures.push(`美術比較頁引用不存在的素材：${literal}`);
}

const runtimeArtSource = await fs.readFile(path.join(projectRoot, "web/app.js"), "utf8");
const runtimeStyleSource = await fs.readFile(path.join(projectRoot, "web/styles.css"), "utf8");
for (const requiredArtSetting of [
  'landTerrainFilter: "saturate(0.9) contrast(0.97) brightness(0.99)"',
  'hillTerrainFilter: "saturate(0.86) contrast(1) brightness(0.97)"',
  'mountainTerrainFilter: "saturate(0.82) contrast(1.03) brightness(0.94)"',
  'waterTerrainFilter: "saturate(1.04) contrast(0.99) brightness(0.99)"',
  'portraitBakeProfile: "warm-cool-paper-v1"',
  "paperGrainAmplitude: 0.02",
  "faceRegionGrainScale: 0.4",
  'portraitRuntimeFilter: "none"',
  "buildingBaseEdgeAlpha: 0.56",
  "buildingBaseEdgeWidth: 2",
  "baseEdgeColor",
]) {
  if (!runtimeArtSource.includes(requiredArtSetting)) failures.push(`執行期美術校正缺少設定：${requiredArtSetting}`);
}
if (runtimeStyleSource.includes("--portrait-art-filter") || runtimeStyleSource.includes("filter: var(--portrait-art-filter)")) {
  failures.push("人物立繪已烘焙成正式 PNG，不應再套用執行期濾鏡。");
}

const harmonizedPreviewDirectories = [
  "residential",
  "commercial",
  "industrial",
  "tourism",
  "eco-park",
  "evacuation-center",
  "retaining-wall",
  "detention-basin",
  "monitoring-station",
  "green-park",
];
for (const directory of harmonizedPreviewDirectories) {
  const previewPath = path.join(projectRoot, `asset-pipeline/img2threejs/${directory}/preview.html`);
  const previewSource = await fs.readFile(previewPath, "utf8");
  if (!previewSource.includes("applyIllustratedBuildingMaterials")) {
    failures.push(`${directory} 尚未套用插畫式建築材質標準。`);
  }
}

for (const directory of requiredDirectories) {
  const absoluteDirectory = path.join(projectRoot, directory);
  try {
    const entries = await fs.readdir(absoluteDirectory, { withFileTypes: true });
    const pngCount = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".png")).length;
    const expectedCount = requiredCounts.get(directory);
    if (expectedCount !== undefined && pngCount !== expectedCount) {
      failures.push(`${directory} 應有 ${expectedCount} 張 PNG，目前為 ${pngCount} 張。`);
    }
  } catch {
    failures.push(`缺少正式素材目錄：${directory}`);
  }
}

for (const group of ["company", "story"]) {
  const sourceDirectory = path.join(projectRoot, "asset-pipeline/portraits/source-original", group);
  for (const entry of await fs.readdir(sourceDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".png")) continue;
    const source = await fs.readFile(path.join(sourceDirectory, entry.name));
    const outputPath = path.join(projectRoot, "assets/portraits", group, entry.name);
    const output = await fs.readFile(outputPath);
    const sourceSize = [source.readUInt32BE(16), source.readUInt32BE(20)];
    const outputSize = [output.readUInt32BE(16), output.readUInt32BE(20)];
    if (JSON.stringify(sourceSize) !== JSON.stringify(outputSize)) {
      failures.push(`人物校色後尺寸改變：${group}/${entry.name}`);
    }
    if (source[25] !== output[25]) failures.push(`人物校色後 PNG 色彩／透明格式改變：${group}/${entry.name}`);
    if (source.equals(output)) failures.push(`人物尚未輸出正式色階校正：${group}/${entry.name}`);
  }
}

const expectedProjection = {
  width: 1024,
  height: 768,
  cameraAzimuthDegrees: 45,
  cameraElevationDegrees: 35,
  keyPosition: [-5, 14, 5],
  anchor: "bottom-center",
};
for (const [key, expected] of Object.entries(expectedProjection)) {
  const actual = PROCEDURAL_SPRITE_STANDARD[key];
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures.push(`程序化建築投影標準 ${key} 應為 ${JSON.stringify(expected)}，目前為 ${JSON.stringify(actual)}。`);
  }
}

const expectedMaterialStandard = {
  saturationScale: 0.82,
  accentSaturationScale: 0.94,
  lightnessVariation: 0.02,
  minLightness: 0.12,
  maxLightness: 0.88,
  matteRoughnessFloor: 0.72,
  metalRoughnessFloor: 0.48,
  translucentRoughnessFloor: 0.3,
};
for (const [key, expected] of Object.entries(expectedMaterialStandard)) {
  const actual = ILLUSTRATED_BUILDING_MATERIAL_STANDARD[key];
  if (actual !== expected) failures.push(`插畫式建築材質標準 ${key} 應為 ${expected}，目前為 ${actual}。`);
}

const proceduralDirectory = path.join(projectRoot, "assets/buildings/procedural-3d");
for (const entry of await fs.readdir(proceduralDirectory, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith(".png")) continue;
  const bytes = await fs.readFile(path.join(proceduralDirectory, entry.name));
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width !== expectedProjection.width || height !== expectedProjection.height) {
    failures.push(`${entry.name} 應為 ${expectedProjection.width} × ${expectedProjection.height}，目前為 ${width} × ${height}。`);
  }
}

const runtimeAssetStandards = new Map([
  ["assets/runtime/terrain/base", [768, 512]],
  ["assets/runtime/terrain/river", [768, 512]],
  ["assets/runtime/terrain/coast", [768, 512]],
  ["assets/runtime/buildings", [512, 384]],
  ["assets/runtime/portraits/story", [384, 576]],
  ["assets/runtime/ui/badges", [128, 128]],
]);
for (const [directory, [expectedWidth, expectedHeight]] of runtimeAssetStandards) {
  const absoluteDirectory = path.join(projectRoot, directory);
  for (const entry of await fs.readdir(absoluteDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".png")) continue;
    const bytes = await fs.readFile(path.join(absoluteDirectory, entry.name));
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (width !== expectedWidth || height !== expectedHeight) {
      failures.push(`${directory}/${entry.name} 應為 ${expectedWidth} × ${expectedHeight}，目前為 ${width} × ${height}。`);
    }
  }
}

const runtimeManifestPath = path.join(projectRoot, "assets/runtime/manifest.json");
if (!(await isFile(runtimeManifestPath))) {
  failures.push("缺少執行版素材清單：assets/runtime/manifest.json");
} else {
  const runtimeManifest = JSON.parse(await fs.readFile(runtimeManifestPath, "utf8"));
  if (runtimeManifest.assetCount !== 84) failures.push(`執行版素材應有 84 張，目前為 ${runtimeManifest.assetCount} 張。`);
  if (!(runtimeManifest.runtimeBytes < runtimeManifest.sourceBytes)) failures.push("執行版素材總量未小於來源素材。");
}

for (const relativeFile of runtimeFiles) {
  const source = await fs.readFile(path.join(projectRoot, relativeFile), "utf8");
  if (relativeFile === "web/app.js") {
    for (const requiredRuntimePath of [
      "assets/runtime/terrain/",
      "assets/runtime/buildings/",
      "assets/runtime/portraits/story/",
      "assets/runtime/ui/badges/",
    ]) {
      if (!source.includes(requiredRuntimePath)) failures.push(`${relativeFile} 未引用瘦身素材：${requiredRuntimePath}`);
    }
  }
  for (const forbiddenPath of forbiddenRuntimePaths) {
    if (source.includes(forbiddenPath)) failures.push(`${relativeFile} 仍引用舊路徑：${forbiddenPath}`);
  }

  const assetMatches = source.matchAll(/["'`](\.\.\/)?assets\/[^"'`$?]+\.(?:png|mp3)(?:\?[^"'`]*)?["'`]/g);
  for (const match of assetMatches) {
    const literal = match[0].slice(1, -1).split("?")[0].replace(/^\.\.\//, "");
    if (literal.endsWith("assets/audio/read-land-theme.mp3")) continue;
    if (!(await isFile(path.join(projectRoot, literal)))) {
      failures.push(`${relativeFile} 引用不存在的素材：${literal}`);
    }
  }
}

const rootEntries = await fs.readdir(projectRoot, { withFileTypes: true });
const looseMedia = rootEntries
  .filter((entry) => entry.isFile() && /\.(?:png|jpe?g|webp|gif|mp3|wav|m4a)$/i.test(entry.name))
  .map((entry) => entry.name);
if (looseMedia.length) failures.push(`專案根目錄仍有未分類媒體：${looseMedia.join("、")}`);

if (failures.length) {
  console.error(failures.map((failure) => `- ${failure}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log("素材目錄、數量與執行期讀取路徑皆正確。");
}
