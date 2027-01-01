import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  app,
  BrowserWindow,
  Menu,
  protocol,
  screen,
  session,
  shell,
  type WebFrameMain,
} from "electron";

import {
  APP_ENTRY_URL,
  APP_ORIGIN,
  APP_SCHEME,
  getApiOrigin,
  getApiUrl,
  getDevServerUrl,
} from "./config";
import { createAppProtocolHandler } from "./protocol";

const APP_NAME = "2027 Map";
const APP_USER_MODEL_ID = "com.planner2027.desktop";
const MIN_WINDOW_WIDTH = 1024;
const MIN_WINDOW_HEIGHT = 700;
const DEFAULT_WINDOW_WIDTH = 1280;
const DEFAULT_WINDOW_HEIGHT = 820;
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);

interface PersistedWindowState {
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  maximized?: boolean;
}

interface OriginTracker {
  originsByRequestId: Map<number, string>;
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const hasSingleInstanceLock = app.requestSingleInstanceLock();
const smokeResultPath = process.env.DESKTOP_SMOKE_RESULT?.trim() || null;
const isSmokeTest =
  process.argv.includes("--smoke-test") || Boolean(smokeResultPath);
let mainWindow: BrowserWindow | null = null;

app.setName(APP_NAME);

function getRendererRoot(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "renderer")
    : path.join(__dirname, "renderer");
}

