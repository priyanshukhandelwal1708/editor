import React, { useRef, useState } from "react";
import { ArrowRight, ExternalLink, Film, Link2, Loader2, Upload } from "lucide-react";
import { FILTER_PRESETS, makeId } from "../lib/assets";
import {
  BackdropKey,
  CameraMotion,
  CaptionStyle,
  ClipCandidate,
  FilterPreset,
  MusicMood,
  ReelProject,
  SceneItem,
  TransitionType,
} from "../types/studio";

interface LinkClipperViewProps {
  currentProject: ReelProject;
  onLoadProject: (project: ReelProject) => void;
}

export const LinkClipperView: React.FC<LinkClipperViewProps> = ({
  currentProject,
  onLoadProject,
}) => {
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [language, setLanguage] = useState<"hinglish" | "hindi" | "english">("hinglish");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceSummary, setSourceSummary] = useState("");
  const [clips, setClips] = useState<ClipCandidate[]>([]);
  const [sources, setSources] = useState<Array<{ url: string; title?: string }>>([]);

  // Local video upload & trim converter
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState("");
  const [videoDuration, setVideoDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(15);
  const [uploadHook, setUploadHook] = useState("");

  const handleAnalyzeLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() && !notes.trim()) {
      setError("Paste a video URL or describe the long video topic/transcript.");
      return;
    }

    setLoading(true);
    setError(null);
    setClips([]);
    try {
      const res = await fetch("/api/ai/clip-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          notes: notes.trim(),
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not analyze link.");
      }

      const raw = data.result || {};
      setSourceTitle(typeof raw.sourceTitle === "string" ? raw.sourceTitle : "Source Video");
      setSourceSummary(typeof raw.sourceSummary === "string" ? raw.sourceSummary : "");
      setSources(Array.isArray(data.sources) ? data.sources : []);

      const parsedClips: ClipCandidate[] = (Array.isArray(raw.clips) ? raw.clips : []).map(
        (c: Record<string, unknown>, idx: number) => ({
          id: makeId(`clip${idx + 1}`),
          title: typeof c.title === "string" ? c.title : `Viral Clip ${idx + 1}`,
          startTime: typeof c.startTime === "string" ? c.startTime : "00:00",
          endTime: typeof c.endTime === "string" ? c.endTime : "00:30",
          duration: Math.max(10, Math.min(60, Number(c.duration) || 30)),
          angle: typeof c.angle === "string" ? c.angle : "Hook",
          hook: typeof c.hook === "string" ? c.hook : "",
          whyItWorks: typeof c.whyItWorks === "string" ? c.whyItWorks : "",
          socialCaption: typeof c.socialCaption === "string" ? c.socialCaption : "",
          hashtags: Array.isArray(c.hashtags)
            ? c.hashtags.filter((h: unknown): h is string => typeof h === "string")
            : ["#reels", "#viral"],
          musicMood: (c.musicMood || "upbeat") as MusicMood,
          filterPreset: (c.filterPreset || "cinematic") as FilterPreset,
          captionStyle: (c.captionStyle || "karaoke") as CaptionStyle,
          scenes: (Array.isArray(c.scenes) ? c.scenes : []).map(
            (s: Record<string, unknown>, si: number) => ({
              id: makeId(`cs${idx}_${si}`),
              label: typeof s.label === "string" ? s.label : `Beat ${si + 1}`,
              captionText: typeof s.captionText === "string" ? s.captionText : "",
              voiceover: typeof s.voiceover === "string" ? s.voiceover : "",
              duration: Math.max(2, Math.min(12, Number(s.duration) || 4.5)),
              backdropKey: (s.backdropKey || "creator-studio") as BackdropKey,
              motion: (s.motion || "zoom-in") as CameraMotion,
              transition: (s.transition || "fade") as TransitionType,
              overlayTag: typeof s.overlayTag === "string" ? s.overlayTag : undefined,
            })
          ),
        })
      );

      setClips(parsedClips);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract viral clips.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenClip = (clip: ClipCandidate) => {
    const presetObj =
      FILTER_PRESETS.find((f) => f.key === clip.filterPreset) || FILTER_PRESETS[1];
    const scenes: SceneItem[] =
      clip.scenes.length > 0
        ? clip.scenes
        : [
            {
              id: makeId("sc"),
              label: "Hook",
              captionText: clip.hook || clip.title,
              voiceover: clip.hook || clip.title,
              duration: Math.min(10, Math.max(4, clip.duration / 2)),
              backdropKey: "creator-studio",
              motion: "punch",
              transition: "fade",
              overlayTag: clip.angle,
            },
          ];

    const project: ReelProject = {
      ...currentProject,
      id: makeId("clip_proj"),
      title: clip.title,
      hook: clip.hook,
      socialCaption: clip.socialCaption,
      hashtags: clip.hashtags,
      aspectRatio: "9:16",
      language,
      scenes,
      captions: {
        ...currentProject.captions,
        enabled: true,
        style: clip.captionStyle,
      },
      filters: {
        ...currentProject.filters,
        preset: presetObj.key,
        brightness: presetObj.brightness,
        contrast: presetObj.contrast,
        saturation: presetObj.saturation,
      },
      audio: {
        ...currentProject.audio,
        musicMood: clip.musicMood,
        voiceoverUrl: undefined,
      },
      thumbnail: {
        ...currentProject.thumbnail,
        headline: clip.title.slice(0, 28),
        accentWord: clip.angle,
        subtext: clip.hook.slice(0, 60),
        backdropKey: scenes[0].backdropKey,
        aspect: "9:16",
      },
      updatedAt: new Date().toISOString(),
    };
    onLoadProject(project);
  };

  const handleVideoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setUploadedUrl(objectUrl);
    setUploadedName(file.name);
    setTrimStart(0);
    setTrimEnd(15);
    e.target.value = "";
  };

  const handleConvertUploadedVideo = () => {
    if (!uploadedUrl) return;
    const segDur = Math.max(2, Math.min(30, trimEnd - trimStart));
    const project: ReelProject = {
      ...currentProject,
      id: makeId("upload_reel"),
      title: uploadedName.replace(/\.[^.]+$/, "") || "Uploaded Reel",
      hook: uploadHook.trim() || "Watch until the end",
      aspectRatio: "9:16",
      scenes: [
        {
          id: makeId("vid"),
          label: "Clipped Video",
          captionText: uploadHook.trim() || "Edit your viral caption here",
          voiceover: uploadHook.trim(),
          duration: segDur,
          backdropKey: "creator-studio",
          motion: "zoom-in",
          transition: "cut",
          customMediaType: "video",
          customMediaUrl: uploadedUrl,
          customMediaName: uploadedName,
          videoTrimStart: trimStart,
          videoTrimEnd: trimEnd,
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    onLoadProject(project);
  };

  return (
    <div className="studio-scroll h-full overflow-y-auto bg-[#0c0d10]">
      <div className="mx-auto max-w-6xl px-6 py-10 space-y-10">
        <div className="max-w-2xl space-y-2.5">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-100 text-balance">
            Turn long videos into viral 9:16 reels
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Paste a YouTube, podcast, or article link to extract 4 ready-to-edit viral clip
            plans, or upload your own MP4/WebM video to trim, caption, and reframe directly in
            the browser.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Link analyzer */}
          <form
            onSubmit={handleAnalyzeLink}
            className="lg:col-span-7 rounded-xl border border-[#232631] bg-[#13151b] p-6 space-y-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Link2 className="h-4 w-4 text-amber-400" />
              <span>Analyze video link</span>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Long video or page URL</span>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full rounded-lg border border-[#2a2e3a] bg-[#0c0d10] px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">
                Optional transcript, topic, or clip instructions
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Paste transcript excerpts or tell the AI what moments to highlight..."
                className="w-full rounded-lg border border-[#2a2e3a] bg-[#0c0d10] px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
                {(["hinglish", "hindi", "english"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`rounded px-3 py-1.5 text-xs font-medium capitalize ${
                      language === lang
                        ? "bg-[#232631] text-zinc-100"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                <span>{loading ? "Extracting clips..." : "Find Viral Clips"}</span>
              </button>
            </div>

            {error && (
              <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}
          </form>

          {/* Local video file converter */}
          <div className="lg:col-span-5 rounded-xl border border-[#232631] bg-[#13151b] p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Film className="h-4 w-4 text-amber-400" />
              <span>Convert your own video file</span>
            </div>

            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#343949] bg-[#0c0d10] px-4 py-6 text-center hover:border-amber-500/60 transition-colors"
            >
              <Upload className="h-5 w-5 text-zinc-400" />
              <span className="text-xs font-medium text-zinc-200">
                {uploadedName || "Choose MP4, WebM, or MOV file"}
              </span>
              <span className="text-[11px] text-zinc-500">
                Stays 100% inside your browser
              </span>
            </button>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={handleVideoFileSelect}
            />

            {uploadedUrl && (
              <div className="space-y-3">
                <video
                  src={uploadedUrl}
                  controls
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration || 30;
                    setVideoDuration(dur);
                    setTrimEnd(Math.min(dur, 15));
                  }}
                  className="max-h-44 w-full rounded-md bg-black"
                />
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Start (sec)</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, trimEnd - 1)}
                      value={trimStart}
                      onChange={(e) => setTrimStart(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-1.5 font-mono tabular-nums text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">
                      End (max {Math.round(videoDuration || 60)}s)
                    </span>
                    <input
                      type="number"
                      min={trimStart + 1}
                      max={Math.max(trimStart + 1, Math.round(videoDuration || 60))}
                      value={trimEnd}
                      onChange={(e) => setTrimEnd(Math.max(trimStart + 1, Number(e.target.value)))}
                      className="w-full rounded border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-1.5 font-mono tabular-nums text-zinc-100"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={uploadHook}
                  onChange={(e) => setUploadHook(e.target.value)}
                  placeholder="Opening caption overlay..."
                  className="w-full rounded border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500"
                />
                <button
                  type="button"
                  onClick={handleConvertUploadedVideo}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
                >
                  <span>Crop to 9:16 & Edit in Studio</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Extracted viral clips */}
        {clips.length > 0 && (
          <div className="space-y-5 border-t border-[#232631] pt-8">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-zinc-100">{sourceTitle}</h2>
              {sourceSummary && (
                <p className="text-sm text-zinc-400 max-w-3xl">{sourceSummary}</p>
              )}
              {sources.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {sources.slice(0, 4).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300"
                    >
                      <span className="truncate max-w-[200px]">
                        {src.title || src.url}
                      </span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {clips.map((clip) => (
                <article
                  key={clip.id}
                  className="flex flex-col justify-between rounded-xl border border-[#232631] bg-[#13151b] p-5 space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums">
                      <span>
                        {clip.startTime} – {clip.endTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.duration}s</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans text-zinc-300">{clip.angle}</span>
                    </div>
                    <h3 className="text-base font-bold text-zinc-100">{clip.title}</h3>
                    <p className="text-sm text-zinc-300">“{clip.hook}”</p>
                    <p className="text-xs text-zinc-400">{clip.whyItWorks}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#232631] pt-3">
                    <span className="text-xs text-zinc-500">
                      {clip.scenes.length} scenes · {clip.musicMood}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenClip(clip)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Open in Editor</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
