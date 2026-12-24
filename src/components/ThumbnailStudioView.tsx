import React, { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Loader2, Wand2 } from "lucide-react";
import { BACKDROP_LIBRARY } from "../lib/assets";
import { exportThumbnailPng } from "../lib/exportUtils";
import {
  createMediaCache,
  preloadImage,
  renderThumbnail,
} from "../lib/videoRenderer";
import {
  BackdropKey,
  ReelProject,
  ThumbnailIdea,
  ThumbnailSettings,
  ThumbnailTemplate,
} from "../types/studio";

interface ThumbnailStudioViewProps {
  project: ReelProject;
  onUpdateThumbnail: (patch: Partial<ThumbnailSettings>) => void;
}

const TEMPLATES: Array<{ key: ThumbnailTemplate; label: string }> = [
  { key: "bold-creator", label: "Bold Creator" },
  { key: "editorial", label: "Editorial" },
  { key: "split-contrast", label: "Split Accent" },
  { key: "minimal", label: "Clean Minimal" },
];

const ACCENT_SWATCHES = ["#F59E0B", "#EF4444", "#22C55E", "#38BDF8", "#F4F4F5"];

export const ThumbnailStudioView: React.FC<ThumbnailStudioViewProps> = ({
  project,
  onUpdateThumbnail,
}) => {
  const thumb = project.thumbnail;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cacheRef = useRef(createMediaCache());
  const fileRef = useRef<HTMLInputElement>(null);

  const [ideas, setIdeas] = useState<ThumbnailIdea[]>([]);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const width = thumb.aspect === "9:16" ? 540 : 960;
  const height = thumb.aspect === "9:16" ? 960 : 540;

  useEffect(() => {
    let active = true;
    const draw = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const meta = BACKDROP_LIBRARY.find((b) => b.key === thumb.backdropKey);
      const src = thumb.customImageUrl || meta?.src;
      if (src) {
        await preloadImage(cacheRef.current, src);
      }
      if (!active) return;
      renderThumbnail(ctx, thumb, width, height, cacheRef.current);
    };
    void draw();
    return () => {
      active = false;
    };
  }, [thumb, width, height]);

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUpdateThumbnail({ customImageUrl: url });
    e.target.value = "";
  };

  const handleSuggestTitles = async () => {
    setLoadingIdeas(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/thumbnail-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: `${project.title} — ${project.hook}`,
          language: project.language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate ideas.");
      setIdeas(Array.isArray(data.ideas) ? data.ideas : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch suggestions.");
    } finally {
      setLoadingIdeas(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await exportThumbnailPng(thumb, project.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="studio-scroll h-full overflow-y-auto bg-[#0c0d10]">
      <div className="mx-auto max-w-6xl px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Live Canvas Preview */}
        <div className="lg:col-span-7 flex flex-col items-center gap-4 rounded-xl border border-[#232631] bg-[#13151b] p-6">
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Live cover preview · {thumb.aspect === "9:16" ? "1080 × 1920 PNG" : "1920 × 1080 PNG"}
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
              {(["9:16", "16:9"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => onUpdateThumbnail({ aspect: a })}
                  className={`rounded px-2.5 py-1 font-mono text-[11px] tabular-nums ${
                    thumb.aspect === a
                      ? "bg-[#232631] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div className="flex w-full items-center justify-center py-2">
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              className={`rounded-lg border border-[#2a2e3a] shadow-2xl ${
                thumb.aspect === "9:16" ? "max-h-[540px] w-auto" : "w-full max-w-[600px] h-auto"
              }`}
            />
          </div>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 transition-colors"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Download HD Thumbnail PNG</span>
          </button>
        </div>

        {/* Controls */}
        <div className="lg:col-span-5 rounded-xl border border-[#232631] bg-[#13151b] p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-zinc-100">Thumbnail Studio</h2>
            <button
              type="button"
              disabled={loadingIdeas}
              onClick={handleSuggestTitles}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {loadingIdeas ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>AI Titles</span>
            </button>
          </div>

          {error && (
            <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          {ideas.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-400">Pick an AI suggestion</span>
              <div className="grid grid-cols-1 gap-2">
                {ideas.map((idea, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      onUpdateThumbnail({
                        headline: idea.headline,
                        accentWord: idea.accentWord,
                        subtext: idea.subtext,
                        badge: idea.badge,
                        template: idea.template || "bold-creator",
                        accentColor: idea.accentColor || thumb.accentColor,
                      })
                    }
                    className="rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-left hover:border-amber-500/60 transition-colors"
                  >
                    <div className="text-xs font-bold text-zinc-100">
                      {idea.headline} · <span className="text-amber-400">{idea.accentWord}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">{idea.subtext}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-300">Headline</span>
              <input
                type="text"
                value={thumb.headline}
                onChange={(e) => onUpdateThumbnail({ headline: e.target.value })}
                className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-300">Highlight phrase</span>
              <input
                type="text"
                value={thumb.accentWord}
                onChange={(e) => onUpdateThumbnail({ accentWord: e.target.value })}
                className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-300">Subtext</span>
              <input
                type="text"
                value={thumb.subtext}
                onChange={(e) => onUpdateThumbnail({ subtext: e.target.value })}
                className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-300">Top label</span>
              <input
                type="text"
                value={thumb.badge}
                onChange={(e) => onUpdateThumbnail({ badge: e.target.value })}
                className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-2 border-t border-[#232631] pt-4">
            <span className="text-xs font-medium text-zinc-300">Layout template</span>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onUpdateThumbnail({ template: t.key })}
                  className={`rounded-md border px-3 py-2 text-xs font-medium ${
                    thumb.template === t.key
                      ? "border-amber-500 bg-[#1a1d26] text-zinc-100"
                      : "border-[#232631] bg-[#0c0d10] text-zinc-300 hover:border-zinc-600"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-[#232631] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">Background</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Upload photo</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUploadImage}
              />
            </div>

            <div className="grid grid-cols-5 gap-2">
              {BACKDROP_LIBRARY.slice(0, 5).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    onUpdateThumbnail({
                      backdropKey: item.key as BackdropKey,
                      customImageUrl: undefined,
                    })
                  }
                  className={`overflow-hidden rounded border aspect-[9/12] ${
                    !thumb.customImageUrl && thumb.backdropKey === item.key
                      ? "border-amber-500 ring-1 ring-amber-500"
                      : "border-[#2a2e3a]"
                  }`}
                >
                  {item.src && (
                    <img
                      src={item.src}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#232631] pt-4">
            <span className="text-xs font-medium text-zinc-300">Accent color</span>
            <div className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateThumbnail({ accentColor: c })}
                  style={{ backgroundColor: c }}
                  className={`h-6 w-6 rounded-full border ${
                    thumb.accentColor === c ? "border-white scale-110" : "border-transparent"
                  }`}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-[#232631] pt-4">
            <label className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Scrim dim</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {Math.round(thumb.dimStrength * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.85}
                step={0.05}
                value={thumb.dimStrength}
                onChange={(e) => onUpdateThumbnail({ dimStrength: Number(e.target.value) })}
                className="studio-range w-full"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Text scale</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {Math.round(thumb.fontScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.3}
                step={0.05}
                value={thumb.fontScale}
                onChange={(e) => onUpdateThumbnail({ fontScale: Number(e.target.value) })}
                className="studio-range w-full"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
