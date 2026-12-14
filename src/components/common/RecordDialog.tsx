import { useEffect, useRef, type ReactNode } from 'react';

interface RecordDialogProps {
  titleId: string;
  onDismiss: () => void;
  children: ReactNode;
}

export function RecordDialog({ titleId, onDismiss, children }: RecordDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="record-dialog"
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        onDismiss();
      }}
    >
      {children}
    </dialog>
  );
}
