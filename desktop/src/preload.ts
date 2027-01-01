import { contextBridge } from "electron";

// Keep the preload surface intentionally tiny: the renderer only needs to know
// that it is running inside the secure desktop shell. No Node.js APIs or IPC
// handlers are exposed to the page.
const desktopBridge = Object.freeze({
  isDesktop: true,
  platform: process.platform,
});

contextBridge.exposeInMainWorld("plannerDesktop", desktopBridge);
