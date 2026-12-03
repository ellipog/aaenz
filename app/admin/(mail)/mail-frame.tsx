"use client";

import { useEffect, useRef } from "react";

/*
 * Mail HTML renders as its own document in a sandboxed frame: no scripts (the sandbox has no
 * allow-scripts and the CSP allows none), no forms, links open in a new tab. allow-same-origin is
 * only there so this page can reach into the frame: it hides the system cursor inside, passes pointer
 * moves up to the site's drawn cursor (components/cursor.tsx listens on the window), and grows the
 * frame to the mail's height.
 *
 * A mail that sets no background of its own (most personal mail and replies) is drawn on the page's
 * void instead of a white sheet: dark text turns light, and dark marks on transparent images invert.
 * A mail with its own backgrounds is designed for white and keeps it.
 */

const HEAD =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: cid:; style-src 'unsafe-inline'; font-src https: data:">` +
  `<base target="_blank"><style>body{margin:16px;font-family:system-ui,sans-serif;color:#111}</style>`;

const NO_CURSOR = `html.cursor, html.cursor * { cursor: none !important; }`;

const DARK_LOGO = /^https:\/\/aaen\.studio\/assets\/logo-mark\.png$/;
const LIGHT_LOGO = "https://aaen.studio/assets/logo-mark-light.png";

type RGB = [number, number, number];

function parseRgb(s: string): { rgb: RGB; a: number } | null {
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { rgb: [p[0], p[1], p[2]], a: p.length > 3 ? p[3] : 1 };
}

function luma([r, g, b]: RGB): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Does the mail paint any background of its own?
function hasOwnBackground(doc: Document): boolean {
  const win = doc.defaultView;
  if (!win) return true;
  for (const el of [doc.documentElement, ...Array.from(doc.querySelectorAll("*"))]) {
    if (el.hasAttribute("bgcolor") || el.hasAttribute("background")) return true;
    const cs = win.getComputedStyle(el);
    if (cs.backgroundImage !== "none") return true;
    const bg = parseRgb(cs.backgroundColor);
    if (bg && bg.a > 0) return true;
  }
  return false;
}

// Greys go to the site's bone (dark) .. dim (mid); colours keep their hue with the lightness flipped.
function lighten([r, g, b]: RGB): string {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.08) {
    const t = Math.min(l / 0.5, 1);
    const mix = (a: number, z: number) => Math.round(a + (z - a) * t);
    return `rgb(${mix(236, 163)}, ${mix(231, 157)}, ${mix(219, 144)})`;
  }
  const s = d / (1 - Math.abs(2 * l - 1));
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  let h = rr === max ? (gg - bb) / d : gg === max ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  h = ((h * 60) + 360) % 360;
  const nl = Math.min(Math.max(1 - l, 0.62), 0.9);
  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(nl * 100)}%)`;
}

// A dark mark on a transparent ground (a logo drawn in black) reads as nothing on the void: invert it.
function invertIfDarkMark(img: HTMLImageElement) {
  if (DARK_LOGO.test(img.src)) {
    img.src = LIGHT_LOGO;
    return;
  }
  try {
    const c = img.ownerDocument.createElement("canvas");
    c.width = c.height = 48;
    const g = c.getContext("2d");
    if (!g || !img.naturalWidth) return;
    g.drawImage(img, 0, 0, 48, 48);
    const px = g.getImageData(0, 0, 48, 48).data; // throws for a cross-origin image: left as it is
    let clear = 0;
    let solid = 0;
    let dark = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 32) clear++;
      else if (px[i + 3] > 160) {
        solid++;
        if (luma([px[i], px[i + 1], px[i + 2]]) < 0.3) dark++;
      }
    }
    const total = px.length / 4;
    if (clear / total > 0.2 && solid > 0 && dark / solid > 0.8) img.style.filter = "invert(1)";
  } catch {
    // tainted canvas
  }
}

// The earlier mail a reply quotes (Gmail, Apple Mail, Outlook, Yahoo, and our own sends) folds under ···.
const QUOTES = `.gmail_quote, blockquote[type="cite"], .yahoo_quoted, #divRplyFwdMsg, #appendonsend ~ *, div[id^="mail-editor-reference-message"]`;

function foldQuotes(doc: Document) {
  const found = Array.from(doc.body.querySelectorAll<HTMLElement>(QUOTES));
  const outer = found.filter((el) => !found.some((o) => o !== el && o.contains(el)));
  if (outer.length === 0) return;
  const details = doc.createElement("details");
  const summary = doc.createElement("summary");
  summary.textContent = "···";
  summary.style.cssText = "list-style:none;cursor:pointer;display:inline-block;padding:0 8px;margin:12px 0 4px;border:1px solid #8884;letter-spacing:2px;font-size:12px;opacity:.75";
  details.appendChild(summary);
  outer[0].before(details);
  for (const el of outer) details.appendChild(el);
}

function darken(doc: Document) {
  const win = doc.defaultView;
  if (!win) return;
  for (const el of [doc.body, ...Array.from(doc.body.querySelectorAll<HTMLElement>("*"))]) {
    const c = parseRgb(win.getComputedStyle(el).color);
    if (c && luma(c.rgb) < 0.5) el.style.setProperty("color", lighten(c.rgb), "important");
  }
  for (const img of Array.from(doc.images)) {
    if (img.complete) invertIfDarkMark(img);
    else img.addEventListener("load", () => invertIfDarkMark(img), { once: true });
  }
}

export default function MailFrame({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let done: Document | null = null;
    let observer: ResizeObserver | null = null;

    const setup = () => {
      const doc = frame.contentDocument;
      if (!doc || doc === done || doc.URL !== "about:srcdoc" || !doc.body) return;
      done = doc;

      foldQuotes(doc);
      if (hasOwnBackground(doc)) {
        doc.documentElement.style.background = "#fff";
        frame.style.background = "#fff";
      } else {
        darken(doc);
      }
      frame.style.opacity = "1";

      // the html element's own box, not scrollHeight: scrollHeight never drops below the frame's height
      const fit = () => {
        const h = Math.ceil(doc.documentElement.getBoundingClientRect().height);
        frame.style.height = `${Math.max(h, 80)}px`;
      };
      fit();
      observer?.disconnect();
      observer = new ResizeObserver(fit);
      observer.observe(doc.documentElement);

      if (document.documentElement.classList.contains("cursor")) {
        doc.documentElement.classList.add("cursor");
        const style = doc.createElement("style");
        style.textContent = NO_CURSOR;
        doc.head.appendChild(style);
      }

      doc.addEventListener(
        "pointermove",
        (e) => {
          const r = frame.getBoundingClientRect();
          const init: PointerEventInit = {
            bubbles: true,
            clientX: e.clientX + r.left,
            clientY: e.clientY + r.top,
            pointerType: e.pointerType,
            pointerId: e.pointerId,
          };
          frame.dispatchEvent(new PointerEvent("pointerrawupdate", init));
          frame.dispatchEvent(new PointerEvent("pointermove", init));
        },
        { passive: true },
      );
    };

    // the frame may have loaded before this ran, or may load after
    if (frame.contentDocument?.readyState === "complete") setup();
    frame.addEventListener("load", setup);
    return () => {
      frame.removeEventListener("load", setup);
      observer?.disconnect();
    };
  }, [html]);

  return (
    <iframe
      className="block w-full border-0 opacity-0 transition-opacity duration-150"
      ref={ref}
      referrerPolicy="no-referrer"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={HEAD + html}
      style={{ height: 160 }}
      title="message"
    />
  );
}
