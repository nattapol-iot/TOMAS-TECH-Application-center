"use client";
/*
 * Dialogs that stay on the part of the page a phone shows (Senior Dev mobile acceptance 2026-11-27).
 *
 * At 390 px the app's top bar is wider than the phone (shell, pre-existing), so the browser widens the layout viewport
 * (742 px at 390 px) and every fixed, centred dialog is sized and centred on that wider box: half of it, Save included,
 * lies off the screen. Below 640 px (the kit's sm) a dialog is laid out inside a frame placed exactly on the visual
 * viewport instead; the frame's transform makes it the containing block of the dialog's fixed layers (overlay, content,
 * the unsaved-changes question, pickers), so they centre on what the phone shows. From 640 px up nothing is wrapped: the
 * page and its dialogs are as before.
 */
import { PortalContainerProvider } from "@tomas-tc/ui";
import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The kit's sm breakpoint: from here up a dialog keeps the kit's own size and place. */
const PHONE_WIDTH = 640;
type Frame = { left: number; top: number; width: number; height: number };

function subscribe(change: () => void) {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", change);
  viewport?.addEventListener("scroll", change);
  window.addEventListener("resize", change);
  return () => {
    viewport?.removeEventListener("resize", change);
    viewport?.removeEventListener("scroll", change);
    window.removeEventListener("resize", change);
  };
}
/* A string, so an unchanged viewport is the same snapshot and React does not render again. */
function snapshot(): string {
  const viewport = window.visualViewport;
  if (!viewport || viewport.width >= PHONE_WIDTH) return "";
  return [viewport.offsetLeft, viewport.offsetTop, viewport.width, viewport.height].map((value) => Math.round(value)).join(",");
}
const noFrame = () => "";

/** Where the phone's screen is on the page (layout-viewport coordinates); null from 640 px up. */
export function useVisibleFrame(): Frame | null {
  const key = useSyncExternalStore(subscribe, snapshot, noFrame);
  if (!key) return null;
  const [left = 0, top = 0, width = 0, height = 0] = key.split(",").map(Number);
  return { left, top, width, height };
}

const frameStyle = (frame: Frame, zIndex: number): CSSProperties => ({
  position: "fixed",
  left: frame.left,
  top: frame.top,
  width: frame.width,
  height: frame.height,
  transform: "translateZ(0)",
  zIndex,
});

/** A dialog built on @tomas-tc/ui: on a phone its portal goes into a .tui frame on the screen. */
export function KitDialogFrame({ children }: { children: ReactNode }) {
  const frame = useVisibleFrame(),
    [root, setRoot] = useState<HTMLDivElement | null>(null);
  if (!frame) return <>{children}</>;
  return (
    <>
      {createPortal(
        <div className="tui" data-visible-frame="" style={frameStyle(frame, 50)}>
          <div data-platform="pegasus" ref={setRoot} style={{ display: "contents" }} />
        </div>,
        document.body,
      )}
      {root ? <PortalContainerProvider container={root}>{children}</PortalContainerProvider> : null}
    </>
  );
}

/**
 * An old app dialog (Modal: a fixed .overlay over the page): on a phone it is laid out inside a frame on the screen. The
 * Modal's own max-height is 100vh - 48px, which the widened page makes far taller than the phone; crm.css holds it to
 * --frame-height instead, so its body scrolls inside the screen.
 */
export function AppDialogFrame({ children }: { children: ReactNode }) {
  const frame = useVisibleFrame();
  return frame ? (
    <div data-visible-frame="" style={{ ...frameStyle(frame, 100), ["--frame-height" as string]: `${frame.height}px` }}>
      {children}
    </div>
  ) : (
    <>{children}</>
  );
}
