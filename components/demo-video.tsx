"use client";

import { useEffect, useRef, useState } from "react";

interface DemoVideoProps {
  src: string;
  poster: string;
  label: string;
}

// Plays muted on a loop like a GIF, except for people who asked the OS for less motion:
// they get the poster and the native controls, and start it themselves.
export function DemoVideo({ src, poster, label }: DemoVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduced(query.matches);
      const video = ref.current;
      if (!video) return;
      if (query.matches) video.pause();
      else video.play().catch(() => {});
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      aria-label={label}
      muted
      loop
      playsInline
      preload="metadata"
      controls={reduced}
      className="block aspect-square w-full"
    />
  );
}
