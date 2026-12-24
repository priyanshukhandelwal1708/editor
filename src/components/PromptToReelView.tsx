import React, { useState } from "react";
import { ArrowRight, Loader2, Wand2 } from "lucide-react";
import {
  FILTER_PRESETS,
  PROMPT_STARTERS,
  getBackdropMeta,
  makeId,
} from "../lib/assets";
import {
  AspectRatio,
  BackdropKey,
  CameraMotion,
  CaptionStyle,
  FilterPreset,
  MusicMood,
  ReelProject,
  SceneItem,
  TransitionType,
} from "../types/studio";

interface PromptToReelViewProps {
  currentProject: ReelProject;
  onCreateProject: (project: ReelProject) => void;
}

const STYLES = [
  { key: "viral-hook", label: "Viral Hook" },
  { key: "cinematic-story", label: "Cinematic Story" },
  { key: "educational-list", label: "Educational List" },
  { key: "motivation", label: "Motivation" },
  { key: "product-showcase", label: "Product Showcase" },
  { key: "relatable", label: "Relatable" },
];

export const PromptToReelView: React.FC<PromptToReelViewProps> = ({
  currentProject,
  onCreateProject,
}) => {
  const [prompt, setPrompt] = useState("");
  const [language, setLanguage] = useState<"hinglish" | "hindi" | "english">("hinglish");
  const [style, setStyle] = useState("viral-hook");
  const [duration, setDuration] = useState(30);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<ReelProject | null>(null);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prompt.trim()) {
      setError("Describe the reel you want to create.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/generate-reel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          language,
          style,
          duration,
          aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not generate reel plan.");
      }

      const raw = data.reel || {};
      const scenes: SceneItem[] = (Array.isArray(raw.scenes) ? raw.scenes : []).map(
        (s: Record<string, unknown>, idx: number) => ({
          id: makeId(`sc${idx + 1}`),
          label: typeof s.label === "string" && s.label.trim() ? s.label : `Scene ${idx + 1}`,
          captionText:
            typeof s.captionText === "string" && s.captionText.trim()
              ? s.captionText
              : String(s.voiceover || ""),
          voiceover:
            typeof s.voiceover === "string" && s.voiceover.trim()
              ? s.voiceover
              : String(s.captionText || ""),
          duration: Math.max(2, Math.min(12, Number(s.duration) || 4.5)),
          backdropKey: (s.backdropKey || "creator-studio") as BackdropKey,
          motion: (s.motion || "zoom-in") as CameraMotion,
          transition: (s.transition || "fade") as TransitionType,
          overlayTag: typeof s.overlayTag === "string" ? s.overlayTag : undefined,
        })
      );

      if (scenes.length === 0) {
        throw new Error("AI did not return any scenes. Please try a clearer prompt.");
      }

      const presetKey = (raw.filterPreset || "cinematic") as FilterPreset;
      const presetObj =
        FILTER_PRESETS.find((f) => f.key === presetKey) || FILTER_PRESETS[1];

      const newProject: ReelProject = {
        ...currentProject,
        id: makeId("proj"),
        title: typeof raw.title === "string" && raw.title.trim() ? raw.title : "Untitled AI Reel",
        hook: typeof raw.hook === "string" ? raw.hook : scenes[0].captionText,
        socialCaption: typeof raw.socialCaption === "string" ? raw.socialCaption : "",
        hashtags: Array.isArray(raw.hashtags)
          ? raw.hashtags.filter((h: unknown): h is string => typeof h === "string")
          : ["#reels", "#viral"],
        aspectRatio,
        language,
        scenes,
        captions: {
          ...currentProject.captions,
          enabled: true,
          style: (raw.captionStyle || "karaoke") as CaptionStyle,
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
          musicMood: (raw.musicMood || "cinematic") as MusicMood,
          customMusicUrl: undefined,
          customMusicName: undefined,
          voiceoverUrl: undefined,
        },
        thumbnail: {
          ...currentProject.thumbnail,
          headline:
            typeof raw.thumbnailHeadline === "string" && raw.thumbnailHeadline.trim()
              ? raw.thumbnailHeadline
              : String(raw.title || "WATCH THIS").slice(0, 26),
          accentWord:
            typeof raw.thumbnailAccent === "string" ? raw.thumbnailAccent : "MUST WATCH",
          subtext: typeof raw.thumbnailSubtext === "string" ? raw.thumbnailSubtext : "",
          backdropKey: scenes[0].backdropKey,
          aspect: aspectRatio === "16:9" ? "16:9" : "9:16",
        },
        updatedAt: new Date().toISOString(),
      };

      setGenerated(newProject);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate reel.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="studio-scroll h-full overflow-y-auto bg-[#0c0d10]">
      <div className="mx-auto max-w-6xl px-6 py-10 space-y-10">
        <div className="max-w-2xl space-y-2.5">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-100 text-balance">
            Create a complete reel from one prompt
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Write your idea in English, Hindi, or Hinglish. The studio builds every scene,
            hook, caption, voiceover script, background beat, filter grade, and cover thumbnail
            ready to edit and export for free.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Prompt builder form */}
          <form
            onSubmit={handleGenerate}
            className="lg:col-span-7 rounded-xl border border-[#232631] bg-[#13151b] p-6 space-y-6"
          >
            <label className="block space-y-2">
              <span className="text-xs font-semibold text-zinc-200">Describe your video</span>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Example: Morning discipline routine for students in Hinglish with fast cuts, strong hook, and motivating music..."
                className="w-full rounded-lg border border-[#2a2e3a] bg-[#0c0d10] px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none resize-none"
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-400">Quick ideas</span>
              <div className="flex flex-wrap gap-2">
                {PROMPT_STARTERS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setPrompt(idea)}
                    className="rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-1.5 text-xs text-zinc-300 hover:border-amber-500/60 hover:text-zinc-100 text-left transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#232631] pt-5">
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Language</span>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
                  {(["hinglish", "hindi", "english"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={`rounded py-1.5 text-[11px] font-medium capitalize transition-colors ${
                        language === lang
                          ? "bg-[#232631] text-zinc-100"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Duration</span>
                <div className="grid grid-cols-4 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
                  {[15, 30, 45, 60].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDuration(d)}
                      className={`rounded py-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                        duration === d
                          ? "bg-[#232631] text-zinc-100"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {d}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">Format</span>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
                  {(["9:16", "1:1", "16:9"] as AspectRatio[]).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => setAspectRatio(ar)}
                      className={`rounded py-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                        aspectRatio === ar
                          ? "bg-[#232631] text-zinc-100"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-300">Video style</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STYLES.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStyle(st.key)}
                    className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                      style === st.key
                        ? "border-amber-500 bg-amber-500/12 text-amber-200"
                        : "border-[#232631] bg-[#0c0d10] text-zinc-300 hover:border-zinc-600"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 transition-colors"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              <span>{loading ? "Building your AI reel..." : "Generate AI Reel"}</span>
            </button>
          </form>

          {/* Preview result panel */}
          <div className="lg:col-span-5 rounded-xl border border-[#232631] bg-[#13151b] p-6 space-y-5">
            {!generated ? (
              <div className="flex flex-col justify-center space-y-3 py-10 text-left">
                <h2 className="text-base font-semibold text-zinc-100">
                  What gets generated
                </h2>
                <ul className="space-y-2.5 text-sm text-zinc-400">
                  <li>Opening hook and full scene-by-scene storyboard</li>
                  <li>Synced on-screen captions and narration script</li>
                  <li>Cinematic camera motion, transitions, and color preset</li>
                  <li>Matching copyright-free background music beat</li>
                  <li>Post caption, hashtags, and editable cover thumbnail</li>
                </ul>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>{generated.aspectRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span>{generated.scenes.length} scenes</span>
                    <span aria-hidden="true">·</span>
                    <span>{generated.audio.musicMood} music</span>
                  </div>
                  <h2 className="text-xl font-bold text-zinc-100">{generated.title}</h2>
                  <p className="text-xs text-zinc-400">{generated.hook}</p>
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto studio-scroll pr-1">
                  {generated.scenes.map((sc, idx) => {
                    const meta = getBackdropMeta(sc.backdropKey);
                    return (
                      <div
                        key={sc.id}
                        className="flex items-start gap-3 border-b border-[#232631] pb-3 last:border-b-0"
                      >
                        <div className="h-14 w-10 shrink-0 overflow-hidden rounded border border-[#2a2e3a] bg-[#0c0d10]">
                          {meta.src ? (
                            <img
                              src={meta.src}
                              alt={sc.label}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div
                              className="h-full w-full"
                              style={{
                                background: `linear-gradient(135deg, ${meta.colors?.[0]}, ${meta.colors?.[1]})`,
                              }}
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-200">
                              {idx + 1}. {sc.label}
                            </span>
                            <span className="font-mono tabular-nums text-zinc-400">
                              {sc.duration.toFixed(1)}s
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 mt-1 line-clamp-2">
                            {sc.captionText}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onCreateProject(generated)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
                >
                  <span>Open in Video Editor</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
