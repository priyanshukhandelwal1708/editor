import { FILTER_PRESETS, getBackdropMeta, getTotalDuration } from "./assets";
import {
  CameraMotion,
  CaptionSettings,
  ReelProject,
  SceneItem,
  ThumbnailSettings,
} from "../types/studio";

export interface MediaCache {
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
}

export function createMediaCache(): MediaCache {
  return {
    images: new Map(),
    videos: new Map(),
  };
}

export function preloadImage(cache: MediaCache, url: string): Promise<HTMLImageElement | null> {
  const existing = cache.images.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      cache.images.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function getOrLoadImage(cache: MediaCache, url: string): HTMLImageElement | null {
  const existing = cache.images.get(url);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.referrerPolicy = "no-referrer";
  img.src = url;
  cache.images.set(url, img);
  return null;
}

export function getOrLoadVideo(cache: MediaCache, url: string): HTMLVideoElement {
  const existing = cache.videos.get(url);
  if (existing) return existing;
  const video = document.createElement("video");
  video.src = url;
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.loop = true;
  cache.videos.set(url, video);
  return video;
}

export interface ActiveSceneSlice {
  index: number;
  scene: SceneItem;
  startTime: number;
  endTime: number;
  localTime: number;
  progress: number;
  prevScene: SceneItem | null;
}

export function findActiveScene(project: ReelProject, timeSec: number): ActiveSceneSlice | null {
  if (!project.scenes.length) return null;
  let cursor = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const s = project.scenes[i];
    const dur = Math.max(0.8, s.duration);
    const end = cursor + dur;
    if (timeSec < end || i === project.scenes.length - 1) {
      const localTime = Math.max(0, Math.min(dur, timeSec - cursor));
      return {
        index: i,
        scene: s,
        startTime: cursor,
        endTime: end,
        localTime,
        progress: dur > 0 ? localTime / dur : 0,
        prevScene: i > 0 ? project.scenes[i - 1] : null,
      };
    }
    cursor = end;
  }
  return null;
}

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0
): void {
  if (srcW <= 0 || srcH <= 0) return;
  const imgRatio = srcW / srcH;
  const canvasRatio = width / height;
  let drawW = width;
  let drawH = height;

  if (imgRatio > canvasRatio) {
    drawH = height;
    drawW = height * imgRatio;
  } else {
    drawW = width;
    drawH = width / imgRatio;
  }

  drawW *= scale;
  drawH *= scale;

  const dx = (width - drawW) / 2 + offsetX;
  const dy = (height - drawH) / 2 + offsetY;
  ctx.drawImage(source, dx, dy, drawW, drawH);
}

function getMotionTransform(motion: CameraMotion, progress: number, width: number) {
  const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  switch (motion) {
    case "zoom-in":
      return { scale: 1.0 + ease * 0.14, offsetX: 0, offsetY: 0 };
    case "zoom-out":
      return { scale: 1.15 - ease * 0.14, offsetX: 0, offsetY: 0 };
    case "pan-left":
      return { scale: 1.16, offsetX: (0.5 - ease) * width * 0.08, offsetY: 0 };
    case "pan-right":
      return { scale: 1.16, offsetX: (ease - 0.5) * width * 0.08, offsetY: 0 };
    case "punch": {
      const kick = Math.exp(-progress * 6) * 0.16;
      return { scale: 1.04 + kick + ease * 0.06, offsetX: 0, offsetY: 0 };
    }
    default:
      return { scale: 1.04, offsetX: 0, offsetY: 0 };
  }
}

