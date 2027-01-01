import path from "node:path";
import { fileURLToPath } from "node:url";

import { FuseV1Options, FuseVersion } from "@electron/fuses";
import MakerNsis from "electron-forge-maker-nsis";
import { MakerZIP } from "@electron-forge/maker-zip";
import { FusesPlugin } from "@electron-forge/plugin-fuses";

const desktopDir = path.dirname(fileURLToPath(import.meta.url));
const iconPath = path.join(desktopDir, "assets", "icon.ico");

export default {
  packagerConfig: {
    name: "2027 Map",
    executableName: "2027Map",
    appBundleId: "com.planner2027.desktop",
    appVersion: "1.0.0",
    asar: true,
    icon: path.join(desktopDir, "assets", "icon"),
    extraResource: [
      path.join(desktopDir, "dist", "renderer"),
      iconPath,
    ],
    prune: true,
    ignore: [
      /^\/(?:src|scripts|out)(?:\/|$)/,
      /^\/dist\/renderer(?:\/|$)/,
      /^\/assets(?:\/|$)/,
      /^\/forge\.config\.mjs$/,
      /^\/package-lock\.json$/,
    ],
  },
  makers: [
    new MakerNsis({
      oneClick: false,
      perMachine: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      shortcutName: "2027 Map",
      uninstallDisplayName: "2027 Map",
      artifactName: "2027-Map-Setup-${version}.${ext}",
      installerIcon: iconPath,
      uninstallerIcon: iconPath,
      installerHeaderIcon: iconPath,
    }),
    new MakerZIP({}, ["win32"]),
  ],
  plugins: [
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
      [FuseV1Options.LoadBrowserProcessSpecificV8Snapshot]: false,
      [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
      [FuseV1Options.WasmTrapHandlers]: true,
    }),
  ],
};
