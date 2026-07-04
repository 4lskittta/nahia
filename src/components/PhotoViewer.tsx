"use client";

import { useState } from "react";

export type PhotoUrls = { thumb: string; full: string };

/**
 * Shows the tiny thumbnail in the feed; tapping opens the full-resolution
 * image in a fullscreen overlay (only then does the big file download).
 */
export function PhotoViewer({
  photo,
  className = "",
}: {
  photo: PhotoUrls;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.thumb}
        alt=""
        loading="lazy"
        onClick={() => setOpen(true)}
        className={`cursor-zoom-in ${className}`}
      />
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95"
          onClick={() => setOpen(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.full}
            alt=""
            className="max-h-full max-w-full object-contain"
          />
          <button
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-2xl text-white"
            aria-label="close"
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
