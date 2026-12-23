import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function CopyLinkManualDialog({ url = '', label = 'Affiliate link', onClose }) {
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (url && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (!url && dialog.open) {
      dialog.close();
    }
  }, [url]);

  return (
    <dialog
      ref={dialogRef}
      className="zp-copy-manual-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={onClose}
    >
      <header className="zp-copy-manual-dialog-header">
        <h2 id={titleId}>Copy link manually</h2>
        <button type="button" aria-label="Close dialog" onClick={() => dialogRef.current?.close()}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <p id={descriptionId}>Automatic copying was blocked. The link is selected below; copy it using your device’s copy command.</p>
      <label className="zp-copy-manual-dialog-field">
        <span>{label}</span>
        <input
          ref={inputRef}
          type="text"
          readOnly
          value={url}
          onFocus={event => event.target.select()}
          onClick={event => event.target.select()}
        />
      </label>
      <button type="button" className="zp-copy-manual-dialog-done" onClick={() => dialogRef.current?.close()}>
        Done
      </button>
    </dialog>
  );
}
