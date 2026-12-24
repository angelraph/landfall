"use client";

import { useState } from "react";

/** A titled code sample with a copy button. */
export function CodeBlock({ title, children }: { title: string; children: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="overflow-hidden rounded-2xl bg-navy-950">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 py-2 pl-5 pr-2">
        <span className="font-mono text-[12px] text-white/60">{title}</span>
        <button
          type="button"
          aria-label={`Copy ${title}`}
          onClick={() => {
            navigator.clipboard?.writeText(children).then(() => {
              setOk(true);
              setTimeout(() => setOk(false), 1400);
            });
          }}
          className="h-9 rounded-full px-3.5 text-[12.5px] font-medium text-white/75 hover:bg-white/10 hover:text-white"
        >
          {ok ? "Copied" : "Copy"}
        </button>
      </div>
      <pre tabIndex={0} className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-white/85">
        {children}
      </pre>
    </div>
  );
}
