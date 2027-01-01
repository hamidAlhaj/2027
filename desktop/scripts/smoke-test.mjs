import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function findPackagedExecutable() {
  const explicitIndex = process.argv.indexOf("--exe");
  if (explicitIndex !== -1 && process.argv[explicitIndex + 1]) {
    const explicitPath = path.resolve(process.argv[explicitIndex + 1]);
    if (existsSync(explicitPath)) {
      return explicitPath;
    }
    throw new Error(`Executable not found: ${explicitPath}`);
  }

  const outDir = path.join(desktopDir, "out");
  if (!existsSync(outDir)) {
    throw new Error("desktop/out not found. Run `npm run package` or `npm run build` first.");
  }

  const candidates = [];
  for (const entry of readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.includes("win32")) {
      continue;
    }

    const folder = path.join(outDir, entry.name);
    for (const fileName of readdirSync(folder)) {
      if (fileName.toLowerCase() === "2027map.exe") {
        candidates.push(path.join(folder, fileName));
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error("No packaged 2027Map.exe found under desktop/out.");
  }

  candidates.sort((a, b) => b.length - a.length);
  return candidates[0];
}

const originalExecutable = findPackagedExecutable();
const shouldCopy = !process.argv.includes("--no-copy");
let executable = originalExecutable;
let tempAppDir = null;

if (shouldCopy) {
  // Copy the packaged folder to a normal temp path before launching. This
  // mirrors an installed/portable app location and avoids workspace ACLs or
  // synced folders that can interfere with Chromium's Windows sandbox.
  tempAppDir = mkdtempSync(path.join(os.tmpdir(), "planner-2027-smoke-app-"));
  cpSync(path.dirname(originalExecutable), tempAppDir, { recursive: true });
  executable = path.join(tempAppDir, path.basename(originalExecutable));
}

const resultPath = path.join(
  os.tmpdir(),
  `planner-2027-smoke-${Date.now()}-${process.pid}.json`,
);

console.log(`Running packaged smoke test: ${executable}`);

const child = spawn(executable, ["--smoke-test"], {
  cwd: tempAppDir ?? path.dirname(executable),
  stdio: "inherit",
  env: {
    ...process.env,
    DESKTOP_SMOKE_RESULT: resultPath,
  },
});

const timeout = setTimeout(() => {
  console.error("Smoke test timed out after 90 seconds.");
  child.kill();
}, 90_000);

const exitCode = await new Promise((resolve) => {
  child.on("exit", (code) => resolve(code ?? 1));
  child.on("error", (error) => {
    console.error(error);
    resolve(1);
  });
});

clearTimeout(timeout);

if (tempAppDir) {
  rmSync(tempAppDir, { recursive: true, force: true });
}

let result = null;
if (existsSync(resultPath)) {
  try {
    result = JSON.parse(readFileSync(resultPath, "utf8"));
  } finally {
    rmSync(resultPath, { force: true });
  }
}

if (result) {
  console.log(JSON.stringify(result, null, 2));
}

if (exitCode !== 0 || !result || result.passed !== true) {
  console.error("Packaged smoke test failed.");
  process.exit(1);
}

console.log("Packaged smoke test passed.");
