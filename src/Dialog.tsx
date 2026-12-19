import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';

type DialogProps = {
  title: string;
  children: ReactNode;
  close: () => void;
};

export function Dialog({ title, children, close }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const present = useIsPresent();
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <motion.dialog
      ref={ref}
      aria-labelledby={titleId}
      data-closing={!present}
      inert={!present}
      initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.2, 0.7, 0.3, 1] }}
      exit={reduceMotion ? { opacity: 0 } : {
        opacity: 0, y: 7, scale: 0.985, transition: { duration: 0.17, ease: 'easeIn' },
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (present) close();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </motion.dialog>
  );
}

export type Confirmation = {
  title: string;
  detail: string;
  label: string;
  action: () => void;
};

export function ConfirmationDialog({ confirmation, close }: {
  confirmation?: Confirmation;
  close: () => void;
}) {
  return (
    <AnimatePresence>
      {confirmation && (
        <Dialog title={confirmation.title} close={close}>
          <p>{confirmation.detail}</p>
          <div className="dialog-actions">
            <button type="button" className="secondary-button" onClick={close} autoFocus>
              Cancelar
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                close();
                confirmation.action();
              }}
            >
              {confirmation.label}
            </button>
          </div>
        </Dialog>
      )}
    </AnimatePresence>
  );
}
