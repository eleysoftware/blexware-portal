import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import developerDeskSm from "@/assets/hero-developer-desk-sm.jpg";
import developerDesk from "@/assets/hero-developer-desk.jpg";
import developerStudioSm from "@/assets/hero-developer-studio-sm.jpg";
import developerStudio from "@/assets/hero-developer-studio.jpg";
import developerWorkspaceSm from "@/assets/hero-developer-workspace-sm.jpg";
import developerWorkspace from "@/assets/hero-developer-workspace.jpg";
import teamStandupSm from "@/assets/hero-team-standup-sm.jpg";
import teamStandup from "@/assets/hero-team-standup.jpg";
import { cn } from "@/lib/utils";

const ROTATE_MS = 6000;

/** `focus` / `focusWide` keep the people in frame when the photo is cropped (phones / desktop). */
const slides = [
  {
    src: developerDesk,
    srcSm: developerDeskSm,
    alt: "A software developer at his desk with a code editor and an application dashboard open on two monitors",
    label: "Developer at work",
    focus: "88% 30%",
    focusWide: "95% 30%",
  },
  {
    src: developerStudio,
    srcSm: developerStudioSm,
    alt: "A software developer typing at her desk beside a monitor showing a code editor",
    label: "Developer writing code",
    focus: "78% 30%",
    focusWide: "85% 30%",
  },
  {
    src: developerWorkspace,
    srcSm: developerWorkspaceSm,
    alt: "A software developer building a mobile app, with the app design on her laptop and code on a second screen",
    label: "Mobile app developer",
    focus: "56% 30%",
    focusWide: "62% 30%",
  },
  {
    src: teamStandup,
    srcSm: teamStandupSm,
    alt: "A five-person software team in a stand-up meeting at a Kanban board with Backlog, To Do, In Progress, Code Review, Testing and Done columns",
    label: "Team stand-up",
    focus: "70% 40%",
    focusWide: "100% 40%",
  },
] as const;

export function HeroSlideshow({ children }: { children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const mediaRef = useRef<HTMLDivElement>(null);

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % slides.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [playing]);

  // Parallax: the photo drifts more slowly than the page.
  useEffect(() => {
    const media = mediaRef.current;
    if (!media || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const shift = Math.min(window.scrollY, 1200) * 0.22;
      media.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      media.style.transform = "";
    };
  }, []);

  return (
    <section className="section-dark relative isolate overflow-hidden bg-background">
      <div className="absolute inset-x-0 top-0 -z-10 h-[78vw] overflow-hidden sm:h-[56vw] lg:h-full">
        <div ref={mediaRef} className="absolute inset-0 will-change-transform lg:left-[22%]">
          {slides.map((slide, i) => (
            <img
              key={slide.src}
              src={slide.src}
              srcSet={`${slide.srcSm} 1280w, ${slide.src} 1920w`}
              sizes="100vw"
              alt={slide.alt}
              aria-hidden={i !== index}
              fetchPriority={i === 0 ? "high" : "low"}
              width={1920}
              height={1080}
              data-active={i === index}
              style={{ "--focus": slide.focus, "--focus-wide": slide.focusWide } as CSSProperties}
              className={cn(
                "absolute inset-0 size-full object-cover object-(--focus) transition-[opacity,scale] ease-out lg:object-(--focus-wide)",
                i === index
                  ? "scale-105 opacity-100 duration-[1200ms,7000ms]"
                  : "scale-100 opacity-0 duration-[1200ms,0ms] delay-[0ms,1200ms]",
              )}
            />
          ))}
        </div>
        <div className="hero-scrim absolute inset-0" aria-hidden="true" />
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-14 pt-[58vw] sm:px-6 sm:pt-[42vw] lg:flex lg:min-h-[min(86vh,820px)] lg:items-center lg:px-8 lg:py-24">
        <div className="max-w-xl lg:max-w-lg xl:max-w-xl">{children}</div>
      </div>

      <div
        role="group"
        aria-label="Hero photos"
        className="absolute right-4 top-4 flex items-center gap-1 rounded-full border border-border bg-background/70 p-1 backdrop-blur-sm lg:bottom-8 lg:right-8 lg:top-auto"
      >
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex size-8 items-center justify-center rounded-full text-headline transition-colors hover:bg-secondary"
        >
          {playing ? (
            <Pause className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
          <span className="sr-only">{playing ? "Pause photo rotation" : "Play photo rotation"}</span>
        </button>
        {slides.map((slide, i) => (
          <button
            key={slide.label}
            type="button"
            aria-label={`Show photo ${i + 1} of ${slides.length}: ${slide.label}`}
            aria-current={i === index ? "true" : undefined}
            onClick={() => {
              setIndex(i);
              setPlaying(false);
            }}
            className="group inline-flex size-7 items-center justify-center rounded-full"
          >
            <span
              className={cn(
                "block h-1.5 rounded-full transition-all duration-300",
                i === index ? "w-5 bg-primary" : "w-1.5 bg-headline/50 group-hover:bg-headline",
              )}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
