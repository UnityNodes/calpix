"use client";

import { ArrowRightIcon, DownloadSimpleIcon, PlayIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { CHAPTERS, DEMO_VIDEO, chapterAt, clock } from "@/lib/demo";

export function DemoPlayer() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [active, setActive] = useState(0);
  const [captions, setCaptions] = useState(false);
  const [failed, setFailed] = useState(false);

  const play = (at?: number) => {
    const el = video.current;
    if (!el) return;
    if (at !== undefined) {
      el.currentTime = at;
      setActive(chapterAt(at));
    }
    setStarted(true);
    el.focus({ preventScroll: true });
    el.play().catch((e: DOMException) => {
      if (e.name === "NotSupportedError") setFailed(true);
    });
  };

  const pick = (at: number) => {
    play(at);
    const el = video.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "center" });
  };

  const toggleCaptions = () => {
    const track = video.current?.textTracks[0];
    if (!track) return;
    const next = track.mode !== "showing";
    track.mode = next ? "showing" : "disabled";
    setCaptions(next);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-10">
      <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <div className="relative border border-crease bg-deep">
          <video
            ref={video}
            className="block aspect-video w-full"
            controls={started}
            playsInline
            preload="metadata"
            poster={DEMO_VIDEO.poster}
            width={DEMO_VIDEO.width}
            height={DEMO_VIDEO.height}
            tabIndex={-1}
            aria-label="Calpix demo video"
            onPlay={() => setStarted(true)}
            onTimeUpdate={(e) => setActive(chapterAt(e.currentTarget.currentTime))}
            onError={() => setFailed(true)}
          >
            <source src={DEMO_VIDEO.src} type="video/mp4" />
            <track kind="captions" src={DEMO_VIDEO.captions} srcLang="en" label="English" />
          </video>
          {!started && (
            <button type="button" onClick={() => play()} aria-label={`Play the demo with sound, ${clock(DEMO_VIDEO.seconds)}`} className="group absolute inset-0 cursor-pointer text-left">
              <span className="cx-btn cx-btn-solid absolute top-[44%] left-[6%] h-11 px-4 group-hover:border-paper group-hover:bg-paper md:h-14 md:px-6 md:text-base">
                <PlayIcon size={18} weight="fill" aria-hidden />
                <span>
                  Play <span className="hidden sm:inline">with sound, </span>
                  {clock(DEMO_VIDEO.seconds)}
                </span>
              </span>
            </button>
          )}
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-sm text-coral">
            The video did not load in this browser. Download the mp4 below and play it on your device.
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link href="/app/live" className="cx-btn cx-btn-solid">
            Run a loan live, no wallet <ArrowRightIcon size={16} weight="bold" aria-hidden />
          </Link>
          <button type="button" aria-pressed={captions} onClick={toggleCaptions} className="py-2 text-sm text-paper/70 underline underline-offset-4 hover:text-paper">
            {captions ? "Hide captions" : "Show captions"}
          </button>
          <a href={DEMO_VIDEO.src} download className="inline-flex items-center gap-1.5 py-2 text-sm text-paper/70 underline underline-offset-4 hover:text-paper">
            <DownloadSimpleIcon size={15} aria-hidden /> Download the mp4
          </a>
        </div>
      </div>

      <div className="min-w-0">
        <h2 className="font-display flex items-baseline justify-between border-b border-crease pb-3 text-base font-bold tracking-wide uppercase">
          Chapters
          <span className="font-mono text-xs font-normal tracking-normal text-dim">{clock(DEMO_VIDEO.seconds)}</span>
        </h2>
        <ol>
          {CHAPTERS.map((c, i) => {
            const current = started && active === i;
            return (
              <li key={c.at} className="border-b border-crease">
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  onClick={() => pick(c.at)}
                  className={`grid w-full grid-cols-[3rem_1fr] gap-x-2 px-2 py-2.5 text-left transition-colors ${current ? "bg-leaf-2" : "hover:bg-leaf"}`}
                >
                  <span className={`pt-0.5 font-mono text-[13px] ${current ? "text-peach" : "text-dim"}`}>{clock(c.at)}</span>
                  <span>
                    <span className={`block text-[15px] font-semibold ${current ? "text-peach" : "text-paper"}`}>{c.title}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-paper/65">{c.body}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