function drawSceneVisual(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  progress: number,
  width: number,
  height: number,
  cache: MediaCache,
  alpha = 1,
  extraOffsetX = 0,
  extraScale = 1
): void {
  ctx.save();
  ctx.globalAlpha = alpha;

  const motion = getMotionTransform(scene.motion, progress, width);
  const finalScale = motion.scale * extraScale;
  const finalOffsetX = motion.offsetX + extraOffsetX;

  let drawn = false;

  if (scene.customMediaType === "video" && scene.customMediaUrl) {
    const video = getOrLoadVideo(cache, scene.customMediaUrl);
    if (video.readyState >= 2) {
      drawCoverSource(
        ctx,
        video,
        video.videoWidth,
        video.videoHeight,
        width,
        height,
        finalScale,
        finalOffsetX,
        motion.offsetY
      );
      drawn = true;
    }
  } else if (scene.customMediaType === "image" && scene.customMediaUrl) {
    const img = getOrLoadImage(cache, scene.customMediaUrl);
    if (img) {
      drawCoverSource(
        ctx,
        img,
        img.naturalWidth,
        img.naturalHeight,
        width,
        height,
        finalScale,
        finalOffsetX,
        motion.offsetY
      );
      drawn = true;
    }
  }

  if (!drawn) {
    const meta = getBackdropMeta(scene.backdropKey);
    if (meta.kind === "image" && meta.src) {
      const img = getOrLoadImage(cache, meta.src);
      if (img) {
        drawCoverSource(
          ctx,
          img,
          img.naturalWidth,
          img.naturalHeight,
          width,
          height,
          finalScale,
          finalOffsetX,
          motion.offsetY
        );
        drawn = true;
      }
    }
  }

  if (!drawn) {
    const meta = getBackdropMeta(scene.backdropKey);
    const [c1, c2, c3] = meta.colors || ["#11131a", "#262b38", "#0b0c10"];
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.55 + Math.sin(progress * Math.PI) * 0.1, c2);
    grad.addColorStop(1, c3);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle atmospheric radial light leak
    const rad = ctx.createRadialGradient(
      width * (0.3 + progress * 0.4),
      height * (0.35 + Math.cos(progress * Math.PI) * 0.1),
      0,
      width * 0.5,
      height * 0.45,
      Math.max(width, height) * 0.7
    );
    rad.addColorStop(0, "rgba(245, 158, 11, 0.22)");
    rad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

function wrapWordsIntoLines(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxWidth: number
): Array<Array<{ word: string; index: number }>> {
  const lines: Array<Array<{ word: string; index: number }>> = [];
  let current: Array<{ word: string; index: number }> = [];
  let currentWidth = 0;
  const spaceW = ctx.measureText(" ").width;

  words.forEach((word, index) => {
    const w = ctx.measureText(word).width;
    if (current.length > 0 && currentWidth + spaceW + w > maxWidth) {
      lines.push(current);
      current = [{ word, index }];
      currentWidth = w;
    } else {
      current.push({ word, index });
      currentWidth += (current.length > 1 ? spaceW : 0) + w;
    }
  });
  if (current.length > 0) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCaptions(
  ctx: CanvasRenderingContext2D,
  text: string,
  progress: number,
  settings: CaptionSettings,
  width: number,
  height: number
): void {
  if (!settings.enabled || !text.trim()) return;
  const words = text.trim().split(/\s+/);
  const scaleFactor = width / 720;
  const fontSize = Math.round(settings.fontSize * scaleFactor);
  const maxWidth = width * 0.84;

  const activeWordIdx = Math.min(
    words.length - 1,
    Math.floor(progress * words.length * 1.04)
  );

  ctx.save();

  let fontFamily = `"Plus Jakarta Sans", system-ui, sans-serif`;
  let fontWeight = "800";
  let displayWords = words;

  if (settings.style === "bold-pop") {
    displayWords = words.map((w) => w.toUpperCase());
    fontWeight = "800";
  } else if (settings.style === "minimal") {
    fontFamily = `"DM Sans", system-ui, sans-serif`;
    fontWeight = "600";
  } else if (settings.style === "editorial") {
    fontFamily = `Georgia, serif`;
    fontWeight = "700";
  } else if (settings.style === "subtitle-box") {
    fontFamily = `"DM Sans", system-ui, sans-serif`;
    fontWeight = "700";
  }

  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const lines = wrapWordsIntoLines(ctx, displayWords, maxWidth);
  const lineHeight = fontSize * 1.24;
  const totalBlockH = lines.length * lineHeight;

  let centerY = height * 0.72;
  if (settings.position === "top") centerY = height * 0.22;
  else if (settings.position === "center") centerY = height * 0.52;

  const startY = centerY - totalBlockH / 2 + lineHeight / 2;

  // Measured contrast scrim behind caption area
  const scrimH = totalBlockH + fontSize * 2.2;
  const scrimGrad = ctx.createLinearGradient(
    0,
    centerY - scrimH * 0.65,
    0,
    centerY + scrimH * 0.75
  );
  scrimGrad.addColorStop(0, "rgba(0,0,0,0)");
  scrimGrad.addColorStop(0.45, "rgba(0,0,0,0.46)");
  scrimGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = scrimGrad;
  ctx.fillRect(0, centerY - scrimH * 0.65, width, scrimH * 1.4);

  const spaceW = ctx.measureText(" ").width;

  lines.forEach((line, li) => {
    const lineWidth =
      line.reduce((sum, item) => sum + ctx.measureText(item.word).width, 0) +
      Math.max(0, line.length - 1) * spaceW;

    let cursorX = (width - lineWidth) / 2;
    const y = startY + li * lineHeight;

    if (settings.style === "subtitle-box") {
      const padX = fontSize * 0.42;
      const padY = fontSize * 0.2;
      ctx.fillStyle = "rgba(12, 13, 16, 0.86)";
      drawRoundedRect(
        ctx,
        cursorX - padX,
        y - lineHeight / 2 - padY * 0.35,
        lineWidth + padX * 2,
        lineHeight + padY * 0.25,
        fontSize * 0.22
      );
      ctx.fill();
    }

    line.forEach((item) => {
      const w = ctx.measureText(item.word).width;
      const isActive = item.index === activeWordIdx;
      const isPast = item.index < activeWordIdx;

      if (settings.style === "karaoke" && isActive) {
        const padX = fontSize * 0.14;
        ctx.fillStyle = settings.highlightColor;
        drawRoundedRect(
          ctx,
          cursorX - padX,
          y - fontSize * 0.56,
          w + padX * 2,
          fontSize * 1.12,
          fontSize * 0.18
        );
        ctx.fill();
        ctx.fillStyle = "#090a0d";
        ctx.fillText(item.word, cursorX, y);
      } else {
        if (settings.style === "bold-pop" || settings.style === "karaoke") {
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.max(4, fontSize * 0.16);
          ctx.strokeStyle = "rgba(0, 0, 0, 0.88)";
          ctx.strokeText(item.word, cursorX, y);
        } else {
          ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
          ctx.shadowBlur = fontSize * 0.28;
          ctx.shadowOffsetY = fontSize * 0.06;
        }

        if (settings.style === "bold-pop") {
          ctx.fillStyle = isActive ? settings.highlightColor : settings.primaryColor;
        } else if (settings.style === "karaoke") {
          ctx.fillStyle = isPast ? settings.primaryColor : "rgba(255,255,255,0.82)";
        } else {
          ctx.fillStyle = isActive && settings.style === "minimal"
            ? settings.highlightColor
            : settings.primaryColor;
        }
        ctx.fillText(item.word, cursorX, y);
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }

      cursorX += w + spaceW;
    });
  });

  ctx.restore();
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: ReelProject,
  timeSec: number,
  width: number,
  height: number,
  cache: MediaCache,
  includeCaptions = true
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0c0d10";
  ctx.fillRect(0, 0, width, height);

  const slice = findActiveScene(project, timeSec);
  if (!slice) return;

  const { scene, prevScene, localTime, progress } = slice;
  const presetMeta = FILTER_PRESETS.find((f) => f.key === project.filters.preset);

  // Apply color grading filter to visual layer
  ctx.save();
  ctx.filter = `brightness(${project.filters.brightness}%) contrast(${project.filters.contrast}%) saturate(${project.filters.saturation}%)${
    project.filters.preset === "noir" ? " grayscale(1)" : project.filters.preset === "vintage" ? " sepia(0.28)" : ""
  }`;

  const transDur = 0.42;
  const inTransition = Boolean(prevScene && localTime < transDur && scene.transition !== "cut");
  const tNorm = inTransition ? Math.min(1, localTime / transDur) : 1;

  if (inTransition && prevScene) {
    if (scene.transition === "fade") {
      drawSceneVisual(ctx, prevScene, 1, width, height, cache, 1);
      drawSceneVisual(ctx, scene, progress, width, height, cache, tNorm);
    } else if (scene.transition === "slide") {
      drawSceneVisual(ctx, prevScene, 1, width, height, cache, 1, -width * tNorm);
      drawSceneVisual(ctx, scene, progress, width, height, cache, 1, width * (1 - tNorm));
    } else if (scene.transition === "zoom") {
      drawSceneVisual(ctx, prevScene, 1, width, height, cache, 1 - tNorm, 0, 1 + tNorm * 0.2);
      drawSceneVisual(ctx, scene, progress, width, height, cache, tNorm, 0, 0.92 + tNorm * 0.08);
    } else if (scene.transition === "flash") {
      drawSceneVisual(ctx, scene, progress, width, height, cache, 1);
    }
  } else {
    drawSceneVisual(ctx, scene, progress, width, height, cache, 1);
  }
  ctx.restore();

  // Optional flash overlay for flash transition
  if (inTransition && scene.transition === "flash") {
    ctx.fillStyle = `rgba(255, 250, 235, ${(1 - tNorm) * 0.72})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Preset color tint overlay
  if (presetMeta?.tint) {
    ctx.fillStyle = presetMeta.tint;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle top/bottom editorial scrim for legibility
  const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.22);
  topScrim.addColorStop(0, "rgba(0,0,0,0.45)");
  topScrim.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, height * 0.22);

  // Vignette
  if (project.filters.vignette) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.32,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.74
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.52)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle film grain texture
  if (project.filters.grain) {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    const seed = Math.floor(timeSec * 12);
    for (let i = 0; i < 65; i++) {
      const gx = ((seed * 9301 + i * 49297) % 233280) / 233280;
      const gy = ((seed * 4391 + i * 19283) % 233280) / 233280;
      ctx.fillRect(gx * width, gy * height, 2, 2);
    }
    ctx.restore();
  }

  // Subtle chapter / overlay tag in top-left
  if (scene.overlayTag) {
    const scaleFactor = width / 720;
    const tagFontSize = Math.round(20 * scaleFactor);
    ctx.save();
    ctx.font = `600 ${tagFontSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = "rgba(244, 244, 245, 0.9)";
    ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
    ctx.shadowBlur = 8;
    ctx.fillText(scene.overlayTag, width * 0.06, height * 0.065);
    ctx.restore();
  }

  // Animated captions
  if (includeCaptions) {
    drawCaptions(ctx, scene.captionText, progress, project.captions, width, height);
  }

  // Bottom progress bar
  if (project.filters.showProgressBar) {
    const total = Math.max(0.1, getTotalDuration(project));
    const ratio = Math.max(0, Math.min(1, timeSec / total));
    const barH = Math.max(4, Math.round((width / 720) * 6));
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(0, height - barH, width, barH);
    ctx.fillStyle = project.captions.highlightColor || "#F59E0B";
    ctx.fillRect(0, height - barH, width * ratio, barH);
  }
}

export function renderThumbnail(
  ctx: CanvasRenderingContext2D,
  settings: ThumbnailSettings,
  width: number,
  height: number,
  cache: MediaCache
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0c0d10";
  ctx.fillRect(0, 0, width, height);

  let drawn = false;
  const imgUrl = settings.customImageUrl || getBackdropMeta(settings.backdropKey).src;
  if (imgUrl) {
    const img = getOrLoadImage(cache, imgUrl);
    if (img) {
      drawCoverSource(ctx, img, img.naturalWidth, img.naturalHeight, width, height, 1.04);
      drawn = true;
    }
  }

  if (!drawn) {
    const meta = getBackdropMeta(settings.backdropKey);
    const [c1, c2, c3] = meta.colors || ["#1c1008", "#78350f", "#090a0f"];
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.5, c2);
    grad.addColorStop(1, c3);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Contrast scrim based on dimStrength
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  if (settings.template === "editorial") {
    scrim.addColorStop(0, `rgba(0,0,0,${settings.dimStrength * 0.45})`);
    scrim.addColorStop(0.5, `rgba(0,0,0,${settings.dimStrength * 0.7})`);
    scrim.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, settings.dimStrength + 0.25)})`);
  } else {
    scrim.addColorStop(0, `rgba(0,0,0,${settings.dimStrength * 0.3})`);
    scrim.addColorStop(0.45, `rgba(0,0,0,${settings.dimStrength * 0.65})`);
    scrim.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, settings.dimStrength + 0.22)})`);
  }
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  const unit = Math.min(width, height) / 100;
  const fs = settings.fontScale;

  if (settings.template === "split-contrast") {
    ctx.fillStyle = settings.accentColor;
    ctx.fillRect(0, height - unit * 3, width, unit * 3);
  }

  const alignCenter = settings.template === "bold-creator" || settings.template === "minimal";
  const textX = alignCenter ? width / 2 : width * 0.08;
  ctx.textAlign = alignCenter ? "center" : "left";
  ctx.textBaseline = "middle";

  let baseY = settings.aspect === "9:16" ? height * 0.56 : height * 0.48;
  if (settings.template === "editorial") baseY = height * 0.68;

  // Badge label
  if (settings.badge.trim()) {
    const bSize = Math.round(unit * 3.4 * fs);
    ctx.font = `700 ${bSize}px "JetBrains Mono", monospace`;
    const label = settings.badge.trim().toUpperCase();
    const tw = ctx.measureText(label).width;
    const bx = alignCenter ? width / 2 - tw / 2 - unit * 2.2 : textX;
    const by = baseY - unit * 21 * fs;
    ctx.fillStyle = settings.accentColor;
    drawRoundedRect(ctx, bx, by - bSize * 0.72, tw + unit * 4.4, bSize * 1.48, unit * 1.2);
    ctx.fill();
    ctx.fillStyle = "#090a0d";
    ctx.textAlign = "center";
    ctx.fillText(label, bx + (tw + unit * 4.4) / 2, by + 1);
    ctx.textAlign = alignCenter ? "center" : "left";
  }

  // Main Headline
  const hSize = Math.round(unit * 9.5 * fs);
  ctx.font =
    settings.template === "editorial"
      ? `700 ${hSize}px Georgia, serif`
      : `800 ${hSize}px "Plus Jakarta Sans", system-ui, sans-serif`;

  const hWords = settings.headline.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const hLines = wrapWordsIntoLines(ctx, hWords, width * 0.84);
  const lineH = hSize * 1.06;
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = unit * 3;
  ctx.fillStyle = "#FFFFFF";

  hLines.slice(0, 3).forEach((line, i) => {
    const txt = line.map((l) => l.word).join(" ");
    ctx.fillText(txt, textX, baseY - unit * 7 * fs + i * lineH);
  });

  // Accent word highlight block
  if (settings.accentWord.trim()) {
    const aSize = Math.round(unit * 7.8 * fs);
    ctx.font = `800 ${aSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const accentY = baseY - unit * 7 * fs + hLines.slice(0, 3).length * lineH + unit * 2;
    const label = settings.accentWord.trim().toUpperCase();
    const tw = ctx.measureText(label).width;
    const ax = alignCenter ? width / 2 - tw / 2 - unit * 2.5 : textX;
    ctx.shadowColor = "transparent";
    ctx.fillStyle = settings.accentColor;
    drawRoundedRect(ctx, ax, accentY - aSize * 0.62, tw + unit * 5, aSize * 1.24, unit * 1.4);
    ctx.fill();
    ctx.fillStyle = "#090a0d";
    ctx.textAlign = "center";
    ctx.fillText(label, ax + (tw + unit * 5) / 2, accentY + 1);
    ctx.textAlign = alignCenter ? "center" : "left";

    if (settings.subtext.trim()) {
      const sSize = Math.round(unit * 3.6 * fs);
      ctx.font = `500 ${sSize}px "DM Sans", system-ui, sans-serif`;
      ctx.fillStyle = "rgba(244, 244, 245, 0.92)";
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = unit * 2;
      ctx.fillText(settings.subtext.trim(), textX, accentY + aSize * 1.2);
    }
  }

  ctx.shadowColor = "transparent";
}
