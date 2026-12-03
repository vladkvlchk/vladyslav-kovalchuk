import { NotFoundMessage } from "@/components/not-found-message";
import { SiteShell } from "@/components/site-shell";

/**
 * An address that matches no route. The root layout is only the document
 * shell, so this page brings the header and footer itself.
 */
export default function NotFound() {
  return (
    <SiteShell>
      <NotFoundMessage />
    </SiteShell>
  );
}
