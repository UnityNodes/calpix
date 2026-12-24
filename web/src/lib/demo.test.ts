import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CHAPTERS, DEMO_VIDEO, chapterAt, clock } from "./demo.ts";

const asset = (path: string) => new URL(`../../public${path}`, import.meta.url);

test("chapters start at zero, rise and end inside the video", () => {
  assert.equal(CHAPTERS[0].at, 0);
  CHAPTERS.slice(1).forEach((c, i) => assert.ok(c.at > CHAPTERS[i].at));
  assert.ok(CHAPTERS[CHAPTERS.length - 1].at < DEMO_VIDEO.seconds);
});

test("seeking to a chapter lands in that chapter", () => {
  CHAPTERS.forEach((c, i) => assert.equal(chapterAt(c.at), i));
  assert.equal(chapterAt(DEMO_VIDEO.seconds), CHAPTERS.length - 1);
});

test("clock prints minutes and padded seconds", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(63.9), "1:03");
  assert.equal(clock(DEMO_VIDEO.seconds), "2:53");
});

test("video files exist and captions stay inside the video", () => {
  [DEMO_VIDEO.src, DEMO_VIDEO.poster, DEMO_VIDEO.captions].forEach((p) => assert.ok(existsSync(asset(p)), p));
  const cues = [...readFileSync(asset(DEMO_VIDEO.captions), "utf8").matchAll(/(\d+):(\d+):([\d.]+) --> (\d+):(\d+):([\d.]+)/g)];
  const times = cues.flatMap((m) => [1, 4].map((i) => Number(m[i]) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2])));
  assert.ok(cues.length > 0);
  times.slice(1).forEach((t, i) => assert.ok(t >= times[i]));
  assert.ok(times[times.length - 1] <= DEMO_VIDEO.seconds);
});
