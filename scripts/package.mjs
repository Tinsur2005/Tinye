import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "node_modules", "@halo-dev", "theme-package-cli", "index.js");
const stage = await mkdtemp(join(tmpdir(), "tinye-theme-package-"));

try {
  const essentialEntries = ["templates", "ui-plugin/dist", "i18n", "LICENSE", "screenshot.png"];
  for (const entry of essentialEntries) {
    const source = join(root, entry);
    if (existsSync(source)) await cp(source, join(stage, entry), { recursive: true });
  }

  const rootEntries = await readdir(root);
  for (const name of rootEntries.filter(entry => /\.ya?ml$/.test(entry) || entry === "README.md")) {
    await cp(join(root, name), join(stage, name));
  }

  const readmeImages = join(root, "public/assets/images/readme");
  if (existsSync(readmeImages)) {
    const stageImages = join(stage, "templates/assets/images/readme");
    await mkdir(stageImages, { recursive: true });
    await cp(readmeImages, stageImages, { recursive: true, force: true });
  }

  const readmePath = join(stage, "README.md");
  const readme = await readFile(readmePath, "utf8");
  await writeFile(
    readmePath,
    readme.replaceAll("./public/assets/images/readme/", "./templates/assets/images/readme/")
  );

  const result = spawnSync(process.execPath, [cli], { cwd: stage, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;

  if (result.status === 0) {
    await mkdir(join(root, "dist"), { recursive: true });
    await cp(join(stage, "dist"), join(root, "dist"), { recursive: true, force: true });
    console.log(`✅ Theme package ready: ${join(root, "dist")}`);
  }
} finally {
  await rm(stage, { recursive: true, force: true });
}