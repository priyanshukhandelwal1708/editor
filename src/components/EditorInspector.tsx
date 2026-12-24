import React, { useRef, useState } from "react";
import {
  AudioLines,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Music,
  SlidersHorizontal,
  Subtitles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  BACKDROP_LIBRARY,
  CAPTION_STYLES,
  FILTER_PRESETS,
  MUSIC_TRACKS,
} from "../lib/assets";
import { speakWithBrowserTTS, stopBrowserTTS } from "../lib/audioEngine";
import { downloadBlob, generateSrt, slugify } from "../lib/exportUtils";
import {
  BackdropKey,
  CameraMotion,
  CaptionPosition,
  InspectorTab,
  ReelProject,
  SceneItem,
  TransitionType,
} from "../types/studio";

interface EditorInspectorProps {
  project: ReelProject;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  selectedSceneIndex: number;
  onUpdateProject: (updater: (prev: ReelProject) => ReelProject) => void;
  onUpdateScene: (index: number, patch: Partial<SceneItem>) => void;
}

const MOTIONS: Array<{ key: CameraMotion; label: string }> = [
  { key: "zoom-in", label: "Zoom In" },
  { key: "zoom-out", label: "Zoom Out" },
  { key: "pan-left", label: "Pan Left" },
  { key: "pan-right", label: "Pan Right" },
  { key: "punch", label: "Punch In" },
];

const TRANSITIONS: Array<{ key: TransitionType; label: string }> = [
  { key: "fade", label: "Fade" },
  { key: "slide", label: "Slide" },
  { key: "zoom", label: "Zoom" },
  { key: "flash", label: "Flash" },
  { key: "cut", label: "Hard Cut" },
];

const VOICES: Array<{ key: "Puck" | "Kore" | "Charon" | "Fenrir" | "Zephyr"; label: string }> = [
  { key: "Puck", label: "Puck · Creator" },
  { key: "Kore", label: "Kore · Crisp" },
  { key: "Charon", label: "Charon · Deep" },
  { key: "Fenrir", label: "Fenrir · Bold" },
  { key: "Zephyr", label: "Zephyr · Warm" },
];

