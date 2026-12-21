"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";

type Props = {
  imageUrl: string;
  alt: string;
  className: string;
  children: ReactNode;
};

export default function ProductImagePreview({ imageUrl, alt, className, children }: Props) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <button
        className={`${className} product-image-preview-trigger`}
        type="button"
        aria-label={`View image: ${alt}`}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      <dialog
        ref={dialogRef}
        className="app-dialog product-image-dialog"
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
      >
        <button
          className="product-image-dialog-close"
          type="button"
          autoFocus
          aria-label="Close image preview"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
        <img src={imageUrl} alt={alt} />
        <p id={titleId}>{alt}</p>
      </dialog>
    </>
  );
}