function getWindowStatePath(): string {
  return path.join(app.getPath("userData"), "window-state.json");
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function loadWindowState(): PersistedWindowState {
  try {
    const raw = readFileSync(getWindowStatePath(), "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const state: PersistedWindowState = {};

    if (
      isFiniteNumber(parsed.width) &&
      parsed.width >= MIN_WINDOW_WIDTH
    ) {
      state.width = Math.round(parsed.width);
    }

    if (
      isFiniteNumber(parsed.height) &&
      parsed.height >= MIN_WINDOW_HEIGHT
    ) {
      state.height = Math.round(parsed.height);
    }

    if (isFiniteNumber(parsed.x) && isFiniteNumber(parsed.y)) {
      const savedX = parsed.x;
      const savedY = parsed.y;
      const visibleOnDisplay = screen.getAllDisplays().some((display) => {
        const area = display.workArea;
        const width = state.width ?? DEFAULT_WINDOW_WIDTH;
        const height = state.height ?? DEFAULT_WINDOW_HEIGHT;
        const overlapWidth =
          Math.min(savedX + width, area.x + area.width) -
          Math.max(savedX, area.x);
        const overlapHeight =
          Math.min(savedY + height, area.y + area.height) -
          Math.max(savedY, area.y);

        return overlapWidth >= 100 && overlapHeight >= 100;
      });

      if (visibleOnDisplay) {
        state.x = Math.round(savedX);
        state.y = Math.round(savedY);
      }
    }

    state.maximized = parsed.maximized === true;
    return state;
  } catch {
    return {};
  }
}

function saveWindowState(window: BrowserWindow): void {
  if (isSmokeTest) {
    return;
  }

  try {
    const bounds = window.getNormalBounds();
    const state: PersistedWindowState = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      maximized: window.isMaximized(),
    };
    const statePath = getWindowStatePath();
    writeFileSync(statePath, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Window state persistence is best-effort only.
  }
}

function isAllowedAppUrl(url: string, allowedOrigins: Set<string>): boolean {
  try {
    const parsed = new URL(url);

    if (parsed.protocol === `${APP_SCHEME}:` && parsed.hostname === "bundle") {
      return allowedOrigins.has(APP_ORIGIN);
    }

    return allowedOrigins.has(parsed.origin);
  } catch {
    return false;
  }
}

async function openExternalSafely(url: string): Promise<void> {
  try {
    const parsed = new URL(url);

    if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return;
    }

    await shell.openExternal(parsed.toString());
  } catch {
    // Ignore malformed or blocked URLs.
  }
}

function getFrameOrigin(
  frame: WebFrameMain | null | undefined,
  allowedOrigins: Set<string>,
): string | null {
  if (!frame) {
    return null;
  }

  try {
    const parsed = new URL(frame.url);

    if (parsed.protocol === `${APP_SCHEME}:` && parsed.hostname === "bundle") {
      return allowedOrigins.has(APP_ORIGIN) ? APP_ORIGIN : null;
    }

    return allowedOrigins.has(parsed.origin) ? parsed.origin : null;
  } catch {
    return null;
  }
}

function configureSessionSecurity(
  apiOrigin: string,
  allowedOrigins: Set<string>,
): OriginTracker {
  const ses = session.defaultSession;

  ses.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  ses.setPermissionCheckHandler(() => false);

  const apiUrlPattern = `${apiOrigin}/*`;
  const originTracker: OriginTracker = {
    originsByRequestId: new Map(),
  };

  ses.webRequest.onBeforeSendHeaders(
    { urls: [apiUrlPattern] },
    (details, callback) => {
      const headers = details.requestHeaders;
      const originKey = Object.keys(headers).find(
        (key) => key.toLowerCase() === "origin",
      );
      const headerOrigin = originKey ? headers[originKey] : undefined;
      const requestOrigin =
        headerOrigin && allowedOrigins.has(headerOrigin)
          ? headerOrigin
          : getFrameOrigin(details.frame, allowedOrigins);

      if (requestOrigin) {
        originTracker.originsByRequestId.set(details.id, requestOrigin);
      }

      callback({ requestHeaders: headers });
    },
  );

  ses.webRequest.onHeadersReceived(
    { urls: [apiUrlPattern] },
    (details, callback) => {
      const responseHeaders = details.responseHeaders;

      if (!responseHeaders) {
        callback({ responseHeaders });
        return;
      }

      const trackedOrigin = originTracker.originsByRequestId.get(details.id);
      originTracker.originsByRequestId.delete(details.id);
      const requestOrigin =
        trackedOrigin || getFrameOrigin(details.frame, allowedOrigins);

      if (!requestOrigin) {
        callback({ responseHeaders });
        return;
      }

      // The deployed API only allowlists browser website origins. The desktop
      // renderer runs from app://bundle, so reflect only our own trusted
      // renderer origin for requests to the configured production API origin.
      // No other origin or host is modified.
      const headers: Record<string, string[]> = {};

      for (const [key, value] of Object.entries(responseHeaders)) {
        const lowerKey = key.toLowerCase();

        if (
          lowerKey === "access-control-allow-origin" ||
          lowerKey === "access-control-allow-credentials" ||
          lowerKey === "access-control-allow-methods" ||
          lowerKey === "access-control-allow-headers" ||
          lowerKey === "vary"
        ) {
          continue;
        }

        headers[key] = value;
      }

      headers["Access-Control-Allow-Origin"] = [requestOrigin];
      headers["Access-Control-Allow-Credentials"] = ["true"];
      headers["Vary"] = ["Origin"];

      if (details.method.toUpperCase() === "OPTIONS") {
        headers["Access-Control-Allow-Methods"] = [
          "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        ];
        headers["Access-Control-Allow-Headers"] = [
          "Content-Type, Authorization, X-Client-Platform",
        ];
      }

      callback({ responseHeaders: headers });
    },
  );

  ses.webRequest.onCompleted({ urls: [apiUrlPattern] }, (details) => {
    originTracker.originsByRequestId.delete(details.id);
  });

  ses.webRequest.onErrorOccurred({ urls: [apiUrlPattern] }, (details) => {
    originTracker.originsByRequestId.delete(details.id);
  });

  return originTracker;
}

function attachNavigationGuards(
  window: BrowserWindow,
  allowedOrigins: Set<string>,
): void {
  const webContents = window.webContents;

  webContents.setWindowOpenHandler(({ url }) => {
    void openExternalSafely(url);
    return { action: "deny" };
  });

  webContents.on("will-navigate", (event, url) => {
    if (isAllowedAppUrl(url, allowedOrigins)) {
      return;
    }

    event.preventDefault();
    void openExternalSafely(url);
  });

  webContents.on("will-redirect", (event, url) => {
    if (isAllowedAppUrl(url, allowedOrigins)) {
      return;
    }

    event.preventDefault();
    void openExternalSafely(url);
  });

  webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
}

function createMainWindow(allowedOrigins: Set<string>): BrowserWindow {
  const state = loadWindowState();
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, "icon.ico")
    : path.join(__dirname, "..", "assets", "icon.ico");

  const window = new BrowserWindow({
    width: state.width ?? DEFAULT_WINDOW_WIDTH,
    height: state.height ?? DEFAULT_WINDOW_HEIGHT,
    x: state.x,
    y: state.y,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    show: false,
    backgroundColor: "#102116",
    title: APP_NAME,
    autoHideMenuBar: true,
    icon: existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      devTools: !app.isPackaged && !isSmokeTest,
    },
  });

  window.setMenuBarVisibility(false);
  attachNavigationGuards(window, allowedOrigins);

  if (state.maximized) {
    window.maximize();
  }

  window.on("ready-to-show", () => {
    if (!isSmokeTest) {
      window.show();
    }
  });

  window.on("close", () => {
    saveWindowState(window);
  });

  window.on("closed", () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  return window;
}

interface SmokeResult {
  passed: boolean;
  error?: string;
  main?: Record<string, unknown>;
  renderer?: Record<string, unknown>;
  cspViolations?: string[];
  checks?: Record<string, boolean>;
}

async function writeSmokeResult(result: SmokeResult): Promise<void> {
  const serialized = JSON.stringify(result, null, 2);

  if (smokeResultPath) {
    await mkdir(path.dirname(smokeResultPath), { recursive: true });
    await writeFile(smokeResultPath, serialized, "utf8");
  }

  console.log(serialized);
}

async function runSmokeTest(
  window: BrowserWindow,
  apiUrl: string,
  cspViolations: string[],
): Promise<void> {
  try {
    const rendererResult = (await window.webContents.executeJavaScript(
      `(async () => {
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const apiBase = ${JSON.stringify(apiUrl)};
        let health = null;
        let refresh = null;

        try {
          const response = await fetch(apiBase + "/health", {
            credentials: "include",
          });
          const text = await response.text();
          health = {
            ok: response.ok,
            status: response.status,
            contentType: response.headers.get("content-type"),
            body: text.slice(0, 300),
          };
        } catch (error) {
          health = { error: String(error) };
        }

        try {
          const response = await fetch(apiBase + "/auth/refresh", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          });
          const text = await response.text();
          refresh = {
            readable: true,
            status: response.status,
            body: text.slice(0, 200),
          };
        } catch (error) {
          refresh = { readable: false, error: String(error) };
        }

        let rootText = "";
        for (let attempt = 0; attempt < 50; attempt += 1) {
          rootText = (document.getElementById("root")?.innerText || "").trim();
          const isLoading = rootText.includes("Loading your 2027 Map");
          if (rootText.length > 20 && !isLoading) break;
          await sleep(200);
        }

        const scriptUrls = Array.from(document.scripts)
          .map((script) => script.src)
          .filter(Boolean);
        const stylesheetUrls = Array.from(
          document.querySelectorAll('link[rel="stylesheet"]')
        )
          .map((link) => link.href)
          .filter(Boolean);
        const assetUrls = [...scriptUrls, ...stylesheetUrls];
        const localAssets = assetUrls.filter((url) => url.startsWith("app://bundle/"));
        const nonLocalAssets = assetUrls.filter((url) => !url.startsWith("app://bundle/"));
        const resourceEntries = performance.getEntriesByType("resource").map((entry) => entry.name);
        const remoteResources = resourceEntries.filter(
          (name) => !name.startsWith("app://bundle/") && !name.startsWith("data:") && !name.startsWith("blob:")
        );

        const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');

        return {
          href: location.href,
          pathname: location.pathname,
          origin: location.origin,
          title: document.title,
          hasRoot: Boolean(document.getElementById("root")),
          rootText: rootText.slice(0, 400),
          csp: cspMeta ? cspMeta.getAttribute("content") : null,
          localAssetCount: localAssets.length,
          nonLocalAssets: nonLocalAssets.slice(0, 10),
          remoteResources: remoteResources.slice(0, 10),
          preload: window.plannerDesktop || null,
          nodeRequire: typeof window.require,
          nodeProcess: typeof window.process,
          health,
          refresh,
        };
      })()`,
    )) as Record<string, unknown>;

    const renderer = rendererResult as {
      origin?: string;
      pathname?: string;
      title?: string;
      rootText?: string;
      csp?: string | null;
      localAssetCount?: number;
      nonLocalAssets?: string[];
      preload?: { isDesktop?: boolean } | null;
      nodeRequire?: string;
      nodeProcess?: string;
      health?: { ok?: boolean; status?: number } | null;
      refresh?: { readable?: boolean } | null;
      remoteResources?: string[];
    };

    const checks: Record<string, boolean> = {
      localRendererLoaded:
        renderer.origin === APP_ORIGIN &&
        renderer.pathname === "/" &&
        (renderer.localAssetCount ?? 0) > 0 &&
        (renderer.nonLocalAssets?.length ?? 0) === 0,
      titleOk: typeof renderer.title === "string" && /2027 Map/i.test(renderer.title),
      rendered:
        (renderer.rootText?.length ?? 0) > 20 &&
        !renderer.rootText?.includes("Loading your 2027 Map"),
      cspPresent: Boolean(renderer.csp),
      cspNoViolations: cspViolations.length === 0,
      preloadOk: renderer.preload?.isDesktop === true,
      nodeIsolation:
        renderer.nodeRequire === "undefined" &&
        renderer.nodeProcess === "undefined",
      apiHealthOk:
        renderer.health?.ok === true && renderer.health?.status === 200,
      apiCorsReadable: renderer.refresh?.readable === true,
    };

    const result: SmokeResult = {
      passed: Object.values(checks).every(Boolean),
      main: {
        packaged: app.isPackaged,
        version: app.getVersion(),
        apiUrl,
        resourcesPath: app.isPackaged ? process.resourcesPath : undefined,
        rendererRoot: getRendererRoot(),
      },
      renderer: rendererResult,
      cspViolations,
      checks,
    };

    await writeSmokeResult(result);
    app.exit(result.passed ? 0 : 1);
  } catch (error) {
    const result: SmokeResult = {
      passed: false,
      error: error instanceof Error ? error.stack || error.message : String(error),
      cspViolations,
    };
    await writeSmokeResult(result);
    app.exit(1);
  }
}

async function startApplication(): Promise<void> {
  if (process.platform === "win32") {
    app.setAppUserModelId(APP_USER_MODEL_ID);
  }

  Menu.setApplicationMenu(null);

  const devServerUrl = getDevServerUrl();
  const apiUrl = getApiUrl();
  const apiOrigin = getApiOrigin();
  const allowedOrigins = new Set<string>([APP_ORIGIN]);

  if (devServerUrl) {
    try {
      allowedOrigins.add(new URL(devServerUrl).origin);
    } catch {
      // Invalid override is ignored by getDevServerUrl.
    }
  }

  registerAppProtocolHandler();

  configureSessionSecurity(apiOrigin, allowedOrigins);

  const cspViolations: string[] = [];
  const window = createMainWindow(allowedOrigins);
  mainWindow = window;

  window.webContents.on("console-message", (details) => {
    if (
      details.message.includes("Content Security Policy") ||
      details.message.includes("Refused to")
    ) {
      cspViolations.push(details.message);
    }
  });

  const targetUrl = devServerUrl ? `${devServerUrl}/` : APP_ENTRY_URL;

  window.webContents.once("did-finish-load", () => {
    if (isSmokeTest) {
      void runSmokeTest(window, apiUrl, cspViolations);
    }
  });

  window.webContents.once("did-fail-load", (_event, errorCode, errorDescription, validatedUrl) => {
    if (isSmokeTest) {
      void writeSmokeResult({
        passed: false,
        error: `Failed to load ${validatedUrl}: ${errorDescription} (${errorCode})`,
        main: {
          packaged: app.isPackaged,
          apiUrl,
          rendererRoot: getRendererRoot(),
        },
      }).then(() => app.exit(1));
    }
  });

  try {
    await window.loadURL(targetUrl);
  } catch (error) {
    if (isSmokeTest) {
      await writeSmokeResult({
        passed: false,
        error: error instanceof Error ? error.stack || error.message : String(error),
        main: {
          packaged: app.isPackaged,
          apiUrl,
          rendererRoot: getRendererRoot(),
        },
      });
      app.exit(1);
    }
  }
}

function registerAppProtocolHandler(): void {
  const rendererRoot = getRendererRoot();

  if (!existsSync(path.join(rendererRoot, "index.html")) && !getDevServerUrl()) {
    throw new Error(
      `Renderer bundle not found at ${rendererRoot}. Run the desktop renderer build first.`,
    );
  }

  if (!protocol.isProtocolHandled(APP_SCHEME)) {
    protocol.handle(APP_SCHEME, createAppProtocolHandler(rendererRoot));
  }
}

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) {
      return;
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    if (!isSmokeTest) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(startApplication).catch(async (error: unknown) => {
    if (isSmokeTest) {
      await writeSmokeResult({
        passed: false,
        error: error instanceof Error ? error.stack || error.message : String(error),
      });
      app.exit(1);
      return;
    }

    console.error(error);
    app.quit();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && !isSmokeTest) {
      void startApplication();
    }
  });
}
