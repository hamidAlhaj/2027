import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Protocol } from "electron";

import { APP_HOST, APP_SCHEME } from "./config";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

function textResponse(
  status: number,
  body: string,
  contentType = "text/plain; charset=utf-8",
): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    },
  });
}

async function serveFile(
  filePath: string,
  method: string,
): Promise<Response> {
  const extension = path.extname(filePath).toLowerCase();
  const content = await readFile(filePath);
  const headers: Record<string, string> = {
    "Content-Type": MIME_TYPES[extension] ?? "application/octet-stream",
    "Cache-Control":
      extension === ".html"
        ? "no-store"
        : "public, max-age=31536000, immutable",
  };

  if (method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }

  return new Response(content, { status: 200, headers });
}

export function createAppProtocolHandler(rendererRoot: string) {
  const root = path.resolve(rendererRoot);

  return async (request: Request): Promise<Response> => {
    const method = request.method.toUpperCase();

    if (method !== "GET" && method !== "HEAD") {
      return textResponse(405, "Method not allowed");
    }

    let url: URL;

    try {
      url = new URL(request.url);
    } catch {
      return textResponse(400, "Bad request");
    }

    if (url.hostname !== APP_HOST) {
      return textResponse(404, "Not found");
    }

    let pathname: string;

    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return textResponse(400, "Bad request");
    }

    const relativePath = pathname.replace(/^\/+/, "");
    const normalized = path.normalize(relativePath);

    if (
      normalized === ".." ||
      normalized.startsWith(`..${path.sep}`) ||
      path.isAbsolute(normalized)
    ) {
      return textResponse(403, "Forbidden");
    }

    const candidate = path.resolve(root, normalized || "index.html");

    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
      return textResponse(403, "Forbidden");
    }

    try {
      return await serveFile(candidate, method);
    } catch {
      // Missing extension-less paths are SPA routes (e.g. /goals, /settings).
      if (!path.extname(relativePath)) {
        try {
          return await serveFile(path.join(root, "index.html"), method);
        } catch {
          return textResponse(404, "Application bundle not found");
        }
      }

      return textResponse(404, "Not found");
    }
  };
}

export function registerAppProtocol(protocolModule: Protocol, handler: ReturnType<typeof createAppProtocolHandler>): void {
  if (!protocolModule.isProtocolHandled(APP_SCHEME)) {
    protocolModule.handle(APP_SCHEME, handler);
  }
}
