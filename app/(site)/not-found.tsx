import { NotFoundMessage } from "@/components/not-found-message";

/**
 * A route that exists, asked for something that does not: an unknown post or
 * case study. It renders inside the site layout, which has the header and footer.
 */
export default function NotFound() {
  return <NotFoundMessage />;
}
