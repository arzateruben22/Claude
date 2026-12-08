"use client";
// A thumbnail or cover that downloads. On a computer the link downloads the file as before. On a phone (and in the
// home-screen app, where opening a file leaves the app with no way back) it opens a full-screen viewer inside Prism
// instead (a modal <dialog>, drawn above the page, not inside the card's glass): Back closes it (as does the phone's back gesture), Save shares the image to the phone's sheet (Save Image),
// and Download file is still there. Saving or downloading never marks anything as posted.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

function inApp(): boolean {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return standalone || !!window.matchMedia?.("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
}

export function ImageDownload({ href, src, fileName, className, label, alt, children }: {
  href: string; src: string; fileName: string; className: string; label?: string; alt: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [msg, setMsg] = useState("");
  const dlg = useRef<HTMLDialogElement>(null);

  const close = useCallback(() => { setOpen(false); setMsg(""); }, []);
  // The phone's back gesture closes the viewer instead of leaving the page.
  useEffect(() => {
    if (!open) return;
    history.pushState({ prismViewer: true }, "");
    const onPop = () => close();
    window.addEventListener("popstate", onPop);
    if (dlg.current && !dlg.current.open) dlg.current.showModal();
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("popstate", onPop); document.body.style.overflow = ""; };
  }, [open, close]);
  useEffect(() => {
    try { setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "x.jpg", { type: "image/jpeg" })] })); } catch { setCanShare(false); }
  }, []);

  const back = () => { if (history.state?.prismViewer) history.back(); else close(); };
  const save = async () => {
    setMsg("Preparing the image…");
    try {
      const blob = await (await fetch(href)).blob();
      await navigator.share({ files: [new File([blob], fileName, { type: blob.type || "image/jpeg" })] });
      setMsg("");
    } catch (e) {
      setMsg((e as Error).name === "AbortError" ? "" : "Saving didn't work here. Press and hold the image, or use Download file.");
    }
  };

  return (
    <>
      <a className={className} href={href} download={fileName} aria-label={label}
        onClick={(e) => { if (inApp()) { e.preventDefault(); setOpen(true); } }}>
        {children}
      </a>
      {open ? (
        <dialog ref={dlg} className="img-viewer" aria-label={alt || fileName} onCancel={(e) => { e.preventDefault(); back(); }}>
          <div className="img-viewer-bar">
            <button type="button" className="btn ghost small" onClick={back} autoFocus><Icon name="back" size={18} /> Back</button>
            <span className="faint img-viewer-name">{fileName}</span>
          </div>
          <div className="img-viewer-body" onClick={back}>
            <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
          </div>
          <div className="img-viewer-actions">
            {canShare ? <button type="button" className="btn" onClick={save}><Icon name="share" size={18} /> Save image</button> : null}
            <a className={`btn${canShare ? " ghost" : ""}`} href={href} download={fileName}><Icon name="download" size={18} /> Download file</a>
          </div>
          <p className="status-line faint img-viewer-msg" role="status" aria-live="polite">{msg || (canShare ? "" : "Press and hold the image to save it.")}</p>
        </dialog>
      ) : null}
    </>
  );
}
