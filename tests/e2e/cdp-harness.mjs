import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function findFreePort(host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, host, () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

export async function waitForHttpReady(url, { timeoutMs = 45000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { redirect: "follow" });
      if (res.status >= 200 && res.status < 400) {
        return res.status;
      }
      lastError = new Error(`HTTP ${res.status} from ${url}`);
    } catch (err) {
      lastError = err;
    }
    await sleep(intervalMs);
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message || "unknown error"}`);
}

export async function startNextServer({ repoRoot, port }) {
  const nextBin = path.join(repoRoot, "node_modules", "next", "dist", "bin", "next");
  if (!fs.existsSync(nextBin)) {
    throw new Error(`Next.js CLI binary not found at ${nextBin}`);
  }
  const actualPort = port || (await findFreePort("127.0.0.1"));
  const stdoutChunks = [];
  const stderrChunks = [];
  const serverProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(actualPort), "-H", "127.0.0.1"],
    {
      cwd: repoRoot,
      env: { ...process.env, NODE_ENV: "production" },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  serverProc.stdout?.on("data", (d) => {
    if (stdoutChunks.length < 50) stdoutChunks.push(d.toString("utf8"));
  });
  serverProc.stderr?.on("data", (d) => {
    if (stderrChunks.length < 50) stderrChunks.push(d.toString("utf8"));
  });

  let exited = false;
  serverProc.once("exit", () => {
    exited = true;
  });

  const baseUrl = `http://127.0.0.1:${actualPort}`;
  try {
    await waitForHttpReady(`${baseUrl}/api/catalog`, { timeoutMs: 45000, intervalMs: 500 });
  } catch (err) {
    try {
      serverProc.kill("SIGKILL");
    } catch {
      // ignore
    }
    const logs = `${stdoutChunks.join("")}\n${stderrChunks.join("")}`.trim();
    throw new Error(`${err.message}\nNext.js logs:\n${logs}`);
  }

  return {
    baseUrl,
    port: actualPort,
    proc: serverProc,
    async stop() {
      if (exited || serverProc.killed) return;
      const exitPromise = new Promise((resolve) => {
        serverProc.once("exit", resolve);
      });
      try {
        serverProc.kill("SIGKILL");
      } catch {
        // ignore
      }
      await Promise.race([exitPromise, sleep(4000)]);
    },
  };
}

async function rmDirWithRetry(dirPath, attempts = 15, delayMs = 200) {
  for (let i = 0; i < attempts; i++) {
    try {
      fs.rmSync(dirPath, { recursive: true, force: true });
      if (!fs.existsSync(dirPath)) return true;
    } catch {
      // Windows may delay handle release briefly
    }
    await sleep(delayMs);
  }
  return !fs.existsSync(dirPath);
}

