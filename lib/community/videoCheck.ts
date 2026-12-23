"use client";

import { MAX_VIDEO_FILE, MAX_VIDEO_SECONDS, VIDEO_TYPES } from "./data";

// Returns an error message, or null when the video is acceptable. Checks size and length in the browser before upload.
export function checkVideo(file: File): Promise<string | null> {
  if (!VIDEO_TYPES.includes(file.type) && !/\.(mp4|webm)$/i.test(file.name)) return Promise.resolve("Choose an MP4 or WebM video.");
  if (file.size > MAX_VIDEO_FILE) return Promise.resolve("Choose a video up to 25 MB.");
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const done = (result: string | null) => { URL.revokeObjectURL(url); video.removeAttribute("src"); resolve(result); };
    video.onloadedmetadata = () => {
      if (!Number.isFinite(video.duration)) done("This video's length could not be checked. Try an MP4 or WebM export.");
      else if (video.duration > MAX_VIDEO_SECONDS) done(`Choose a video of ${MAX_VIDEO_SECONDS} seconds or less.`);
      else done(null);
    };
    video.onerror = () => done("This video could not be read. Try an MP4 or WebM export.");
    video.src = url;
  });
}
