import Link from "next/link";
import { HeroOrbit } from "@/components/hero-orbit";
import { LiveStrip } from "@/components/live";
import { InvoiceTable } from "@/components/invoice-table";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Check, Container, Eyebrow, TwoTone } from "@/components/ui";
import { Video } from "@/components/video";

export default function Home() {
  return (
    <>
      {/* HERO: Linear-style inset dark panel, Stripe-style live data, Mercury-style calm CTA */}
      <section className="px-2 pt-1 sm:px-4">
        <div className="relative overflow-hidden rounded-[28px] bg-navy-950 text-white sm:rounded-[36px]">
          <div className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_at_60%_40%,#000_30%,transparent_75%)]" />
          <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-navy-700/40 blur-[120px]" />
          <div className="pointer-events-none absolute -bottom-48 right-0 h-[480px] w-[620px] rounded-full bg-teal/15 blur-[140px]" />

          <Container className="relative grid items-center gap-10 pb-12 pt-12 sm:pt-16 lg:grid-cols-[1.02fr_1fr] lg:gap-6 lg:pb-16 lg:pt-20">
            <div>
              <Link
                href="/verify"
                className="group inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] py-1 pl-1 pr-3 text-[12.5px] text-white/75 transition-colors hover:border-white/25"
              >
                <span className="rounded-full bg-teal px-2 py-0.5 text-[11px] font-semibold text-navy-900">Live</span>
                Real dollars have already been paid and sent back. See the proof
                <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>

              <h1 className="display mt-7 text-balance text-[42px] sm:text-[60px] lg:text-[70px]">
                Get paid in dollars <span className="text-arrival">from anywhere.</span>
              </h1>
              <p className="mt-5 text-balance text-[21px] font-medium tracking-tight text-white/60 sm:text-[25px]">
                Know who paid. Send back what&apos;s extra.
              </p>
              <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-white/70 sm:text-[17px]">
                Send your customer a link. They pay in digital dollars from the app they already use, and the right invoice marks itself
                paid. No reference numbers to chase, and no spreadsheet to fix on Friday.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/try" variant="teal" className="h-12 px-6 text-[15.5px]">
                  Try it now <ArrowRight />
                </ButtonLink>
                <ButtonLink href="/how-it-works" variant="ghost-dark" className="h-12 px-6 text-[15.5px]">
                  See how it works
                </ButtonLink>
              </div>
              <p className="mt-3 text-[13px] text-white/45">About a minute. No wallet, no sign-up, test money.</p>
              <div className="mt-10 border-t border-white/10 pt-5">
                <LiveStrip />
              </div>
            </div>

            <div className="relative -mx-2 sm:mx-0">
              <HeroOrbit />
              <p className="mt-2 text-center font-mono text-[10.5px] text-white/35">
                An example invoice. The numbers next to it are live.
              </p>
            </div>
          </Container>
        </div>
      </section>

      <Container className="mt-4">
        <div className="flex flex-col items-start gap-2 rounded-2xl bg-mist px-4 py-3 text-[13px] leading-relaxed text-slate sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <span>
            <strong className="font-medium text-ink">Free to try with test money.</strong> Ready for real money? Open an account with your Stellar
            wallet, with invoices up to $100 for now.
          </span>
          <Link href="/security" className="shrink-0 font-medium text-navy-700 hover:underline">
            How your money is kept safe →
          </Link>
        </div>
      </Container>

      {/* Three steps */}
      <section className="mt-24 sm:mt-28">
        <Container>
          <Reveal>
            <Eyebrow>How it works</Eyebrow>
            <TwoTone className="mt-5 max-w-4xl text-[32px] sm:text-[44px]" strong="Three steps." muted="You do the first one." />
          </Reveal>
          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              ["You send a link", "Type what the work was and the price. You get a payment link to share by email or chat, like any other link."],
              ["Your customer pays", "They choose where their money is and send it. They don't need an account with us, and there is no reference number to type."],
              ["The invoice marks itself paid", "You see who paid and for what, usually within a minute. If they sent too much, you can return the extra with one click."],
            ].map(([t, d], i) => (
              <Reveal as="li" key={t} delay={i * 90}>
                <div className="h-full rounded-3xl border border-line bg-white p-6 sm:p-8">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[14px] font-medium text-white">{i + 1}</span>
                  <h3 className="mt-6 text-[21px] font-semibold tracking-tight text-ink">{t}</h3>
                  <p className="mt-2.5 text-[15.5px] leading-relaxed text-slate">{d}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </Container>
      </section>

      {/* Video */}
      <section id="video" className="mt-16 scroll-mt-24">
        <Container>
          <Reveal>
            <Video />
          </Reveal>
        </Container>
      </section>

      {/* Problem */}
      <section className="mt-28">
        <Container>
          <Reveal>
            <Eyebrow>Why it exists</Eyebrow>
            <TwoTone
              className="mt-5 max-w-4xl text-[32px] sm:text-[44px]"
              strong="$50 just arrived. Who sent it?"
              muted="Digital dollars are quick to send, but they turn up without a name on them."
            />
          </Reveal>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {[
              ["The reference goes missing", "You ask the customer to add a number to the payment. They forget, or their app leaves it out. Now you're guessing."],
              ["You're on different networks", "Digital dollars live on several networks, a bit like money at different banks. Your customer's may not be on yours."],
              ["Someone pays too much", "You want to return the extra, but you don't know where it came from. So you ask, wait, and hope the address is right."],
            ].map(([t, d], i) => (
              <Reveal key={t} delay={i * 90}>
                <div className="h-full border-t-2 border-ink pt-6">
                  <h3 className="text-[19px] font-semibold tracking-tight text-ink">{t}</h3>
                  <p className="mt-2.5 text-[15.5px] leading-relaxed text-slate">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* What Landfall does about it */}
      <section className="mt-32">
        <Container>
          <Reveal>
            <Eyebrow>What Landfall does</Eyebrow>
            <TwoTone
              className="mt-5 max-w-4xl text-[32px] sm:text-[44px]"
              strong="Every invoice gets its own payment address."
              muted="So the money always knows what it's for."
            />
          </Reveal>

          <div className="mt-14 grid gap-4 lg:grid-cols-6">
            <Reveal className="lg:col-span-4">
              <div className="relative h-full overflow-hidden rounded-3xl bg-navy-950 p-6 text-white sm:p-8">
                <div className="pointer-events-none absolute inset-0 bg-grid-dark opacity-60" />
                <div className="relative">
                  <p className="text-[13.5px] font-medium text-teal">From another network</p>
                  <h3 className="mt-3 max-w-md text-[24px] font-semibold leading-tight tracking-tight">
                    They pay from Base. You receive it on Stellar.
                  </h3>
                  <p className="mt-3 max-w-lg text-[15.5px] leading-relaxed text-white/65">
                    Your customer sends USDC the way they always do. Circle, the company behind USDC, moves it across, and it reaches you already
                    matched to the invoice.
                  </p>
                  <div className="mt-8 grid gap-2 sm:grid-cols-3">
                    {[
                      ["They send it", "One ordinary transfer"],
                      ["It crosses over", "Nothing for you to do"],
                      ["You're paid", "On the right invoice"],
                    ].map(([t, d], i) => (
                      <div key={t} className="relative rounded-xl border border-white/10 bg-white/[0.04] p-4">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-teal/15 text-[12px] font-medium text-teal">{i + 1}</span>
                        <p className="mt-3 text-[14.5px] font-medium">{t}</p>
                        <p className="mt-1 text-[13px] text-white/55">{d}</p>
                        {i < 2 ? <span className="absolute -right-2 top-1/2 hidden h-px w-4 bg-teal/40 sm:block" /> : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal className="lg:col-span-2" delay={80}>
              <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-8">
                <p className="text-[13.5px] font-medium text-navy-700">From a Stellar wallet</p>
                <h3 className="mt-3 text-[22px] font-semibold leading-tight tracking-tight text-ink">One approval and it&apos;s done.</h3>
                <p className="mt-3 text-[15.5px] leading-relaxed text-slate">
                  Customers already on Stellar approve the payment in their wallet, or send it to the invoice&apos;s own address.
                </p>
                <div className="mt-auto pt-6">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
                    <span className="text-[13.5px] text-slate">Logo design</span>
                    <span className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-medium text-white">Pay $48.00</span>
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal className="lg:col-span-2" delay={60}>
              <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-8">
                <p className="text-[13.5px] font-medium text-navy-700">In parts</p>
                <h3 className="mt-3 text-[22px] font-semibold leading-tight tracking-tight text-ink">Half now, half later.</h3>
                <p className="mt-3 text-[15.5px] leading-relaxed text-slate">
                  Landfall adds up part payments and shows your customer exactly what is left to pay.
                </p>
                <div className="mt-auto pt-6">
                  <div className="flex justify-between text-[13px] text-slate">
                    <span>Paid $60.00</span>
                    <span>$60.00 left</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                    <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-cyan to-teal" />
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal className="lg:col-span-4" delay={120}>
              <div className="relative h-full overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-white to-mist p-6 sm:p-8">
                <div className="grid gap-8 sm:grid-cols-[1.1fr_1fr] sm:items-center">
                  <div>
                    <p className="text-[13.5px] font-medium text-navy-700">If they pay too much</p>
                    <h3 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-ink">The extra goes back where it came from.</h3>
                    <p className="mt-3 text-[15.5px] leading-relaxed text-slate">
                      Extra money is kept apart from yours, and nobody can withdraw it. When the payment came with a return address, one click sends
                      it back to that wallet, on the network it came from.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-line bg-white p-5 text-[14px] shadow-[0_20px_50px_-30px_rgba(10,31,68,0.35)]">
                    <div className="flex justify-between text-slate">
                      <span>Website design</span>
                      <span className="font-medium text-[#0d7d96]">Overpaid</span>
                    </div>
                    <div className="mt-4 space-y-2 tabular-nums text-ink">
                      <div className="flex justify-between">
                        <span>Invoice</span>
                        <span>$100.00</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Received</span>
                        <span>$130.00</span>
                      </div>
                      <div className="flex justify-between font-medium text-[#0d7d96]">
                        <span>Extra</span>
                        <span>$30.00</span>
                      </div>
                    </div>
                    <div className="mt-5 rounded-full bg-ink px-3 py-2.5 text-center text-[13.5px] font-medium text-white">Send back $30.00</div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* Linear-style product frame with real data */}
      <section className="mt-32">
        <Container>
          <Reveal>
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <Eyebrow>Your Desk</Eyebrow>
                <TwoTone
                  className="mt-5 max-w-3xl text-[32px] sm:text-[44px]"
                  strong="See who paid, and who hasn't."
                  muted="These are real invoices, live as you read this."
                />
              </div>
              <ButtonLink href="/desk" variant="secondary" className="self-start md:self-auto">
                Open the Desk <ArrowRight />
              </ButtonLink>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <div className="mt-10 overflow-hidden rounded-3xl bg-navy-950 p-2 shadow-[0_40px_100px_-40px_rgba(10,31,68,0.6)] sm:p-3">
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ml-3 truncate text-[12.5px] text-white/50">Landfall Desk</span>
              </div>
              <div className="rounded-2xl border border-white/8 bg-navy-900">
                <InvoiceTable dark limit={6} />
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* Features */}
      <section className="mt-32">
        <Container>
          <Reveal>
            <Eyebrow>For your business</Eyebrow>
            <TwoTone className="mt-5 max-w-4xl text-[32px] sm:text-[44px]" strong="Less chasing," muted="more getting on with the work." />
          </Reveal>
          <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Know what each payment is for", "Every payment is tied to one invoice. Money we can't match waits in its own place until you decide."],
              ["Spot a fake payment", "“I've paid, here's a screenshot.” Paste the payment code and find out if it's real, fake, or was sent to someone else.", "/check", "Check a payment"],
              ["Never count a payment twice", "A payment can only be used once. That rule is built in, so it doesn't depend on someone remembering."],
              ["Stay in charge of the money", "Only the account owner can withdraw. Landfall's own service can match payments, but it can't take your money out."],
              ["Prove what you earn", "Send a landlord, a bank or an embassy one link to your paid invoices. They can check every amount themselves.", "/statement", "Proof of income"],
              ["Add it to your shop", "Developers can put the same invoices in a checkout, and AI assistants can pay them within limits you set."],
            ].map(([title, d, href, label], i) => (
              <Reveal key={title} delay={(i % 3) * 80}>
                <div className="border-t border-line pt-6">
                  <h3 className="text-[18px] font-semibold tracking-tight text-ink">{title}</h3>
                  <p className="mt-2.5 text-[15.5px] leading-relaxed text-slate">{d}</p>
                  {href ? (
                    <Link href={href} className="mt-3 inline-block text-[14.5px] font-medium text-navy-700 hover:underline">
                      {label} →
                    </Link>
                  ) : null}
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* What happened with real money */}
      <section className="mt-32">
        <Container>
          <div className="overflow-hidden rounded-3xl border border-line">
            <div className="flex flex-col justify-between gap-4 border-b border-line bg-mist/60 p-7 sm:flex-row sm:items-center sm:p-8">
              <div>
                <h2 className="headline text-[24px] text-ink sm:text-[30px]">We did it with real dollars first.</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-slate">24 December 2026: a small invoice, paid from Base, with the extra sent back.</p>
              </div>
              <ButtonLink href="/verify" variant="secondary" className="shrink-0 self-start sm:self-auto">
                Check it yourself <ArrowRight />
              </ButtonLink>
            </div>
            <div className="grid sm:grid-cols-3">
              {[
                ["16 seconds", "from the customer sending the money to the invoice being paid"],
                ["11 seconds", "for the extra to be back in the customer's wallet"],
                ["0", "reference numbers typed by anyone"],
              ].map(([v, l], i) => (
                <div key={l} className={`p-7 sm:p-8 ${i ? "border-t border-line sm:border-l sm:border-t-0" : ""}`}>
                  <p className="text-[34px] font-semibold tracking-tight text-ink lg:text-[40px]">{v}</p>
                  <p className="mt-1 text-[14.5px] leading-relaxed text-slate">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Trust */}
      <section className="mt-32">
        <Container className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <Reveal>
            <Eyebrow>Safety</Eyebrow>
            <TwoTone
              className="mt-5 text-[32px] sm:text-[44px]"
              strong="Your money stays yours."
              muted="We can't take it out, and you don't have to take our word for it."
            />
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/challenge">
                Try to steal it <ArrowRight />
              </ButtonLink>
              <ButtonLink href="/security" variant="secondary">
                How it&apos;s kept safe
              </ButtonLink>
            </div>
          </Reveal>
          <div className="grid gap-3">
            {[
              ["Only you can withdraw", "Your account belongs to you. Landfall can't take money out of it, and neither can your customers."],
              ["Nothing gets lost to a wrong number", "If USDC arrives and we can't tell which invoice it's for, it's held safely until you match it."],
              ["Anyone can check", "Every payment is on Stellar's public record. The code is public too."],
            ].map(([t, d], i) => (
              <Reveal key={t} delay={i * 80}>
                <div className="flex gap-4 rounded-2xl border border-line p-5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal/12 text-[#078a71]">
                    <Check />
                  </span>
                  <div>
                    <h3 className="text-[16.5px] font-semibold text-ink">{t}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-slate">{d}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Final CTA */}
      <section className="mt-32 px-2 sm:px-4">
        <div className="relative overflow-hidden rounded-[28px] bg-navy-950 px-6 py-20 text-center text-white sm:rounded-[36px] sm:py-28">
          <div className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_70%)]" />
          <div className="pointer-events-none absolute left-1/2 top-full h-[400px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal/25 blur-[120px]" />
          <div className="relative">
            <h2 className="display mx-auto max-w-3xl text-balance text-[38px] sm:text-[60px]">
              Send one link. <span className="text-arrival">Get paid from anywhere.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-white/60">
              Try the whole thing now: make an invoice, get paid, and send back the extra. It takes about a minute and uses test money.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink href="/try" variant="teal">
                Try it now <ArrowRight />
              </ButtonLink>
              <ButtonLink href="/faq" variant="ghost-dark">
                I have a question
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
