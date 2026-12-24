import { getBackdropMeta, getCanvasDimensions, getTotalDuration } from "./assets";
import { sharedMusicEngine } from "./audioEngine";
import { createMediaCache, getOrLoadVideo, preloadImage, renderProjectFrame, renderThumbnail } from "./videoRenderer";
import { ReelProject, ThumbnailSettings } from "../types/studio";

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function formatSrtTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds - Math.floor(seconds)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function generateSrt(project: ReelProject): string {
  let cursor = 0;
  return project.scenes
    .map((scene, idx) => {
      const start = cursor;
      const end = cursor + Math.max(0.8, scene.duration);
      cursor = end;
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${scene.captionText.trim() || scene.voiceover.trim()}\n`;
    })
    .join("\n");
}

export function exportScriptTxt(project: ReelProject): void {
  const lines: string[] = [
    `Title: ${project.title}`,
    `Hook: ${project.hook}`,
    `Aspect Ratio: ${project.aspectRatio}`,
    `Total Duration: ${getTotalDuration(project).toFixed(1)}s`,
    "",
    "--- Social Caption ---",
    project.socialCaption,
    project.hashtags.join(" "),
    "",
    "--- Scenes & Voiceover ---",
  ];
  let cursor = 0;
  project.scenes.forEach((scene, i) => {
    const start = cursor.toFixed(1);
    cursor += Math.max(0.8, scene.duration);
    lines.push(
      `Scene ${i + 1} (${start}s - ${cursor.toFixed(1)}s) [${scene.label}]`,
      `Caption: ${scene.captionText}`,
      `Voiceover: ${scene.voiceover}`,
      ""
    );
  });
  downloadBlob(
    new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
    `${slugify(project.title)}-script.txt`
  );
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "cutfree-reel"
  );
}

export async function exportThumbnailPng(settings: ThumbnailSettings, title: string): Promise<void> {
  const width = settings.aspect === "9:16" ? 1080 : 1920;
  const height = settings.aspect === "9:16" ? 1920 : 1080;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  const cache = createMediaCache();
  const url = settings.customImageUrl || getBackdropMeta(settings.backdropKey).src;
  if (url) {
    await preloadImage(cache, url);
  }

  renderThumbnail(ctx, settings, width, height, cache);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 1));
  if (!blob) throw new Error("Failed to render thumbnail PNG.");
  downloadBlob(blob, `${slugify(title)}-thumbnail.png`);
}

export interface VideoExportOptions {
  resolution: "720p" | "1080p";
  fps: 30 | 60;
  burnCaptions: boolean;
  onProgress: (pct: number, message: string) => void;
  signal?: AbortSignal;
}

export async function exportProjectVideo(
  project: ReelProject,
  options: VideoExportOptions
): Promise<{ blob: Blob; mimeType: string; fileName: string }> {
  const baseShort = options.resolution === "1080p" ? 1080 : 720;
  const { width, height } = getCanvasDimensions(project.aspectRatio, baseShort);
  const totalDuration = Math.max(1, getTotalDuration(project));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize video canvas.");

  options.onProgress(3, "Preparing scene visuals...");
  const cache = createMediaCache();

  // Preload all images & videos used in the project
  await Promise.all(
    project.scenes.map(async (scene) => {
      if (scene.customMediaType === "image" && scene.customMediaUrl) {
        await preloadImage(cache, scene.customMediaUrl);
      } else if (scene.customMediaType === "video" && scene.customMediaUrl) {
        const v = getOrLoadVideo(cache, scene.customMediaUrl);
        v.currentTime = scene.videoTrimStart || 0;
        await v.play().catch(() => undefined);
      } else {
        const meta = getBackdropMeta(scene.backdropKey);
        if (meta.src) await preloadImage(cache, meta.src);
      }
    })
  );

  // Pick best supported MediaRecorder mimeType (prefers mp4 when supported, otherwise crisp vp9/vp8 webm)
  const candidates = [
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const supportedMime =
    candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ||
    "video/webm";

  const canvasStream = canvas.captureStream(options.fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  // Mix procedural background music + optional Gemini/uploaded voiceover audio into the export stream
  let voiceAudio: HTMLAudioElement | null = null;
  let customMusicAudio: HTMLAudioElement | null = null;
  let stopMusicAfter = false;

  try {
    const audioCtx = sharedMusicEngine.getAudioContext();
    const dest = sharedMusicEngine.attachExportDestination();

    if (project.audio.customMusicUrl) {
      customMusicAudio = new Audio(project.audio.customMusicUrl);
      customMusicAudio.crossOrigin = "anonymous";
      customMusicAudio.loop = true;
      customMusicAudio.volume = Math.max(0, Math.min(1, project.audio.musicVolume));
      const musicSrc = audioCtx.createMediaElementSource(customMusicAudio);
      musicSrc.connect(dest);
      musicSrc.connect(audioCtx.destination);
      await customMusicAudio.play().catch(() => undefined);
    } else if (project.audio.musicMood !== "none") {
      sharedMusicEngine.start(project.audio.musicMood, project.audio.musicVolume);
      stopMusicAfter = true;
    }

    if (project.audio.voiceoverEnabled && project.audio.voiceoverUrl) {
      voiceAudio = new Audio(project.audio.voiceoverUrl);
      voiceAudio.crossOrigin = "anonymous";
      voiceAudio.volume = Math.max(0, Math.min(1, project.audio.voiceoverVolume));
      const voSrc = audioCtx.createMediaElementSource(voiceAudio);
      voSrc.connect(dest);
      voSrc.connect(audioCtx.destination);
      await voiceAudio.play().catch(() => undefined);
    }

    dest.stream.getAudioTracks().forEach((t) => combinedTracks.push(t));
  } catch {
    // Proceed with video-only export if browser blocks audio capture
  }

  const stream = new MediaStream(combinedTracks);
  const recorder = new MediaRecorder(stream, {
    mimeType: supportedMime,
    videoBitsPerSecond: options.resolution === "1080p" ? 6_000_000 : 3_200_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: supportedMime }));
    };
    recorder.onerror = () => reject(new Error("Video recording failed in browser."));
  });

  recorder.start(200);
  options.onProgress(6, "Rendering frames in real time...");

  const startMs = performance.now();
  await new Promise<void>((resolve, reject) => {
    let rafId = 0;
    const tick = () => {
      if (options.signal?.aborted) {
        cancelAnimationFrame(rafId);
        reject(new Error("Export cancelled."));
        return;
      }
      const elapsed = (performance.now() - startMs) / 1000;
      const clamped = Math.min(totalDuration, elapsed);
      renderProjectFrame(ctx, project, clamped, width, height, cache, options.burnCaptions);

      const pct = Math.min(97, Math.round(6 + (clamped / totalDuration) * 91));
      options.onProgress(pct, `Rendering ${clamped.toFixed(1)}s / ${totalDuration.toFixed(1)}s`);

      if (elapsed >= totalDuration) {
        cancelAnimationFrame(rafId);
        resolve();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }).finally(() => {
    if (stopMusicAfter) sharedMusicEngine.stop();
    if (customMusicAudio) {
      customMusicAudio.pause();
      customMusicAudio.src = "";
    }
    if (voiceAudio) {
      voiceAudio.pause();
      voiceAudio.src = "";
    }
    cache.videos.forEach((v) => v.pause());
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    canvasStream.getTracks().forEach((t) => t.stop());
  });

  options.onProgress(99, "Finalizing video file...");
  const blob = await stopPromise;
  const ext = supportedMime.includes("mp4") ? "mp4" : "webm";
  const fileName = `${slugify(project.title)}-${options.resolution}.${ext}`;
  options.onProgress(100, "Video ready to download.");
  return { blob, mimeType: supportedMime, fileName };
}
