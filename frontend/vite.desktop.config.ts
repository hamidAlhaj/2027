import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Keep in sync with desktop/src/config.ts (DESKTOP_API_URL can override both).
const DEFAULT_DESKTOP_API_URL = "https://2027-six-cyan.vercel.app/api";

const apiUrl = (
  process.env.DESKTOP_API_URL || DEFAULT_DESKTOP_API_URL
).replace(/\/+$/, "");
const apiOrigin = new URL(apiUrl).origin;

function buildCsp(html: string): string {
  const scriptHashes: string[] = [];
  const inlineScriptPattern =
    /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(inlineScriptPattern)) {
    // Browsers normalize CRLF/CR to LF before hashing inline script text.
    const content = (match[1] ?? "").replace(/\r\n?/g, "\n");
    const hash = createHash("sha256")
      .update(content, "utf8")
      .digest("base64");
    scriptHashes.push(`'sha256-${hash}'`);
  }

  return [
    "default-src 'self'",
    ["script-src 'self'", ...scriptHashes].join(" "),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin}`,
    "media-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function desktopCspPlugin(): Plugin {
  return {
    name: "desktop-csp",
    apply: "build",
    closeBundle() {
      const indexPath = fileURLToPath(
        new URL("../desktop/dist/renderer/index.html", import.meta.url),
      );
      const html = readFileSync(indexPath, "utf8");
      const csp = buildCsp(html);
      const metaTag = `<meta http-equiv="Content-Security-Policy" content="${csp}" />`;
      const htmlWithoutOldCsp = html.replace(
        /\s*<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,
        "",
      );
      const updated = htmlWithoutOldCsp.replace(
        /<head(\s[^>]*)?>/i,
        (headTag) => `${headTag}\n    ${metaTag}`,
      );

      writeFileSync(indexPath, updated, "utf8");
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), desktopCspPlugin()],
  define: {
    "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl),
  },
  build: {
    outDir: "../desktop/dist/renderer",
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
  },
});
