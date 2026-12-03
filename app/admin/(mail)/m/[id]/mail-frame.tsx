"use client";

import { useEffect, useRef } from "react";

/*
 * Mail HTML renders as its own document in a sandboxed frame: no scripts (the sandbox has no
 * allow-scripts and the CSP allows none), no forms, links open in a new tab. allow-same-origin is
 * only there so this page can reach into the frame: it hides the system cursor inside, passes pointer
 * moves up to the site's drawn cursor (components/cursor.tsx listens on the window), and grows the
 * frame to the mail's height.
 */

const HEAD =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: cid:; style-src 'unsafe-inline'; font-src https: data:">` +
  `<base target="_blank"><style>html{background:#fff}body{margin:16px;font-family:system-ui,sans-serif;color:#111}</style>`;

const NO_CURSOR = `html.cursor, html.cursor * { cursor: none !important; }`;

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
      className="block w-full border-0 bg-white"
      ref={ref}
      referrerPolicy="no-referrer"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={HEAD + html}
      style={{ height: 160 }}
      title="message"
    />
  );
}