export const EditorInspector: React.FC<EditorInspectorProps> = ({
  project,
  activeTab,
  onTabChange,
  selectedSceneIndex,
  onUpdateProject,
  onUpdateScene,
}) => {
  const scene = project.scenes[selectedSceneIndex] || project.scenes[0];
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);
  const voInputRef = useRef<HTMLInputElement>(null);

  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsMessage, setTtsMessage] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const handleSceneMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !scene) return;
    const isVideo = file.type.startsWith("video/");
    const url = URL.createObjectURL(file);
    onUpdateScene(selectedSceneIndex, {
      customMediaType: isVideo ? "video" : "image",
      customMediaUrl: url,
      customMediaName: file.name,
    });
    e.target.value = "";
  };

  const handleMusicUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUpdateProject((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        customMusicUrl: url,
        customMusicName: file.name,
      },
    }));
    e.target.value = "";
  };

  const handleVoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUpdateProject((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        voiceoverEnabled: true,
        voiceoverUrl: url,
        voiceoverSource: "upload",
      },
    }));
    setTtsMessage("Custom voiceover attached and synced for export.");
    setTtsError(null);
    e.target.value = "";
  };

  const handleGenerateGeminiVoiceover = async () => {
    const script = project.scenes
      .map((s) => s.voiceover.trim() || s.captionText.trim())
      .filter(Boolean)
      .join(" ");

    if (!script) {
      setTtsError("Add voiceover or caption text to your scenes first.");
      return;
    }

    setTtsLoading(true);
    setTtsError(null);
    setTtsMessage(null);
    try {
      const langCode =
        project.language === "hindi"
          ? "hi-IN"
          : project.language === "hinglish"
            ? "en-IN"
            : "en-US";
      const res = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: script,
          voice: project.audio.voiceName,
          language: langCode,
          style: "Engaging, natural short-form reel narrator",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Voiceover generation failed.");
      }
      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
      const url = URL.createObjectURL(blob);

      onUpdateProject((prev) => ({
        ...prev,
        audio: {
          ...prev.audio,
          voiceoverEnabled: true,
          voiceoverUrl: url,
          voiceoverSource: "gemini",
        },
      }));
      setTtsMessage("AI voiceover ready. Included in preview and video export.");
    } catch (err) {
      setTtsError(
        err instanceof Error ? err.message : "Could not generate AI voiceover."
      );
    } finally {
      setTtsLoading(false);
    }
  };

  const handlePreviewBrowserTTS = () => {
    const text =
      scene?.voiceover ||
      scene?.captionText ||
      project.scenes.map((s) => s.voiceover).join(" ");
    stopBrowserTTS();
    speakWithBrowserTTS(text, project.language, project.audio.voiceoverVolume);
  };

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode }> = [
    { id: "scenes", label: "Scene", icon: <Film className="h-3.5 w-3.5" /> },
    { id: "captions", label: "Captions", icon: <Subtitles className="h-3.5 w-3.5" /> },
    { id: "audio", label: "Audio", icon: <Music className="h-3.5 w-3.5" /> },
    { id: "filters", label: "Color", icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
  ];

  return (
    <aside className="flex h-full flex-col border-r border-[#232631] bg-[#13151b]">
      {/* Tab selector */}
      <div className="grid grid-cols-4 border-b border-[#232631]">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                active
                  ? "border-amber-500 text-zinc-100 bg-[#181b23]"
                  : "border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-[#161920]"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="studio-scroll flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === "scenes" && scene && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                Editing scene {selectedSceneIndex + 1} of {project.scenes.length}
              </span>
              <span className="font-mono text-xs tabular-nums text-zinc-300">
                {scene.duration.toFixed(1)}s
              </span>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Scene label</span>
                <input
                  type="text"
                  value={scene.label}
                  onChange={(e) => onUpdateScene(selectedSceneIndex, { label: e.target.value })}
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">On-screen caption</span>
                <textarea
                  rows={2}
                  value={scene.captionText}
                  onChange={(e) =>
                    onUpdateScene(selectedSceneIndex, { captionText: e.target.value })
                  }
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none resize-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Voiceover script</span>
                <textarea
                  rows={2}
                  value={scene.voiceover}
                  onChange={(e) =>
                    onUpdateScene(selectedSceneIndex, { voiceover: e.target.value })
                  }
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none resize-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Corner label (optional)</span>
                <input
                  type="text"
                  value={scene.overlayTag || ""}
                  placeholder="e.g. 01 · Hook"
                  onChange={(e) =>
                    onUpdateScene(selectedSceneIndex, { overlayTag: e.target.value })
                  }
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="space-y-2 border-t border-[#232631] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Duration</span>
                <span className="font-mono text-xs tabular-nums text-amber-400">
                  {scene.duration.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={scene.duration}
                onChange={(e) =>
                  onUpdateScene(selectedSceneIndex, { duration: Number(e.target.value) })
                }
                className="studio-range w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#232631] pt-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Camera motion</span>
                <select
                  value={scene.motion}
                  onChange={(e) =>
                    onUpdateScene(selectedSceneIndex, {
                      motion: e.target.value as CameraMotion,
                    })
                  }
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  {MOTIONS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Transition</span>
                <select
                  value={scene.transition}
                  onChange={(e) =>
                    onUpdateScene(selectedSceneIndex, {
                      transition: e.target.value as TransitionType,
                    })
                  }
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  {TRANSITIONS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-2.5 border-t border-[#232631] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Scene visual</span>
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload</span>
                </button>
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={handleSceneMediaUpload}
                />
              </div>

              {scene.customMediaUrl && (
                <div className="flex items-center justify-between rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs">
                  <span className="truncate text-zinc-200 max-w-[160px]">
                    {scene.customMediaName || "Custom media"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScene(selectedSceneIndex, {
                        customMediaUrl: undefined,
                        customMediaType: undefined,
                        customMediaName: undefined,
                      })
                    }
                    className="text-zinc-400 hover:text-rose-400 shrink-0"
                    title="Remove uploaded media"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {BACKDROP_LIBRARY.map((item) => {
                  const selected = !scene.customMediaUrl && scene.backdropKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        onUpdateScene(selectedSceneIndex, {
                          backdropKey: item.key as BackdropKey,
                          customMediaUrl: undefined,
                          customMediaType: undefined,
                          customMediaName: undefined,
                        })
                      }
                      className={`group relative overflow-hidden rounded-md border aspect-[9/14] text-left transition-colors ${
                        selected
                          ? "border-amber-500 ring-1 ring-amber-500"
                          : "border-[#2a2e3a] hover:border-zinc-500"
                      }`}
                    >
                      {item.kind === "image" && item.src ? (
                        <img
                          src={item.src}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="h-full w-full"
                          style={{
                            background: `linear-gradient(160deg, ${item.colors?.[0]}, ${item.colors?.[1]}, ${item.colors?.[2]})`,
                          }}
                        />
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1.5 py-1">
                        <span className="block truncate text-[10px] font-medium text-zinc-100">
                          {item.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === "captions" && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">Animated captions</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    captions: { ...prev.captions, enabled: !prev.captions.enabled },
                  }))
                }
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  project.captions.enabled
                    ? "bg-amber-500 text-zinc-950"
                    : "bg-[#232631] text-zinc-300 hover:bg-[#2c303e]"
                }`}
              >
                {project.captions.enabled ? "Enabled" : "Disabled"}
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-300">Caption style</span>
              <div className="space-y-2">
                {CAPTION_STYLES.map((st) => {
                  const active = project.captions.style === st.key;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          captions: { ...prev.captions, style: st.key },
                        }))
                      }
                      className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "border-amber-500 bg-[#1a1d26] text-zinc-100"
                          : "border-[#232631] bg-[#0c0d10] text-zinc-300 hover:border-zinc-600"
                      }`}
                    >
                      <span className="text-xs font-semibold">{st.label}</span>
                      <span className="text-[11px] text-zinc-400">{st.sample}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#232631] pt-4">
              <span className="text-xs font-medium text-zinc-300">Vertical position</span>
              <div className="grid grid-cols-3 gap-1 rounded-md bg-[#0c0d10] p-1 border border-[#232631]">
                {(["top", "center", "bottom"] as CaptionPosition[]).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        captions: { ...prev.captions, position: pos },
                      }))
                    }
                    className={`rounded py-1.5 text-xs font-medium capitalize transition-colors ${
                      project.captions.position === pos
                        ? "bg-[#232631] text-zinc-100"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#232631] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Font size</span>
                <span className="font-mono text-xs tabular-nums text-zinc-300">
                  {project.captions.fontSize}px
                </span>
              </div>
              <input
                type="range"
                min={32}
                max={78}
                step={2}
                value={project.captions.fontSize}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    captions: { ...prev.captions, fontSize: Number(e.target.value) },
                  }))
                }
                className="studio-range w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#232631] pt-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Text color</span>
                <input
                  type="color"
                  value={project.captions.primaryColor}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      captions: { ...prev.captions, primaryColor: e.target.value },
                    }))
                  }
                  className="h-9 w-full cursor-pointer rounded-md border border-[#2a2e3a] bg-[#0c0d10] p-1"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Highlight color</span>
                <input
                  type="color"
                  value={project.captions.highlightColor}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      captions: { ...prev.captions, highlightColor: e.target.value },
                    }))
                  }
                  className="h-9 w-full cursor-pointer rounded-md border border-[#2a2e3a] bg-[#0c0d10] p-1"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  new Blob([generateSrt(project)], { type: "text/plain;charset=utf-8" }),
                  `${slugify(project.title)}.srt`
                )
              }
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download SRT Captions</span>
            </button>
          </>
        )}

        {activeTab === "audio" && (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">Background music</span>
                <button
                  type="button"
                  onClick={() => musicInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload MP3</span>
                </button>
                <input
                  ref={musicInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={handleMusicUpload}
                />
              </div>

              {project.audio.customMusicUrl && (
                <div className="flex items-center justify-between rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs">
                  <span className="truncate text-zinc-200 max-w-[160px]">
                    {project.audio.customMusicName || "Custom track"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        audio: {
                          ...prev.audio,
                          customMusicUrl: undefined,
                          customMusicName: undefined,
                        },
                      }))
                    }
                    className="text-zinc-400 hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                {MUSIC_TRACKS.map((track) => {
                  const active =
                    !project.audio.customMusicUrl && project.audio.musicMood === track.key;
                  return (
                    <button
                      key={track.key}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          audio: {
                            ...prev.audio,
                            musicMood: track.key,
                            customMusicUrl: undefined,
                            customMusicName: undefined,
                          },
                        }))
                      }
                      className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left transition-colors ${
                        active
                          ? "border-amber-500 bg-[#1a1d26] text-zinc-100"
                          : "border-[#232631] bg-[#0c0d10] text-zinc-300 hover:border-zinc-600"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-medium">{track.label}</div>
                        <div className="text-[11px] text-zinc-500">{track.vibe}</div>
                      </div>
                      {track.bpm > 0 && (
                        <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                          {track.bpm}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Music volume</span>
                  <span className="font-mono text-xs tabular-nums text-zinc-300">
                    {Math.round(project.audio.musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.audio.musicVolume}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      audio: { ...prev.audio, musicVolume: Number(e.target.value) },
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-[#232631] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">AI voiceover</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      audio: {
                        ...prev.audio,
                        voiceoverEnabled: !prev.audio.voiceoverEnabled,
                      },
                    }))
                  }
                  className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                    project.audio.voiceoverEnabled
                      ? "bg-amber-500 text-zinc-950"
                      : "bg-[#232631] text-zinc-300"
                  }`}
                >
                  {project.audio.voiceoverEnabled ? "On" : "Muted"}
                </button>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Voice persona</span>
                <select
                  value={project.audio.voiceName}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      audio: {
                        ...prev.audio,
                        voiceName: e.target.value as ReelProject["audio"]["voiceName"],
                      },
                    }))
                  }
                  className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  {VOICES.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                disabled={ttsLoading}
                onClick={handleGenerateGeminiVoiceover}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 transition-colors"
              >
                {ttsLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{ttsLoading ? "Generating voice..." : "Generate AI Voiceover"}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePreviewBrowserTTS}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Quick Speak</span>
                </button>
                <button
                  type="button"
                  onClick={() => voInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-2.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
                >
                  <AudioLines className="h-3.5 w-3.5" />
                  <span>Upload Voice</span>
                </button>
                <input
                  ref={voInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={handleVoUpload}
                />
              </div>

              {project.audio.voiceoverUrl && (
                <div className="space-y-1.5 rounded-md border border-[#232631] bg-[#0c0d10] p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Active narration track</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          audio: { ...prev.audio, voiceoverUrl: undefined },
                        }))
                      }
                      className="text-zinc-400 hover:text-rose-400"
                    >
                      Clear
                    </button>
                  </div>
                  <audio controls src={project.audio.voiceoverUrl} className="h-8 w-full" />
                </div>
              )}

              {ttsMessage && (
                <p className="text-xs text-emerald-400">{ttsMessage}</p>
              )}
              {ttsError && (
                <p className="text-xs text-rose-400">{ttsError}</p>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Voice volume</span>
                  <span className="font-mono text-xs tabular-nums text-zinc-300">
                    {Math.round(project.audio.voiceoverVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.audio.voiceoverVolume}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      audio: { ...prev.audio, voiceoverVolume: Number(e.target.value) },
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>
            </div>
          </>
        )}

        {activeTab === "filters" && (
          <>
            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-200">Color presets</span>
              <div className="grid grid-cols-2 gap-2">
                {FILTER_PRESETS.map((preset) => {
                  const active = project.filters.preset === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          filters: {
                            ...prev.filters,
                            preset: preset.key,
                            brightness: preset.brightness,
                            contrast: preset.contrast,
                            saturation: preset.saturation,
                          },
                        }))
                      }
                      className={`rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? "border-amber-500 bg-[#1a1d26] text-zinc-100"
                          : "border-[#232631] bg-[#0c0d10] text-zinc-300 hover:border-zinc-600"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 border-t border-[#232631] pt-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">Brightness</span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {project.filters.brightness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={140}
                  value={project.filters.brightness}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      filters: { ...prev.filters, brightness: Number(e.target.value) },
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">Contrast</span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {project.filters.contrast}%
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={160}
                  value={project.filters.contrast}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      filters: { ...prev.filters, contrast: Number(e.target.value) },
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">Saturation</span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {project.filters.saturation}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={180}
                  value={project.filters.saturation}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      filters: { ...prev.filters, saturation: Number(e.target.value) },
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#232631] pt-4">
              <span className="text-xs font-medium text-zinc-200">Overlays</span>
              {[
                { key: "vignette" as const, label: "Cinema vignette" },
                { key: "grain" as const, label: "35mm film grain" },
                { key: "showProgressBar" as const, label: "Retention progress bar" },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between rounded-md border border-[#232631] bg-[#0c0d10] px-3 py-2 text-xs text-zinc-200 cursor-pointer"
                >
                  <span>{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={project.filters[opt.key]}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        filters: { ...prev.filters, [opt.key]: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
