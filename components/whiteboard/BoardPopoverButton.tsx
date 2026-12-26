import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { type ComponentProps, type MouseEvent, type ReactNode, type RefObject, useRef, useState } from "react";
import type { Alignment } from "@/lib/inputs/dom/popoverPlacement";
import { DUR } from "@/lib/motion";
import { BoardButton } from "./BoardButton";
import { focusCanvas } from "./focusCanvas";
import { usePopover } from "./usePopover";

type PanelProps = {
  label: string;
  anchorRef: RefObject<HTMLElement | null>;
  align: Alignment;
  onClose: () => void;
  children: ReactNode;
};

function Panel({ label, anchorRef, align, onClose, children }: PanelProps) {
  const isPresent = useIsPresent();
  const ref = usePopover(isPresent, anchorRef, align, onClose);
  return (
    <motion.div
      ref={ref}
      popover="manual"
      role="group"
      aria-label={label}
      inert={!isPresent}
      className="popover board-popover"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: DUR.swap }}
    >
      {children}
    </motion.div>
  );
}

type BoardPopoverButtonProps = Omit<ComponentProps<typeof BoardButton>, "ref" | "onClick" | "aria-expanded"> & {
  align?: Alignment;
  panel: (close: () => void) => ReactNode;
  /** Called instead of opening the panel. */
  onPress?: () => void;
};

export function BoardPopoverButton({ align = "center", panel, onPress, ...button }: BoardPopoverButtonProps) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const isByPointer = useRef(false);
  const [open, setOpen] = useState(false);

  const notePointer = ({ detail }: MouseEvent) => {
    isByPointer.current = detail > 0;
  };
  const close = () => {
    setOpen(false);
    if (isByPointer.current) focusCanvas(anchorRef.current)?.toggleAttribute("data-ringless", true);
  };
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    notePointer(event);
    if (open) return close();
    event.currentTarget.focus({ preventScroll: true });
    setOpen(true);
  };
  return (
    <>
      <BoardButton {...button} ref={anchorRef} aria-expanded={open} onClick={onPress ?? toggle} />
      <AnimatePresence>
        {open && (
          <Panel label={button.label} anchorRef={anchorRef} align={align} onClose={close}>
            <div
              onFocus={() => { isByPointer.current = false; }}
              onClickCapture={notePointer}
              onClick={(event) => event.stopPropagation()}
            >
              {panel(close)}
            </div>
          </Panel>
        )}
      </AnimatePresence>
    </>
  );
}