export class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.consoleErrors = [];
    this.exceptions = [];
    this.loadingFailed = [];
    this.httpResponses = [];
    this.allowedStatuses = new Set();
    this.viewport = null;
  }

  async connect(timeoutMs = 15000) {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        reject(new Error(`CDP WebSocket connect timed out: ${this.wsUrl}`));
      }, timeoutMs);

      ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener("error", (evt) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${evt.message || "unknown"}`));
      });
      ws.addEventListener("message", (evt) => {
        const msg = JSON.parse(typeof evt.data === "string" ? evt.data : evt.data.toString());
        if (typeof msg.id === "number") {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.error) {
              entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message} (${msg.error.code})`));
            } else {
              entry.resolve(msg.result);
            }
          }
        } else if (msg.method) {
          this.#handleEvent(msg.method, msg.params || {});
        }
      });
      ws.addEventListener("close", () => {
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error(`CDP socket closed while waiting for ${entry.method} (#${id})`));
        }
        this.pending.clear();
      });
    });

    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Network.enable");
  }

  #handleEvent(method, params) {
    if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      const text = (params.args || [])
        .map((a) => a.value ?? a.description ?? a.type ?? "")
        .join(" ");
      this.consoleErrors.push({ text, ts: Date.now() });
    } else if (method === "Runtime.exceptionThrown") {
      const d = params.exceptionDetails || {};
      const desc = d.exception?.description || d.text || "Uncaught exception";
      this.exceptions.push({ text: desc, url: d.url || "", line: d.lineNumber ?? 0, ts: Date.now() });
    } else if (method === "Network.loadingFailed") {
      if (!params.canceled) {
        this.loadingFailed.push({
          requestId: params.requestId,
          type: params.type || "",
          errorText: params.errorText || "loadingFailed",
          ts: Date.now(),
        });
      }
    } else if (method === "Network.responseReceived") {
      const resp = params.response || {};
      const status = Number(resp.status || 0);
      if (status >= 400 && !this.allowedStatuses.has(status)) {
        this.httpResponses.push({
          url: resp.url || "",
          status,
          type: params.type || "",
          ts: Date.now(),
        });
      }
    }

    const set = this.listeners.get(method);
    if (set) {
      for (const fn of [...set]) {
        try {
          fn(params);
        } catch {
          // ignore listener error
        }
      }
    }
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  send(method, params = {}, timeoutMs = 20000) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`CDP WebSocket not open for ${method}`));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command timed out (${timeoutMs}ms): ${method}`));
      }, timeoutMs);
      this.pending.set(id, { method, resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  resetErrorLogs() {
    this.consoleErrors.length = 0;
    this.exceptions.length = 0;
    this.loadingFailed.length = 0;
    this.httpResponses.length = 0;
  }

  getErrorSummary() {
    return {
      consoleErrors: [...this.consoleErrors],
      exceptions: [...this.exceptions],
      loadingFailed: [...this.loadingFailed],
      httpErrors: [...this.httpResponses],
    };
  }

  async withAllowedHttpStatuses(statuses, fn) {
    const prev = new Set(this.allowedStatuses);
    for (const s of statuses) this.allowedStatuses.add(s);
    try {
      return await fn();
    } finally {
      this.allowedStatuses = prev;
    }
  }

  async setViewport(width, height, isMobile = false) {
    this.viewport = { width, height, isMobile: Boolean(isMobile) };
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: isMobile ? 2 : 1,
      mobile: Boolean(isMobile),
    });
  }

  async navigate(url, timeoutMs = 25000) {
    const loaded = new Promise((resolve) => {
      const off = this.on("Page.loadEventFired", () => {
        off();
        resolve();
      });
    });
    await this.send("Page.navigate", { url });
    await Promise.race([loaded, sleep(timeoutMs)]);
    await this.waitFor(
      () => document.readyState === "complete",
      { timeoutMs: 10000, description: "document.readyState === complete" }
    );
    await this.evalFn(async () => {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      return true;
    });
    await sleep(300);
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        "Runtime.evaluate exception";
      throw new Error(msg);
    }
    return res.result ? res.result.value : undefined;
  }

  async evalFn(fn, ...args) {
    const serializedArgs = args.map((a) => (a === undefined ? "undefined" : JSON.stringify(a))).join(", ");
    const expr = `(${fn.toString()})(${serializedArgs})`;
    return this.eval(expr);
  }

  async pressKey(key, { code, windowsVirtualKeyCode, nativeVirtualKeyCode } = {}) {
    const defaultVkMap = {
      Escape: 27,
      Enter: 13,
      Tab: 9,
      " ": 32,
      Backspace: 8,
      ArrowUp: 38,
      ArrowDown: 40,
      ArrowLeft: 37,
      ArrowRight: 39,
    };
    const vk = windowsVirtualKeyCode ?? defaultVkMap[key] ?? 0;
    const nvk = nativeVirtualKeyCode ?? vk;
    const keyCode = code ?? (key === " " ? "Space" : key);
    await this.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code: keyCode,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: nvk,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code: keyCode,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: nvk,
    });
  }

  async pressEscape() {
    await this.pressKey("Escape", {
      code: "Escape",
      windowsVirtualKeyCode: 27,
      nativeVirtualKeyCode: 27,
    });
  }

  async clickAt(x, y, { button = "left", clickCount = 1 } = {}) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: rx,
      y: ry,
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: rx,
      y: ry,
      button,
      clickCount,
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: rx,
      y: ry,
      button,
      clickCount,
    });
  }

  async waitFor(fn, { timeoutMs = 12000, intervalMs = 120, description = "condition" } = {}, ...args) {
    const deadline = Date.now() + timeoutMs;
    let lastErr = null;
    while (Date.now() < deadline) {
      try {
        const val = await this.evalFn(fn, ...args);
        if (val) return val;
      } catch (err) {
        lastErr = err;
      }
      await sleep(intervalMs);
    }
    throw new Error(`waitFor timed out (${description})${lastErr ? `: ${lastErr.message}` : ""}`);
  }

  async capturePng(filePath) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const result = await this.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    const buf = Buffer.from(result.data, "base64");
    if (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
      throw new Error(`Invalid PNG screenshot buffer at ${filePath}`);
    }
    fs.writeFileSync(filePath, buf);
    return buf.length;
  }

  async checkLayoutAndImages({ label = "view", scrollToBottom = false } = {}) {
    if (scrollToBottom) {
      await this.evalFn(async () => {
        const step = Math.max(300, Math.floor(window.innerHeight * 0.8));
        for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 90));
        }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 150));
        return true;
      });
    }

    // Trigger decoding for every visible lazy <img> without leaving page scrolled randomly
    await this.evalFn(async () => {
      const prevY = window.scrollY;
      const imgs = [...document.images].filter((img) => {
        const cs = getComputedStyle(img);
        return cs.display !== "none" && cs.visibility !== "hidden" && img.getClientRects().length > 0;
      });
      for (const img of imgs) {
        if (!img.complete || img.naturalWidth === 0) {
          img.scrollIntoView({ block: "center", inline: "nearest" });
          const start = Date.now();
          while ((!img.complete || img.naturalWidth === 0) && Date.now() - start < 3000) {
            await new Promise((r) => setTimeout(r, 60));
          }
        }
      }
      window.scrollTo(0, prevY);
      return true;
    });

    const expectedW = this.viewport?.width || 0;
    const expectedH = this.viewport?.height || 0;

    const report = await this.evalFn((expW, expH) => {
      const clientW = document.documentElement.clientWidth || 0;
      const clientH = document.documentElement.clientHeight || 0;
      const innerW = expW > 0 ? Math.min(expW, clientW || expW) : (clientW || window.innerWidth);
      const innerH = expH > 0 ? Math.min(expH, clientH || expH) : (clientH || window.innerHeight);
      const winInnerW = window.innerWidth;
      const winInnerH = window.innerHeight;
      const docScrollW = document.documentElement.scrollWidth;
      const bodyScrollW = document.body ? document.body.scrollWidth : 0;

      const imgs = [...document.images].map((img) => {
        const cs = getComputedStyle(img);
        const visible =
          cs.display !== "none" &&
          cs.visibility !== "hidden" &&
          parseFloat(cs.opacity || "1") > 0 &&
          img.getClientRects().length > 0;
        return {
          src: img.currentSrc || img.getAttribute("src") || "",
          alt: img.alt || "",
          visible,
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        };
      });
      const brokenImages = imgs.filter((i) => i.visible && (!i.complete || i.naturalWidth <= 0));

      const isInsideHorizontalScroller = (el) => {
        let cur = el.parentElement;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const cs = getComputedStyle(cur);
          if (
            (cs.overflowX === "auto" || cs.overflowX === "scroll") &&
            cur.scrollWidth > cur.clientWidth + 2
          ) {
            const sr = cur.getBoundingClientRect();
            return { scrollerRect: { left: sr.left, right: sr.right, width: sr.width } };
          }
          cur = cur.parentElement;
        }
        return null;
      };

      const isInsideFixedOrModalClipper = (el) => {
        let cur = el.parentElement;
        while (cur && cur !== document.body) {
          const cs = getComputedStyle(cur);
          if (
            (cs.overflowY === "auto" || cs.overflowY === "scroll") &&
            cur.scrollHeight > cur.clientHeight + 2
          ) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const hasVisuallyHiddenSelfOrAncestor = (el, elCs, elRect) => {
        let cur = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const cs = cur === el ? elCs : getComputedStyle(cur);
          const r = cur === el ? elRect : cur.getBoundingClientRect();
          if (cur.classList.contains("sr-only")) return true;
          if (cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)") return true;
          if (
            r.width <= 2 &&
            r.height <= 2 &&
            (cs.overflow === "hidden" || cs.position === "absolute" || cs.position === "fixed")
          ) {
            return true;
          }
          if (
            (cs.position === "absolute" || cs.position === "fixed") &&
            (r.left <= -1000 || r.right <= -1000)
          ) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const isOffscreenFixedContext = (el) => {
        let cur = el;
        let hasOffscreenTransform = false;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const cs = getComputedStyle(cur);
          const r = cur.getBoundingClientRect();
          if (cs.transform !== "none" && (r.right <= 0 || r.left >= innerW)) {
            hasOffscreenTransform = true;
          }
          if (cs.position === "fixed") {
            if (((r.right <= 0 || r.left >= innerW) && cs.transform !== "none") || hasOffscreenTransform) {
              return true;
            }
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const hasFixedAncestor = (el) => {
        let cur = el.parentElement;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (getComputedStyle(cur).position === "fixed") return true;
          cur = cur.parentElement;
        }
        return false;
      };

      const isClippedByLocalOverflowHidden = (el, cs) => {
        const tag = el.tagName;
        if (tag !== "IMG" && tag !== "SVG" && cs.transform === "none") return false;
        let cur = el.parentElement;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const curCs = getComputedStyle(cur);
          if (curCs.overflowX === "hidden") {
            const cr = cur.getBoundingClientRect();
            if (cr.left >= -2 && cr.right <= innerW + 2) {
              return true;
            }
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const controls = [
        ...document.querySelectorAll("button, a[href], input, select, textarea, [role='button']"),
      ];
      const clippedControls = [];
      for (const el of controls) {
        const cs = getComputedStyle(el);
        if (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          parseFloat(cs.opacity || "1") === 0 ||
          el.classList.contains("sr-only")
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (hasVisuallyHiddenSelfOrAncestor(el, cs, rect)) continue;
        if (isOffscreenFixedContext(el)) continue;

        const scroller = isInsideHorizontalScroller(el);
        if (scroller) {
          if (scroller.scrollerRect.left < -2 || scroller.scrollerRect.right > innerW + 2) {
            clippedControls.push({
              tag: el.tagName,
              text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 50),
              reason: "scroller_outside_viewport",
              rect: { left: rect.left, right: rect.right, innerW },
            });
          }
          continue;
        }

        if (rect.left < -2 || rect.right > innerW + 2) {
          // Ignore elements positioned inside a vertically scrollable off-screen area only horizontally
          clippedControls.push({
            tag: el.tagName,
            text: (el.textContent || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "")
              .trim()
              .slice(0, 50),
            reason: "horizontal_clip",
            rect: { left: Math.round(rect.left), right: Math.round(rect.right), innerW },
          });
        }

        // Fixed bottom bars must stay inside viewport height
        if (cs.position === "fixed" || el.closest("nav[aria-label='Mobile bottom navigation']")) {
          if (rect.top < -2 || rect.bottom > innerH + 2) {
            clippedControls.push({
              tag: el.tagName,
              text: (el.textContent || "").trim().slice(0, 50),
              reason: "fixed_bar_vertical_clip",
              rect: { top: Math.round(rect.top), bottom: Math.round(rect.bottom), innerH },
            });
          }
        }

        // Multi-line text clipping inside buttons/links without intentional truncate/line-clamp
        if (
          (el.tagName === "BUTTON" || el.tagName === "A") &&
          !el.className.toString().includes("line-clamp") &&
          !el.className.toString().includes("truncate") &&
          cs.overflowY === "hidden" &&
          !isInsideFixedOrModalClipper(el) &&
          el.scrollHeight > el.clientHeight + 4
        ) {
          clippedControls.push({
            tag: el.tagName,
            text: (el.textContent || "").trim().slice(0, 50),
            reason: "text_vertical_overflow",
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
          });
        }
      }

      // Inspect visible non-fixed/flow elements to catch horizontal overflow masked by overflow-x: clip
      const flowOverflowElements = [];
      if (document.body) {
        const allEls = document.body.querySelectorAll("*");
        for (const el of allEls) {
          const tag = el.tagName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE") continue;
          if (el instanceof SVGElement && tag.toLowerCase() !== "svg") continue;
          const cs = getComputedStyle(el);
          if (
            cs.display === "none" ||
            cs.visibility === "hidden" ||
            parseFloat(cs.opacity || "1") === 0 ||
            el.getClientRects().length === 0
          ) {
            continue;
          }
          if (cs.position === "fixed" || hasFixedAncestor(el)) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (hasVisuallyHiddenSelfOrAncestor(el, cs, rect)) continue;

          const scroller = isInsideHorizontalScroller(el);
          if (scroller) {
            if (scroller.scrollerRect.left < -2 || scroller.scrollerRect.right > innerW + 2) {
              flowOverflowElements.push({
                tag,
                className: typeof el.className === "string" ? el.className.slice(0, 60) : "",
                text: (el.textContent || "").trim().slice(0, 40),
                reason: "scroller_outside_viewport",
                rect: { left: Math.round(rect.left), right: Math.round(rect.right), innerW },
              });
              if (flowOverflowElements.length >= 10) break;
            }
            continue;
          }

          if (isClippedByLocalOverflowHidden(el, cs)) continue;

          if (rect.right > innerW + 2 || rect.left < -2) {
            flowOverflowElements.push({
              tag,
              className: typeof el.className === "string" ? el.className.slice(0, 60) : "",
              text: (el.textContent || "").trim().slice(0, 40),
              reason: "flow_horizontal_overflow",
              rect: { left: Math.round(rect.left), right: Math.round(rect.right), innerW },
            });
            if (flowOverflowElements.length >= 10) break;
          }
        }
      }

      return {
        innerW,
        innerH,
        winInnerW,
        winInnerH,
        docScrollW,
        bodyScrollW,
        overflowOk:
          docScrollW <= innerW &&
          bodyScrollW <= innerW &&
          winInnerW <= (expW > 0 ? expW : innerW) &&
          flowOverflowElements.length === 0,
        flowOverflowElements,
        visibleImageCount: imgs.filter((i) => i.visible).length,
        brokenImages,
        clippedControls,
      };
    }, expectedW, expectedH);

    if (!report.overflowOk) {
      throw new Error(
        `[${label}] Horizontal overflow detected: docScrollW=${report.docScrollW}, bodyScrollW=${report.bodyScrollW}, winInnerW=${report.winInnerW}, innerW=${report.innerW}, flowOverflow=${JSON.stringify(report.flowOverflowElements.slice(0, 5))}`
      );
    }
    if (report.brokenImages.length > 0) {
      throw new Error(
        `[${label}] Broken images (${report.brokenImages.length}): ${JSON.stringify(report.brokenImages)}`
      );
    }
    if (report.clippedControls.length > 0) {
      throw new Error(
        `[${label}] Clipped controls (${report.clippedControls.length}): ${JSON.stringify(report.clippedControls.slice(0, 5))}`
      );
    }
    return report;
  }
}

const DEFAULT_CHROME_EXECUTABLE = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const FALLBACK_BROWSER_EXECUTABLES = [
  DEFAULT_CHROME_EXECUTABLE,
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

function resolveBrowserExecutable(chromePath) {
  const isCustomOverride = Boolean(chromePath && chromePath !== DEFAULT_CHROME_EXECUTABLE);
  if (isCustomOverride) {
    if (!fs.existsSync(chromePath)) {
      throw new Error(`Chrome executable not found at ${chromePath}`);
    }
    return chromePath;
  }
  const candidate = chromePath || DEFAULT_CHROME_EXECUTABLE;
  if (fs.existsSync(candidate)) {
    return candidate;
  }
  const fallback = FALLBACK_BROWSER_EXECUTABLES.find((p) => fs.existsSync(p));
  if (fallback) {
    return fallback;
  }
  throw new Error(`Chrome executable not found at ${candidate} (and no Chrome/Edge fallback found)`);
}

export async function launchChromeCdp({
  chromePath = DEFAULT_CHROME_EXECUTABLE,
} = {}) {
  const executablePath = resolveBrowserExecutable(chromePath);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kidovito-cdp-"));
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-port=0",
    `--user-data-dir=${tempDir}`,
    "about:blank",
  ];

  const chromeProc = spawn(executablePath, args, {
    stdio: ["ignore", "ignore", "pipe"],
  });

  let stderrBuf = "";
  let stderrPort = 0;
  chromeProc.stderr?.on("data", (chunk) => {
    const s = chunk.toString("utf8");
    if (stderrBuf.length < 16384) stderrBuf += s;
    const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
    if (m) stderrPort = Number(m[1]);
  });

  let exited = false;
  let exitInfo = null;
  const exitPromise = new Promise((resolve) => {
    chromeProc.once("exit", (code, signal) => {
      exited = true;
      exitInfo = { code, signal };
      resolve(exitInfo);
    });
  });

  let debugPort = 0;
  const activePortFile = path.join(tempDir, "DevToolsActivePort");
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (exited) {
      await rmDirWithRetry(tempDir);
      throw new Error(`Chrome exited prematurely (${JSON.stringify(exitInfo)}): ${stderrBuf}`);
    }
    if (fs.existsSync(activePortFile)) {
      const lines = fs.readFileSync(activePortFile, "utf8").trim().split(/\r?\n/);
      const p = Number(lines[0]);
      if (Number.isInteger(p) && p > 0) {
        debugPort = p;
        break;
      }
    }
    if (stderrPort > 0) {
      debugPort = stderrPort;
      break;
    }
    await sleep(100);
  }

  if (!debugPort) {
    try {
      chromeProc.kill("SIGKILL");
    } catch {
      // ignore
    }
    await rmDirWithRetry(tempDir);
    throw new Error(`Timed out discovering Chrome DevTools port. Stderr: ${stderrBuf}`);
  }

  // Query /json/list and pick type === "page" (Chrome 158 also exposes browser_ui)
  let pageTarget = null;
  const targetDeadline = Date.now() + 10000;
  while (Date.now() < targetDeadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (pageTarget) break;
      }
    } catch {
      // retry
    }
    await sleep(100);
  }

  if (!pageTarget) {
    try {
      chromeProc.kill("SIGKILL");
    } catch {
      // ignore
    }
    await rmDirWithRetry(tempDir);
    throw new Error(`No CDP page target found on port ${debugPort}`);
  }

  const client = new CdpClient(pageTarget.webSocketDebuggerUrl);
  try {
    await client.connect();
  } catch (err) {
    try {
      chromeProc.kill("SIGKILL");
    } catch {
      // ignore
    }
    await rmDirWithRetry(tempDir);
    throw err;
  }

  return {
    client,
    tempDir,
    debugPort,
    chromeProc,
    async close() {
      try {
        if (client.ws && client.ws.readyState === WebSocket.OPEN) {
          await Promise.race([client.send("Browser.close"), sleep(4000)]);
        }
      } catch {
        // fallback below
      }
      const waitRes = await Promise.race([exitPromise, sleep(4000).then(() => null)]);
      if (!exited || waitRes === null) {
        try {
          chromeProc.kill("SIGKILL");
        } catch {
          // ignore
        }
        await Promise.race([exitPromise, sleep(3000)]);
      }
      try {
        if (client.ws && client.ws.readyState !== WebSocket.CLOSED) {
          client.ws.close();
        }
      } catch {
        // ignore
      }
      const removed = await rmDirWithRetry(tempDir);
      return { exited, exitInfo, tempDirRemoved: removed, tempDir };
    },
  };
}

// Pure-Node PNG generator (no external packages) for Sharp /api/images/compress & self-test fixtures
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function createTestPngBuffer(width = 1400, height = 1400) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    const r = (y * 255) / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = (r + (x & 63)) & 255;
      raw[px + 1] = ((x * 255) / Math.max(1, width - 1)) & 255;
      raw[px + 2] = 220;
      raw[px + 3] = 255;
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 1 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export function verifyBaselineHashes(hashesFilePath, repoRoot) {
  if (!fs.existsSync(hashesFilePath)) {
    return { skipped: true, reason: `Hashes file not found: ${hashesFilePath}`, checked: 0, mismatches: [] };
  }
  const raw = fs.readFileSync(hashesFilePath, "utf8").replace(/^\uFEFF/, "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  const mismatches = [];
  for (const line of lines) {
    const match = line.match(/^([a-f0-9]{64})\s{1,2}(.+)$/i);
    if (!match) {
      mismatches.push({ line, reason: "Invalid sha256 line format" });
      continue;
    }
    const expectedHash = match[1].toLowerCase();
    const relPath = match[2].trim();
    const absPath = path.resolve(repoRoot, relPath);
    if (!fs.existsSync(absPath)) {
      mismatches.push({ relPath, reason: "Missing file" });
      continue;
    }
    const actualHash = crypto.createHash("sha256").update(fs.readFileSync(absPath)).digest("hex");
    if (actualHash !== expectedHash) {
      mismatches.push({ relPath, expectedHash, actualHash, reason: "SHA-256 mismatch" });
    }
  }
  return {
    skipped: false,
    checked: lines.length,
    mismatches,
  };
}

export async function runSelfTestCdp({ chromePath, screenshotsDir } = {}) {
  const ownScreenshotsTemp = !screenshotsDir;
  const targetScreenshotsDir =
    screenshotsDir || fs.mkdtempSync(path.join(os.tmpdir(), "kidovito-selftest-shots-"));
  fs.mkdirSync(targetScreenshotsDir, { recursive: true });

  const samplePng = createTestPngBuffer(64, 48);
  const svgIcon =
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60" viewBox="0 0 80 60"><rect width="80" height="60" rx="8" fill="#00AAFF"/><circle cx="22" cy="22" r="8" fill="#04E061"/><circle cx="58" cy="38" r="8" fill="#965EEB"/></svg>';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>KidoVito CDP Self-Test Fixture</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #ffffff; color: #292929; }
    header { padding: 12px 16px; border-bottom: 1px solid #e5e5e5; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
    .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; padding: 16px; }
    @media (max-width: 767px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px; } }
    .card { border: 1px solid #efefef; border-radius: 12px; padding: 10px; background: #f2f1f0; }
    .card img { width: 100%; height: auto; display: block; border-radius: 8px; }
    form { padding: 16px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    input, select, button { padding: 8px 12px; border-radius: 8px; border: 1px solid #cccccc; font-size: 14px; }
    button { background: #00AAFF; color: #fff; border: none; cursor: pointer; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 50; display: none; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.45); padding: 16px; }
    .modal-backdrop.open { display: flex; }
    .modal-panel { width: 100%; max-width: 420px; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 16px; padding: 16px; }
  </style>
</head>
<body>
  <header>
    <strong>KidoVito .ug Self-Test</strong>
    <nav aria-label="Primary">
      <button type="button" id="action-btn">Find</button>
      <button type="button" id="open-dialog-btn">Open Dialog</button>
    </nav>
  </header>
  <main>
    <div class="grid">
      <article class="card">
        <img src="/sample.png" alt="Sample PNG" />
        <p>UGX 65,000</p>
      </article>
      <article class="card">
        <img src="/sample.svg" alt="Sample SVG" />
        <p>UGX 28,000</p>
      </article>
      <article class="card">
        <img src="/sample.png" loading="lazy" alt="Lazy PNG" />
        <p>UGX 75,000</p>
      </article>
      <article class="card">
        <img src="/sample.svg" alt="Sample SVG 2" />
        <p>UGX 42,000</p>
      </article>
    </div>
    <form id="probe-form">
      <input id="name-input" type="text" placeholder="Full Name" value="" />
      <select id="zone-select">
        <option value="zone-kla-central">Kampala Central</option>
        <option value="zone-upcountry">Upcountry Towns</option>
      </select>
      <button type="submit">Submit</button>
    </form>
    <div id="form-status">idle</div>
  </main>
  <div id="dialog-backdrop" class="modal-backdrop">
    <div id="test-dialog" class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="test-dialog-title">
      <h3 id="test-dialog-title" style="margin: 0 0 8px 0;">Avito Dialog Fixture</h3>
      <p style="margin: 0 0 12px 0;">Isolated dialog accessibility and token fixture.</p>
      <button type="button" id="dialog-cta">Confirm</button>
    </div>
  </div>
  <script>
    const statusEl = document.getElementById("form-status");
    const backdropEl = document.getElementById("dialog-backdrop");
    const closeDialog = () => {
      backdropEl.classList.remove("open");
      statusEl.textContent = "dialog:closed";
    };
    document.getElementById("open-dialog-btn").addEventListener("click", () => {
      backdropEl.classList.add("open");
      statusEl.textContent = "dialog:open";
    });
    backdropEl.addEventListener("click", (e) => {
      if (e.target === backdropEl) closeDialog();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && backdropEl.classList.contains("open")) {
        closeDialog();
      }
    });
    document.getElementById("name-input").addEventListener("input", (e) => {
      statusEl.textContent = "input:" + e.target.value;
    });
    document.getElementById("zone-select").addEventListener("change", (e) => {
      statusEl.textContent = "zone:" + e.target.value;
    });
    document.getElementById("action-btn").addEventListener("click", () => {
      statusEl.textContent = "clicked";
    });
  </script>
</body>
</html>`;

  const server = http.createServer((req, res) => {
    if (req.url === "/sample.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(samplePng);
    } else if (req.url === "/sample.svg") {
      res.writeHead(200, { "Content-Type": "image/svg+xml" });
      res.end(svgIcon);
    } else if (req.url === "/missing.png") {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
    } else {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let browser = null;
  let tempDirInfo = null;
  try {
    browser = await launchChromeCdp({ chromePath });
    const { client } = browser;

    // 1. Desktop 1440x900
    await client.setViewport(1440, 900, false);
    await client.navigate(baseUrl);
    const dDims = await client.evalFn(() => ({ w: window.innerWidth, h: window.innerHeight }));
    if (dDims.w !== 1440 || dDims.h !== 900) {
      throw new Error(`Expected 1440x900 viewport, got ${JSON.stringify(dDims)}`);
    }
    const dLayout = await client.checkLayoutAndImages({ label: "self-test-1440", scrollToBottom: true });
    const dShotPath = path.join(targetScreenshotsDir, "selftest-1440.png");
    const dBytes = await client.capturePng(dShotPath);

    // 2. React-style native prototype setter probe + undefined evalFn arg probe
    const undefProbe = await client.evalFn((a, b) => a === undefined && b === "ok", undefined, "ok");
    if (!undefProbe) {
      throw new Error("evalFn undefined arg serialization probe failed");
    }
    await client.evalFn(() => {
      const input = document.getElementById("name-input");
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(input, "Sarah Namukasa");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const inputStatus = await client.evalFn(() => document.getElementById("form-status").textContent);
    if (inputStatus !== "input:Sarah Namukasa") {
      throw new Error(`Controlled input probe failed: ${inputStatus}`);
    }

    // 2b. Isolated [role="dialog"][aria-modal="true"] Escape + CDP clickAt backdrop + Avito token probe
    await client.evalFn(() => document.getElementById("open-dialog-btn").click());
    await client.waitFor(
      () => {
        const d = document.querySelector('[role="dialog"][aria-modal="true"]');
        return Boolean(d && getComputedStyle(d).display !== "none" && d.getClientRects().length > 0);
      },
      { timeoutMs: 3000, description: "self-test dialog open" }
    );
    const dialogStyle = await client.evalFn(() => {
      const backdrop = document.getElementById("dialog-backdrop");
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      const cta = document.getElementById("dialog-cta");
      const bcs = getComputedStyle(backdrop);
      const dcs = getComputedStyle(dialog);
      const ccs = getComputedStyle(cta);
      const titleId = dialog.getAttribute("aria-labelledby");
      const titleText = titleId ? document.getElementById(titleId)?.textContent?.trim() || "" : "";
      const dr = dialog.getBoundingClientRect();
      const br = backdrop.getBoundingClientRect();
      const clickX = Math.round(br.left + Math.max(12, Math.floor((dr.left - br.left) / 2)));
      const clickY = Math.round(br.top + Math.floor(br.height / 2));
      const hit = document.elementFromPoint(clickX, clickY);
      return {
        titleText,
        backdropBg: bcs.backgroundColor,
        backdropFilter: bcs.backdropFilter,
        dialogBg: dcs.backgroundColor,
        dialogBorderColor: dcs.borderTopColor,
        dialogBorderRadius: dcs.borderRadius,
        ctaBg: ccs.backgroundColor,
        clickX,
        clickY,
        hitIsBackdrop: hit === backdrop,
      };
    });
    if (
      !dialogStyle.titleText ||
      dialogStyle.backdropFilter !== "none" ||
      dialogStyle.dialogBg !== "rgb(255, 255, 255)" ||
      dialogStyle.dialogBorderColor !== "rgb(229, 229, 229)" ||
      dialogStyle.dialogBorderRadius !== "16px" ||
      dialogStyle.ctaBg !== "rgb(0, 170, 255)" ||
      !dialogStyle.hitIsBackdrop
    ) {
      throw new Error(`Dialog fixture computed style mismatch: ${JSON.stringify(dialogStyle)}`);
    }
    await client.pressEscape();
    await client.waitFor(
      () => {
        const d = document.querySelector('[role="dialog"][aria-modal="true"]');
        return !d || d.getClientRects().length === 0;
      },
      { timeoutMs: 3000, description: "self-test dialog closed by Escape" }
    );

    await client.evalFn(() => document.getElementById("open-dialog-btn").click());
    await client.waitFor(
      () => {
        const d = document.querySelector('[role="dialog"][aria-modal="true"]');
        return Boolean(d && d.getClientRects().length > 0);
      },
      { timeoutMs: 3000, description: "self-test dialog re-open for backdrop click" }
    );
    await client.clickAt(dialogStyle.clickX, dialogStyle.clickY);
    await client.waitFor(
      () => {
        const d = document.querySelector('[role="dialog"][aria-modal="true"]');
        return !d || d.getClientRects().length === 0;
      },
      { timeoutMs: 3000, description: "self-test dialog closed by CDP clickAt backdrop" }
    );

    // 3. Mobile 375x812
    await client.setViewport(375, 812, true);
    await client.navigate(baseUrl);
    const mDims = await client.evalFn(() => ({ w: window.innerWidth, h: window.innerHeight }));
    if (mDims.w !== 375 || mDims.h !== 812) {
      throw new Error(`Expected 375x812 viewport, got ${JSON.stringify(mDims)}`);
    }
    const mLayout = await client.checkLayoutAndImages({ label: "self-test-375", scrollToBottom: true });
    const mShotPath = path.join(targetScreenshotsDir, "selftest-375.png");
    const mBytes = await client.capturePng(mShotPath);

    const cleanErrors = client.getErrorSummary();
    if (
      cleanErrors.consoleErrors.length ||
      cleanErrors.exceptions.length ||
      cleanErrors.loadingFailed.length ||
      cleanErrors.httpErrors.length
    ) {
      throw new Error(`Unexpected errors during clean fixture check: ${JSON.stringify(cleanErrors)}`);
    }

    // 4. Listener verification probe (console.error, uncaught exception, 404 network)
    await client.evalFn(() => {
      console.error("cdp-self-test-error");
      setTimeout(() => {
        throw new Error("cdp-self-test-exception");
      }, 0);
      fetch("/missing.png").catch(() => {});
    });
    const listenerDeadline = Date.now() + 3000;
    while (Date.now() < listenerDeadline) {
      if (
        client.consoleErrors.length >= 1 &&
        client.exceptions.length >= 1 &&
        client.httpResponses.length >= 1
      ) {
        break;
      }
      await sleep(50);
    }
    const listenerReport = client.getErrorSummary();
    if (
      listenerReport.consoleErrors.length < 1 ||
      listenerReport.exceptions.length < 1 ||
      listenerReport.httpErrors.length < 1
    ) {
      throw new Error(`CDP event listeners failed to capture probes: ${JSON.stringify(listenerReport)}`);
    }
    client.resetErrorLogs();

    tempDirInfo = await browser.close();
    browser = null;

    if (!tempDirInfo.tempDirRemoved || fs.existsSync(tempDirInfo.tempDir)) {
      throw new Error(`Chrome tempDir was not cleanly deleted: ${tempDirInfo.tempDir}`);
    }

    return {
      ok: true,
      desktop: { dims: dDims, visibleImages: dLayout.visibleImageCount, pngBytes: dBytes },
      mobile: { dims: mDims, visibleImages: mLayout.visibleImageCount, pngBytes: mBytes },
      dialogVerified: {
        escapeDismissed: true,
        backdropClickDismissed: true,
        dialogBg: dialogStyle.dialogBg,
        dialogBorderColor: dialogStyle.dialogBorderColor,
        dialogBorderRadius: dialogStyle.dialogBorderRadius,
        backdropFilter: dialogStyle.backdropFilter,
        ctaBg: dialogStyle.ctaBg,
      },
      listenersVerified: {
        consoleErrors: listenerReport.consoleErrors.length,
        exceptions: listenerReport.exceptions.length,
        http404: listenerReport.httpErrors.length,
      },
      chromeTeardown: tempDirInfo,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server.close();
    if (ownScreenshotsTemp) {
      await rmDirWithRetry(targetScreenshotsDir);
    }
  }
}
