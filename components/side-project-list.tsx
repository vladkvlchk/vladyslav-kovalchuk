import type { SideProject } from "@/data/cases";

export function SideProjectList({ projects }: { projects: SideProject[] }) {
  return (
    <ul className="grid gap-8">
      {projects.map((p) => (
        <li key={p.name}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
              {p.name}
            </h3>
            <div className="flex gap-3 text-xs">
              <a
                href={p.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-500 underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:decoration-zinc-600 dark:hover:text-zinc-100"
              >
                GitHub
              </a>
              {p.live && (
                <a
                  href={p.live}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-500 underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:decoration-zinc-600 dark:hover:text-zinc-100"
                >
                  Live
                </a>
              )}
              {p.writeup && (
                <a
                  href={p.writeup.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-500 underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:decoration-zinc-600 dark:hover:text-zinc-100"
                >
                  {p.writeup.label}
                </a>
              )}
            </div>
          </div>
          <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {p.tagline}
          </p>
          {p.note && (
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
              {p.note}
            </p>
          )}
          <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Tech stack">
            {p.techStack.map((tech) => (
              <li
                key={tech}
                className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
              >
                {tech}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
