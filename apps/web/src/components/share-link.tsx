"use client";

import { useState } from "react";

/** Send a link the way people already talk to each other. */
export function ShareLink({ link, subject, message }: { link: string; subject: string; message: string }) {
  const [copied, setCopied] = useState(false);
  const pill = "inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13.5px] font-medium text-ink hover:bg-mist";
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() =>
          navigator.clipboard?.writeText(link).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
        }
        className="h-10 rounded-full bg-ink px-4 text-[13.5px] font-medium text-white"
      >
        {copied ? "Copied" : "Copy link"}
      </button>
      <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={pill}>
        WhatsApp
      </a>
      <a href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`} className={pill}>
        Email
      </a>
    </div>
  );
}

export function ShareInvoice({ link, from, what }: { link: string; from: string; what: string }) {
  return <ShareLink link={link} subject={`Invoice from ${from}`} message={`Hi, here is the invoice from ${from} for ${what}. You can pay it here: ${link}`} />;
}
