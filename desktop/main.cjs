"use strict";

const { app, BrowserWindow, net, session, shell } = require("electron");
const { createReadStream } = require("node:fs");
const { stat } = require("node:fs/promises");
const path = require("node:path");
const { Readable } = require("node:stream");

const appId = "com.kutaycerrah.quietorbit";
const appOrigin = "https://quiet-orbit.localhost";
const youtubeEmbedRequests = {
  urls: ["https://www.youtube-nocookie.com/embed/*", "https://www.youtube.com/embed/*"],
};
const contentRoot = path.join(app.getAppPath(), "dist");
const mediaTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".wav": "audio/wav",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const externalHosts = new Set([
  "commons.wikimedia.org",
  "creativecommons.org",
  "flagcdn.com",
  "incompetech.com",
  "open.spotify.com",
  "www.pexels.com",
  "www.youtube.com",
]);
const policy = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "frame-src https://www.youtube-nocookie.com https://open.spotify.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

let window;

function configureYouTubeIdentity(webRequest) {
  // YouTube expects a desktop embed to identify the installed app in Referer.
  webRequest.onBeforeSendHeaders(youtubeEmbedRequests, ({ requestHeaders }, respond) => {
    const previous = Object.keys(requestHeaders).find((name) => name.toLowerCase() === "referer");
    if (previous) delete requestHeaders[previous];
    requestHeaders.Referer = `https://${appId}/`;
    respond({ requestHeaders });
  });
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end) return null;
  return { start, end };
}

async function requestResource(request) {
  const url = new URL(request.url);
  if (url.origin !== appOrigin) {
    return net.fetch(request, { bypassCustomProtocolHandlers: true });
  }
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
  let relative = "index.html";
  if (url.pathname !== "/") {
    try {
      relative = decodeURIComponent(url.pathname.slice(1));
    } catch {
      return new Response(null, { status: 400 });
    }
  }
  const file = path.resolve(contentRoot, relative);
  const localPath = path.relative(contentRoot, file);
  if (!localPath || localPath === ".." || localPath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(localPath) || localPath === "mola-masasi.zip" || relative.includes("\0")) {
    return new Response(null, { status: 404 });
  }

  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return new Response(null, { status: 404 });
  const headers = {
    "Accept-Ranges": "bytes",
    "Content-Security-Policy": policy,
    "Content-Type": mediaTypes[path.extname(file)] ?? "application/octet-stream",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Content-Type-Options": "nosniff",
  };
  const header = request.headers.get("range");
  const range = header && byteRange(header, info.size);
  if (header && !range) {
    headers["Content-Range"] = `bytes */${info.size}`;
    return new Response(null, { status: 416, headers });
  }
  const status = range ? 206 : 200;
  headers["Content-Length"] = String(range ? range.end - range.start + 1 : info.size);
  if (range) headers["Content-Range"] = `bytes ${range.start}-${range.end}/${info.size}`;
  const body = request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file, range || undefined));
  return new Response(body, { status, headers });
}

function openExternal(url) {
  const target = new URL(url);
  if (target.protocol === "https:" && externalHosts.has(target.hostname) &&
    !target.username && !target.password && !target.port) {
    shell.openExternal(target.href).catch(() => {});
  }
}

function showWindow() {
  window = new BrowserWindow({
    title: "Quiet Orbit",
    width: 1360,
    height: 900,
    minWidth: 350,
    minHeight: 420,
    backgroundColor: "#19182a",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin === appOrigin) return;
    event.preventDefault();
    openExternal(url);
  });
  window.on("closed", () => { window = undefined; });
  window.loadURL(appOrigin).catch((error) => {
    console.error("Could not load Quiet Orbit:", error);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(() => {
    if (process.platform === "win32") app.setAppUserModelId(appId);
    const desktopSession = session.defaultSession;
    configureYouTubeIdentity(desktopSession.webRequest);
    desktopSession.protocol.handle("https", requestResource);
    desktopSession.setPermissionRequestHandler((_contents, permission, respond) => {
      respond(permission === "fullscreen");
    });
    showWindow();
    app.on("activate", () => {
      if (!window) showWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
