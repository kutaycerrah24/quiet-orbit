"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const manifest = require("../package.json");

const root = path.resolve(__dirname, "..");
const webSource = path.join(root, "dist");
const output = path.join(root, "release");
const signingTool = process.env.QUIET_ORBIT_MAC_SIGN_TOOL;

async function buildMacArchives() {
  if (process.platform !== "darwin" && !signingTool) {
    throw new Error("Run this on macOS, or set QUIET_ORBIT_MAC_SIGN_TOOL to an installed rcodesign executable.");
  }

  const { packager } = await import("@electron/packager");
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), "quiet-orbit-"));
  try {
    await fs.cp(webSource, path.join(stage, "dist"), {
      recursive: true,
      filter: (file) => !["downloads", "mola-masasi.zip"].includes(path.relative(webSource, file)),
    });
    await fs.mkdir(path.join(stage, "desktop"));
    await fs.copyFile(path.join(__dirname, "main.cjs"), path.join(stage, "desktop", "main.cjs"));
    await fs.writeFile(path.join(stage, "package.json"), JSON.stringify({
      name: manifest.name,
      productName: manifest.productName,
      version: manifest.version,
      main: manifest.main,
    }));

    for (const arch of ["arm64", "x64"]) {
      const [directory] = await packager({
        dir: stage,
        out: output,
        platform: "darwin",
        arch,
        appBundleId: manifest.build.appId,
        appVersion: manifest.version,
        icon: path.join(root, "build", "icon.icns"),
        electronVersion: manifest.devDependencies.electron,
        electronZipDir: process.env.QUIET_ORBIT_ELECTRON_ZIPS,
        asar: true,
        overwrite: true,
      });
      const bundleName = manifest.productName + ".app";
      const bundle = path.join(directory, bundleName);

      // Ad-hoc signing makes the archives suitable for local testing and sharing.
      // Distribution without a Gatekeeper prompt requires Developer ID and notarization.
      if (process.platform === "darwin") {
        execFileSync("codesign", ["--force", "--deep", "--sign", "-", bundle], { stdio: "inherit" });
        execFileSync("codesign", ["--verify", "--deep", "--strict", bundle], { stdio: "inherit" });
      } else {
        execFileSync(signingTool, ["sign", bundle], { stdio: "inherit" });
      }

      const label = arch === "arm64" ? "Apple-Silicon" : "Intel";
      const archive = path.join(output, `Quiet-Orbit-${manifest.version}-macOS-${label}.zip`);
      await fs.rm(archive, { force: true });
      execFileSync("zip", ["-qry", archive, bundleName], { cwd: directory, stdio: "inherit" });
      console.log(path.basename(archive));
    }
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}

buildMacArchives().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
