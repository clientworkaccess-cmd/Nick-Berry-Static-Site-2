"use client";

import { useEffect, useRef } from "react";

interface Props {
  html: string;
  wfPage: string;
  wfSite: string;
  wfDomain: string;
}

/**
 * Renders the original Webflow page body and makes its inline/external scripts
 * actually run. React's dangerouslySetInnerHTML parses <script> tags but never
 * executes them, so we recreate each <script> as a fresh DOM node (which the
 * browser then executes) — preserving document order so jQuery loads before
 * webflow.js, while leaving Kit's async embed script async.
 *
 * The wrapper uses `display: contents` so it generates no box and the Webflow
 * markup behaves as if it were a direct child of <body>.
 */
export default function PageBody({ html, wfPage, wfSite, wfDomain }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return; // guard against React strict-mode double-invoke
    ran.current = true;

    // Webflow IX2 scopes some interactions by these attributes on <html>.
    const de = document.documentElement;
    if (wfPage) de.setAttribute("data-wf-page", wfPage);
    if (wfSite) de.setAttribute("data-wf-site", wfSite);
    if (wfDomain) de.setAttribute("data-wf-domain", wfDomain);

    const root = ref.current;
    if (!root) return;

    const scripts = Array.from(root.querySelectorAll("script"));
    for (const old of scripts) {
      const s = document.createElement("script");
      for (const attr of Array.from(old.attributes)) {
        s.setAttribute(attr.name, attr.value);
      }
      if (!old.src) s.textContent = old.textContent;
      // Force ordered execution for scripts that weren't explicitly async/defer
      // (jQuery must finish before webflow.js runs). Kit keeps its async attr.
      if (!old.hasAttribute("async") && !old.hasAttribute("defer")) {
        s.async = false;
      }
      old.parentNode?.replaceChild(s, old);
    }
  }, [wfPage, wfSite, wfDomain]);

  return (
    <div
      ref={ref}
      style={{ display: "contents" }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
