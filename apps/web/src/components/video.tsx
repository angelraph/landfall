"use client";

import { useState } from "react";
import { VIDEO_ID } from "@/lib/config";
import { LogoMark } from "./logo";

/** The demo video. YouTube is only contacted once the visitor presses play. */
export function Video() {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative aspect-video overflow-hidden rounded-3xl bg-navy-950 shadow-[0_40px_100px_-40px_rgba(10,31,68,0.6)]">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0`}
          title="Landfall in two and a half minutes"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 grid h-full w-full place-items-center text-white">
          <span className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_at_center,#000_10%,transparent_70%)]" />
          <span className="pointer-events-none absolute left-1/2 top-1/2 h-2/3 w-2/3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal/15 blur-[90px]" />
          <span className="relative flex flex-col items-center gap-4 px-6 text-center sm:gap-6">
            <LogoMark className="h-8 w-8 sm:h-12 sm:w-12" />
            <span className="headline text-[20px] sm:text-[36px]">You got paid. But who sent it?</span>
            <span className="inline-flex h-12 items-center gap-3 rounded-full bg-teal px-6 text-[15px] font-semibold text-navy-900 transition-transform group-hover:-translate-y-px">
              <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden>
                <path d="M4 2.5v11l9-5.5z" />
              </svg>
              Watch the video
            </span>
            <span className="text-[13px] text-white/55">Two and a half minutes, with captions</span>
          </span>
        </button>
      )}
    </div>
  );
}
