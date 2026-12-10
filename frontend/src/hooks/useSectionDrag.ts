import { type PointerEvent, useEffect, useRef, useState } from "react";

export const SECTION_ATTRIBUTE = "data-drop-section";

export type DragState = {
  id: number;
  label: string;
  from: string;
  x: number;
  y: number;
  over: string | null;
};

const EDGE = 80;
const SCROLL_STEP = 12;

/**
 * Pointer-event based drag and drop, so it works with touch (iOS Safari) as
 * well as a mouse. The drag is started from a handle that sets
 * `touch-action: none`; pointer capture keeps the move/up events flowing to
 * that handle, and drop targets are found with `elementFromPoint` by looking
 * for the closest ancestor carrying `SECTION_ATTRIBUTE`.
 */
export function useSectionDrag(onDrop: (id: number, section: string) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const lastY = useRef(0);
  const active = useRef(false);

  // Page can't scroll under a captured touch pointer, so do it ourselves when
  // the finger is near the top or bottom edge.
  useEffect(() => {
    if (!drag) return;
    const timer = setInterval(() => {
      if (lastY.current < EDGE) window.scrollBy(0, -SCROLL_STEP);
      else if (lastY.current > window.innerHeight - EDGE)
        window.scrollBy(0, SCROLL_STEP);
    }, 16);
    return () => clearInterval(timer);
  }, [drag === null]);

  function sectionAt(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y);
    return (
      el?.closest(`[${SECTION_ATTRIBUTE}]`)?.getAttribute(SECTION_ATTRIBUTE) ??
      null
    );
  }

  function handleProps(item: { id: number; label: string; from: string }) {
    return {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        active.current = true;
        lastY.current = e.clientY;
        setDrag({
          ...item,
          x: e.clientX,
          y: e.clientY,
          over: sectionAt(e.clientX, e.clientY),
        });
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (!active.current) return;
        lastY.current = e.clientY;
        const over = sectionAt(e.clientX, e.clientY);
        setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, over });
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (!active.current) return;
        active.current = false;
        const over = sectionAt(e.clientX, e.clientY);
        setDrag(null);
        if (over && over !== item.from) onDrop(item.id, over);
      },
      onPointerCancel: () => {
        active.current = false;
        setDrag(null);
      },
      onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    };
  }

  return { drag, handleProps };
}
