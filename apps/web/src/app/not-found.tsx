import { ButtonLink, Container } from "@/components/ui";
import { LogoMark } from "@/components/logo";

export default function NotFound() {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
      <LogoMark className="h-12 w-12" />
      <p className="mt-6 font-mono text-[13px] text-slate">404 · off course</p>
      <h1 className="headline mt-3 text-[36px] text-ink sm:text-[48px]">This page never made landfall.</h1>
      <p className="mt-3 max-w-md text-[15.5px] text-slate">The page you were looking for doesn&apos;t exist or has moved.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/">Back to home</ButtonLink>
        <ButtonLink href="/desk" variant="secondary">
          Open the Desk
        </ButtonLink>
      </div>
    </Container>
  );
}
