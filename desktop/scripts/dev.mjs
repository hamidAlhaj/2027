import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(desktopDir, "..");
const frontendDir = path.join(repoRoot, "frontend");
const viteBin = path.join(frontendDir, "node_modules", "vite", "bin", "vite.js");
const devServerUrl = "http://127.0.0.1:5174";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: "GET" });
      if (response.status < 500) {
        return;
      }
    } catch {
      // Server is still starting.
    }

    await sleep(300);
  }

  throw new Error(`Timed out waiting for the desktop renderer dev server at ${url}`);
}

const viteProcess = spawn(process.execPath, [viteBin, "--config", "vite.desktop.config.ts"], {
  cwd: frontendDir,
  stdio: "inherit",
  env: process.env,
});

let forgeProcess = null;

function shutdown(exitCode) {
  if (forgeProcess && !forgeProcess.killed) {
    forgeProcess.kill();
  }

  if (!viteProcess.killed) {
    viteProcess.kill();
  }

  process.exit(exitCode);
}

viteProcess.on("exit", (code) => {
  if (forgeProcess === null) {
    shutdown(code ?? 1);
  }
});

try {
  await waitForServer(devServerUrl, 60_000);

  forgeProcess = spawn(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "start"],
    {
      cwd: desktopDir,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        DESKTOP_DEV_SERVER_URL: devServerUrl,
      },
    },
  );

  forgeProcess.on("exit", (code) => {
    shutdown(code ?? 0);
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  shutdown(1);
}
