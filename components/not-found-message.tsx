import Link from "next/link";
import { PageHeader } from "@/components/page-header";

export function NotFoundMessage() {
  return (
    <>
      <PageHeader title="Page not found" subtitle="Nothing lives at this address." />
      <p className="py-12">
        <Link
          href="/"
          className="text-sm font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100"
        >
          Go to the home page
        </Link>
      </p>
    </>
  );
}
