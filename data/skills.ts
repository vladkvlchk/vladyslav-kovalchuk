export interface Skill {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  repo: string;
  install: string[];
  requirements: string;
  demo: { video: string; poster: string; caption: string };
  description: string;
  prompts: string[];
  outputs: { name: string; detail: string }[];
  decisions: { title: string; rationale: string }[];
}

export const skills: Skill[] = [
  {
    slug: "redesign-video",
    title: "redesign-video: a Claude Code skill that films a redesign, one decision at a time",
    summary:
      "Turns an app screen into the before/after motion clip designers post on social media — a phone, checklist panels, and the UI changing live under Figma-style overlays — and renders it frame-exact to MP4. Every frame is a pure function of time, so headless Chrome captures frames out of order across workers: 24 seconds at 2160² in about 90 seconds.",
    tags: ["Claude Code skill", "Motion", "Headless Chrome", "ffmpeg", "JavaScript"],
    repo: "https://github.com/vladkvlchk/claude-skills/tree/main/redesign-video",
    install: [
      "/plugin marketplace add vladkvlchk/claude-skills",
      "/plugin install redesign-video@vladkvlchk",
    ],
    requirements: "Node 18+, Chrome or Chromium, ffmpeg and Python 3.",
    demo: {
      video: "/skills/redesign-video/demo.mp4",
      poster: "/skills/redesign-video/poster.jpg",
      caption:
        "Made end to end by the skill from one prompt — “an expense tracker home screen, stage a vibecoded version” — with no hand edits. 22 steps, 24 seconds, loops without a seam.",
    },
    description:
      "An iPhone sits in the middle of a square stage. Checklist panels — Colour, Content, Type, Money, Layout, Structure — fill in one row at a time; as each row activates, a selection box lands on the element it changes, the value counts (emoji 18 → 0, $2.9K → $2,868.40, contrast 2.8 → 7.1:1) and the UI morphs live. Then the panels leave and a before/after slider wipes back to the start. Pointed at a real product, it uses the product's own design system and can add a Polish panel of real defects it found; without one, it invents an original app and stages a recognisable vibecoded before.",
    prompts: [
      "Make a vibecoded → designed video of the home screen in this repo.",
      "A redesign video for my portfolio: a habit tracker — stage the AI-default version yourself.",
      "Here's a clip of this trend — make one like it for our checkout screen.",
    ],
    outputs: [
      { name: "<name>_1080.mp4", detail: "1080 × 1080, 60 fps, H.264 — plays natively on X, Instagram, LinkedIn, Threads" },
      { name: "<name>_2160.mp4", detail: "2160 × 2160 master" },
      { name: "index.html", detail: "the video as a scrubbable page" },
      { name: "render.mjs", detail: "re-renders in about 90 seconds after any edit" },
    ],
    decisions: [
      {
        title: "Time is the only state",
        rationale:
          "Every pixel is a pure function of t: no CSS transitions, no animation state. Any frame can be rendered in any order, the preview scrubs, and two renders of the same frame are identical.",
      },
      {
        title: "One DOM holds both states",
        rationale:
          "The screen is built once and contains the before and the after. Each step owns a few properties and interpolates them — spacing, colours, a typeface swap hidden under a short blur, copy cross-fades, four cards merging into one, a donut unrolling into a bar. Overlays measure the live DOM, so selection boxes follow the layout for free.",
      },
      {
        title: "Out-of-order capture",
        rationale:
          "Six headless Chrome pages render frames in parallel and a small reorder buffer streams them to ffmpeg in sequence — about 1,450 frames at 2160² in 90 seconds.",
      },
      {
        title: "Verified, not eyeballed",
        rationale:
          "Contact sheets of the key moments before every render, an automatic check for panel rows that overflow, and a PSNR comparison of the first and last frames. That last one caught a 1-pixel seam in the loop that no one would see by eye.",
      },
      {
        title: "Real products stay read-only",
        rationale:
          "Given a codebase, it reads the design system and the git log of design decisions, runs the app from a git export to screenshot the real screen, and never modifies the repository.",
      },
      {
        title: "Tested blind before shipping",
        rationale:
          "A fresh agent with no context built the demo above from the skill alone. Its notes on where the skill made it guess became engine fixes and documentation.",
      },
    ],
  },
];

export function getSkillBySlug(slug: string): Skill | undefined {
  return skills.find((s) => s.slug === slug);
}
