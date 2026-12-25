import type { ReactNode } from "react";
import { Container } from "./ui";

/** The full technical explanation, kept on the page but closed, so it never gets in a reader's way. */
export function Technical({ id, hint, children }: { id?: string; hint: string; children: ReactNode }) {
  return (
    <Container className="mt-24">
      <details id={id} className="group scroll-mt-24 rounded-3xl border border-line bg-mist/50">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-6 p-6 sm:p-8 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-[19px] font-semibold tracking-tight text-ink">The technical version</span>
            <span className="mt-1 block text-[14.5px] leading-relaxed text-slate">{hint}</span>
          </span>
          <span
            aria-hidden
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-white text-[18px] text-slate transition-transform duration-300 group-open:rotate-45"
          >
            +
          </span>
        </summary>
        <div className="border-t border-line bg-white p-5 sm:p-8 rounded-b-3xl">{children}</div>
      </details>
    </Container>
  );
}
