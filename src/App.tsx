import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  FolderOpen,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Send,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { EditorInspector } from "./components/EditorInspector";
import { ExportModal } from "./components/ExportModal";
import { LinkClipperView } from "./components/LinkClipperView";
import { PromptToReelView } from "./components/PromptToReelView";
import { ThumbnailStudioView } from "./components/ThumbnailStudioView";
import { Timeline } from "./components/Timeline";
import {
  AI_EDIT_CHIPS,
  DEFAULT_PROJECT,
  formatTimecode,
  getBackdropMeta,
  getCanvasDimensions,
  getTotalDuration,
  makeId,
} from "./lib/assets";
import {
  sharedMusicEngine,
  speakWithBrowserTTS,
  stopBrowserTTS,
} from "./lib/audioEngine";
import {
  createMediaCache,
  findActiveScene,
  getOrLoadVideo,
  preloadImage,
  renderProjectFrame,
} from "./lib/videoRenderer";
import {
  AspectRatio,
  InspectorTab,
  ReelProject,
  SceneItem,
  StudioTab,
  ThumbnailSettings,
} from "./types/studio";

const STORAGE_KEY = "cutfree_studio_project_v1";
const LIBRARY_KEY = "cutfree_studio_library_v1";

function loadInitialProject(): ReelProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReelProject;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default demo reel
  }
  return DEFAULT_PROJECT;
}

function loadLibrary(): ReelProject[] {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReelProject[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export default function App() {
  const [studioTab, setStudioTab] = useState<StudioTab>("editor");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("scenes");
  const [project, setProject] = useState<ReelProject>(() => loadInitialProject());
  const [history, setHistory] = useState<ReelProject[]>([]);
  const [savedLibrary, setSavedLibrary] = useState<ReelProject[]>(() => loadLibrary());
  const [showLibrary, setShowLibrary] = useState(false);

  const [selectedSceneIndex, setSelectedSceneIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Natural-language AI Edit Command ("jo bolu vo karde")
  const [aiCommand, setAiCommand] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    summary: string;
    changes?: string[];
    error?: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaCacheRef = useRef(createMediaCache());
  const voiceElRef = useRef<HTMLAudioElement | null>(null);
  const customMusicElRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenSceneRef = useRef<string | null>(null);
  const playTimeRef = useRef(0);

  const totalDuration = Math.max(0.8, getTotalDuration(project));
  const { width: canvasW, height: canvasH } = getCanvasDimensions(project.aspectRatio, 720);

  // Persist project locally (skip volatile blob: URLs)
  useEffect(() => {
    try {
      const serializable: ReelProject = {
        ...project,
        scenes: project.scenes.map((s) =>
          s.customMediaUrl?.startsWith("blob:")
            ? { ...s, customMediaUrl: undefined, customMediaType: undefined }
            : s
        ),
        audio: {
          ...project.audio,
          customMusicUrl: project.audio.customMusicUrl?.startsWith("blob:")
            ? undefined
            : project.audio.customMusicUrl,
          voiceoverUrl: project.audio.voiceoverUrl?.startsWith("blob:")
            ? undefined
            : project.audio.voiceoverUrl,
        },
        thumbnail: {
          ...project.thumbnail,
          customImageUrl: project.thumbnail.customImageUrl?.startsWith("blob:")
            ? undefined
            : project.thumbnail.customImageUrl,
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Storage quota full — safely skip
    }
  }, [project]);

  const updateProjectWithUndo = useCallback(
    (updater: (prev: ReelProject) => ReelProject) => {
      setProject((prev) => {
        setHistory((h) => [...h.slice(-14), prev]);
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setProject(previous);
      setSelectedSceneIndex((i) => Math.min(i, Math.max(0, previous.scenes.length - 1)));
      return h.slice(0, -1);
    });
  }, []);

  const handleUpdateScene = useCallback(
    (index: number, patch: Partial<SceneItem>) => {
      updateProjectWithUndo((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, i) => (i === index ? { ...sc, ...patch } : sc)),
        updatedAt: new Date().toISOString(),
      }));
    },
    [updateProjectWithUndo]
  );

  const handleUpdateThumbnail = useCallback(
    (patch: Partial<ThumbnailSettings>) => {
      setProject((prev) => ({
        ...prev,
        thumbnail: { ...prev.thumbnail, ...patch },
        updatedAt: new Date().toISOString(),
      }));
    },
    []
  );

  // Preload all scene backdrop images into mediaCache
  useEffect(() => {
    project.scenes.forEach((sc) => {
      if (sc.customMediaType === "image" && sc.customMediaUrl) {
        void preloadImage(mediaCacheRef.current, sc.customMediaUrl);
      } else {
        const meta = getBackdropMeta(sc.backdropKey);
        if (meta.src) {
          void preloadImage(mediaCacheRef.current, meta.src);
        }
      }
    });
  }, [project.scenes]);

  // Draw current frame whenever state updates while paused or on seek
  useEffect(() => {
    playTimeRef.current = currentTime;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const slice = findActiveScene(project, currentTime);
    if (slice?.scene.customMediaType === "video" && slice.scene.customMediaUrl) {
      const video = getOrLoadVideo(mediaCacheRef.current, slice.scene.customMediaUrl);
      if (!isPlaying && video.readyState >= 1) {
        const targetT = (slice.scene.videoTrimStart || 0) + slice.localTime;
        if (Math.abs(video.currentTime - targetT) > 0.15) {
          video.currentTime = targetT;
        }
      }
    }

    renderProjectFrame(ctx, project, currentTime, canvasW, canvasH, mediaCacheRef.current, true);
  }, [project, currentTime, canvasW, canvasH, isPlaying, studioTab]);

  // Keep subtle periodic redraw while paused so newly loaded images pop in immediately
  useEffect(() => {
    if (isPlaying || studioTab !== "editor") return;
    const timer = window.setTimeout(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        renderProjectFrame(
          ctx,
          project,
          playTimeRef.current,
          canvasW,
          canvasH,
          mediaCacheRef.current,
          true
        );
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [project, isPlaying, canvasW, canvasH, studioTab]);

  // Playback loop + music + voiceover sync
  useEffect(() => {
    if (!isPlaying || studioTab !== "editor") {
      sharedMusicEngine.stop();
      stopBrowserTTS();
      if (voiceElRef.current) voiceElRef.current.pause();
      if (customMusicElRef.current) customMusicElRef.current.pause();
      mediaCacheRef.current.videos.forEach((v) => v.pause());
      return;
    }

    // Start background music
    if (!muted) {
      if (project.audio.customMusicUrl) {
        const el = customMusicElRef.current || new Audio();
        customMusicElRef.current = el;
        if (el.src !== project.audio.customMusicUrl) el.src = project.audio.customMusicUrl;
        el.loop = true;
        el.volume = project.audio.musicVolume;
        void el.play().catch(() => undefined);
      } else if (project.audio.musicMood !== "none") {
        sharedMusicEngine.start(project.audio.musicMood, project.audio.musicVolume);
      }

      if (project.audio.voiceoverEnabled && project.audio.voiceoverUrl) {
        const vo = voiceElRef.current || new Audio();
        voiceElRef.current = vo;
        if (vo.src !== project.audio.voiceoverUrl) vo.src = project.audio.voiceoverUrl;
        vo.volume = project.audio.voiceoverVolume;
        vo.currentTime = playTimeRef.current;
        void vo.play().catch(() => undefined);
      }
    }

    let rafId = 0;
    let lastTs = performance.now();
    lastSpokenSceneRef.current = null;

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      let nextT = playTimeRef.current + dt;
      if (nextT >= totalDuration) {
        nextT = 0;
        lastSpokenSceneRef.current = null;
        if (voiceElRef.current && project.audio.voiceoverUrl) {
          voiceElRef.current.currentTime = 0;
        }
      }
      playTimeRef.current = nextT;
      setCurrentTime(nextT);

      const slice = findActiveScene(project, nextT);
      if (slice) {
        setSelectedSceneIndex((curr) => (curr === slice.index ? curr : slice.index));

        if (slice.scene.customMediaType === "video" && slice.scene.customMediaUrl) {
          const video = getOrLoadVideo(mediaCacheRef.current, slice.scene.customMediaUrl);
          if (video.paused) {
            video.currentTime = (slice.scene.videoTrimStart || 0) + slice.localTime;
            void video.play().catch(() => undefined);
          }
        }

        // If no Gemini/uploaded WAV track exists, optionally narrate with free browser TTS
        if (
          !muted &&
          project.audio.voiceoverEnabled &&
          !project.audio.voiceoverUrl &&
          slice.scene.id !== lastSpokenSceneRef.current
        ) {
          lastSpokenSceneRef.current = slice.scene.id;
          speakWithBrowserTTS(
            slice.scene.voiceover || slice.scene.captionText,
            project.language,
            project.audio.voiceoverVolume
          );
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        renderProjectFrame(ctx, project, nextT, canvasW, canvasH, mediaCacheRef.current, true);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      sharedMusicEngine.stop();
      stopBrowserTTS();
      if (voiceElRef.current) voiceElRef.current.pause();
      if (customMusicElRef.current) customMusicElRef.current.pause();
    };
  }, [isPlaying, studioTab, project, totalDuration, muted, canvasW, canvasH]);

  // Adjust live music volume
  useEffect(() => {
    sharedMusicEngine.setVolume(muted ? 0 : project.audio.musicVolume);
    if (customMusicElRef.current) {
      customMusicElRef.current.volume = muted ? 0 : project.audio.musicVolume;
    }
    if (voiceElRef.current) {
      voiceElRef.current.volume = muted ? 0 : project.audio.voiceoverVolume;
    }
  }, [muted, project.audio.musicVolume, project.audio.voiceoverVolume]);

  // Timeline operations
  const handleAddScene = () => {
    updateProjectWithUndo((prev) => {
      const next: SceneItem = {
        id: makeId("sc"),
        label: `Scene ${prev.scenes.length + 1}`,
        captionText: "Write a punchy line for this scene",
        voiceover: "Write a punchy line for this scene",
        duration: 4,
        backdropKey: "creator-studio",
        motion: "zoom-in",
        transition: "fade",
      };
      const updated = [...prev.scenes, next];
      setSelectedSceneIndex(updated.length - 1);
      return { ...prev, scenes: updated, updatedAt: new Date().toISOString() };
    });
  };

  const handleSplitScene = useCallback(() => {
    const slice = findActiveScene(project, currentTime);
    if (!slice || slice.scene.duration < 2) return;
    const firstDur = Math.max(0.8, Math.min(slice.scene.duration - 0.8, slice.localTime || slice.scene.duration / 2));
    const secondDur = Math.max(0.8, Number((slice.scene.duration - firstDur).toFixed(1)));
    const words = slice.scene.captionText.split(/\s+/);
    const mid = Math.max(1, Math.ceil(words.length / 2));

    updateProjectWithUndo((prev) => {
      const list = [...prev.scenes];
      const original = list[slice.index];
      const partA: SceneItem = {
        ...original,
        duration: Number(firstDur.toFixed(1)),
        captionText: words.slice(0, mid).join(" "),
      };
      const partB: SceneItem = {
        ...original,
        id: makeId("sc"),
        label: `${original.label} 2`,
        duration: secondDur,
        captionText: words.slice(mid).join(" ") || original.captionText,
        motion: "zoom-out",
      };
      list.splice(slice.index, 1, partA, partB);
      setSelectedSceneIndex(slice.index + 1);
      return { ...prev, scenes: list, updatedAt: new Date().toISOString() };
    });
  }, [project, currentTime, updateProjectWithUndo]);

  const handleDuplicateScene = () => {
    updateProjectWithUndo((prev) => {
      const target = prev.scenes[selectedSceneIndex];
      if (!target) return prev;
      const copy: SceneItem = {
        ...target,
        id: makeId("sc"),
        label: `${target.label} copy`,
      };
      const list = [...prev.scenes];
      list.splice(selectedSceneIndex + 1, 0, copy);
      setSelectedSceneIndex(selectedSceneIndex + 1);
      return { ...prev, scenes: list, updatedAt: new Date().toISOString() };
    });
  };

  const handleDeleteScene = () => {
    if (project.scenes.length <= 1) return;
    updateProjectWithUndo((prev) => {
      const list = prev.scenes.filter((_, i) => i !== selectedSceneIndex);
      setSelectedSceneIndex(Math.max(0, selectedSceneIndex - 1));
      return { ...prev, scenes: list, updatedAt: new Date().toISOString() };
    });
  };

  const handleMoveScene = (dir: -1 | 1) => {
    const targetIdx = selectedSceneIndex + dir;
    if (targetIdx < 0 || targetIdx >= project.scenes.length) return;
    updateProjectWithUndo((prev) => {
      const list = [...prev.scenes];
      const [item] = list.splice(selectedSceneIndex, 1);
      list.splice(targetIdx, 0, item);
      setSelectedSceneIndex(targetIdx);
      return { ...prev, scenes: list, updatedAt: new Date().toISOString() };
    });
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space" && studioTab === "editor") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === "s" && studioTab === "editor") {
        e.preventDefault();
        handleSplitScene();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if (e.key === "ArrowLeft" && studioTab === "editor") {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 1));
      } else if (e.key === "ArrowRight" && studioTab === "editor") {
        e.preventDefault();
        setCurrentTime((t) => Math.min(totalDuration, t + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [studioTab, handleSplitScene, handleUndo, totalDuration]);

  // Save current project into local library
  const handleSaveToLibrary = () => {
    const entry = { ...project, updatedAt: new Date().toISOString() };
    setSavedLibrary((prev) => {
      const filtered = prev.filter((p) => p.id !== entry.id);
      const next = [entry, ...filtered].slice(0, 12);
      try {
        localStorage.setItem(LIBRARY_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    setAiFeedback({ summary: "Project saved to your local browser library." });
  };

  // Natural Language AI Edit Command
  const handleRunAiEdit = async (commandOverride?: string) => {
    const cmd = (commandOverride ?? aiCommand).trim();
    if (!cmd) return;
    setAiBusy(true);
    setAiFeedback(null);
    setIsPlaying(false);

    try {
      const compactProject = {
        ...project,
        scenes: project.scenes.map((s) => ({
          id: s.id,
          label: s.label,
          captionText: s.captionText,
          voiceover: s.voiceover,
          duration: s.duration,
          backdropKey: s.backdropKey,
          motion: s.motion,
          transition: s.transition,
          overlayTag: s.overlayTag,
          preserveMedia: Boolean(s.customMediaUrl),
        })),
        audio: {
          ...project.audio,
          customMusicUrl: undefined,
          voiceoverUrl: undefined,
        },
        thumbnail: {
          ...project.thumbnail,
          customImageUrl: undefined,
        },
      };

      const res = await fetch("/api/ai/edit-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cmd, project: compactProject }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI edit failed.");

      const edit = data.edit || {};
      const updatedRaw = edit.project as Partial<ReelProject> | undefined;
      if (updatedRaw && typeof updatedRaw === "object") {
        updateProjectWithUndo((prev) => {
          const prevById = new Map(prev.scenes.map((s) => [s.id, s]));
          const nextScenes: SceneItem[] = Array.isArray(updatedRaw.scenes)
            ? updatedRaw.scenes.map((s, idx) => {
                const existing = prevById.get(s.id);
                return {
                  id: typeof s.id === "string" && s.id ? s.id : makeId(`sc${idx}`),
                  label: typeof s.label === "string" ? s.label : existing?.label || `Scene ${idx + 1}`,
                  captionText: typeof s.captionText === "string" ? s.captionText : existing?.captionText || "",
                  voiceover: typeof s.voiceover === "string" ? s.voiceover : existing?.voiceover || "",
                  duration: Math.max(1, Math.min(15, Number(s.duration) || existing?.duration || 4)),
                  backdropKey: s.backdropKey || existing?.backdropKey || "creator-studio",
                  motion: s.motion || existing?.motion || "zoom-in",
                  transition: s.transition || existing?.transition || "fade",
                  overlayTag: typeof s.overlayTag === "string" ? s.overlayTag : existing?.overlayTag,
                  customMediaType: existing?.customMediaType,
                  customMediaUrl: existing?.customMediaUrl,
                  customMediaName: existing?.customMediaName,
                  videoTrimStart: existing?.videoTrimStart,
                  videoTrimEnd: existing?.videoTrimEnd,
                };
              })
            : prev.scenes;

          return {
            ...prev,
            title: typeof updatedRaw.title === "string" ? updatedRaw.title : prev.title,
            hook: typeof updatedRaw.hook === "string" ? updatedRaw.hook : prev.hook,
            socialCaption:
              typeof updatedRaw.socialCaption === "string"
                ? updatedRaw.socialCaption
                : prev.socialCaption,
            hashtags: Array.isArray(updatedRaw.hashtags) ? updatedRaw.hashtags : prev.hashtags,
            aspectRatio: updatedRaw.aspectRatio || prev.aspectRatio,
            scenes: nextScenes.length > 0 ? nextScenes : prev.scenes,
            captions: updatedRaw.captions
              ? { ...prev.captions, ...updatedRaw.captions }
              : prev.captions,
            filters: updatedRaw.filters
              ? { ...prev.filters, ...updatedRaw.filters }
              : prev.filters,
            audio: updatedRaw.audio
              ? {
                  ...prev.audio,
                  musicMood: updatedRaw.audio.musicMood || prev.audio.musicMood,
                  musicVolume:
                    typeof updatedRaw.audio.musicVolume === "number"
                      ? updatedRaw.audio.musicVolume
                      : prev.audio.musicVolume,
                }
              : prev.audio,
            thumbnail: updatedRaw.thumbnail
              ? { ...prev.thumbnail, ...updatedRaw.thumbnail }
              : prev.thumbnail,
            updatedAt: new Date().toISOString(),
          };
        });
      }

      setAiCommand("");
      setAiFeedback({
        summary: typeof edit.summary === "string" ? edit.summary : "Edits applied to your reel.",
        changes: Array.isArray(edit.changes) ? edit.changes : undefined,
      });
    } catch (err) {
      setAiFeedback({
        summary: err instanceof Error ? err.message : "Could not apply AI edit.",
        error: true,
      });
    } finally {
      setAiBusy(false);
    }
  };

  const handleLoadProject = (next: ReelProject) => {
    setIsPlaying(false);
    setCurrentTime(0);
    setSelectedSceneIndex(0);
    updateProjectWithUndo(() => next);
    setStudioTab("editor");
    setAiFeedback({ summary: `Loaded "${next.title}" into the editor.` });
  };

  const navItems: Array<{ id: StudioTab; label: string }> = [
    { id: "editor", label: "Editor" },
    { id: "prompt", label: "Prompt to Reel" },
    { id: "clipper", label: "Link Clipper" },
    { id: "thumbnail", label: "Thumbnail" },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0c0d10] text-zinc-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#232631] bg-[#0f1116] px-6">
        <a
          href="#editor"
          onClick={(e) => {
            e.preventDefault();
            setStudioTab("editor");
          }}
          className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
        >
          CutFree Studio
        </a>

        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const active = studioTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setStudioTab(item.id);
                }}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? "text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-amber-500" />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setExportOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Video</span>
        </button>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {studioTab === "editor" && (
          <div className="flex h-full flex-col">
            <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_310px]">
              {/* Left Inspector */}
              <div className="hidden lg:block min-h-0 overflow-hidden">
                <EditorInspector
                  project={project}
                  activeTab={inspectorTab}
                  onTabChange={setInspectorTab}
                  selectedSceneIndex={selectedSceneIndex}
                  onUpdateProject={updateProjectWithUndo}
                  onUpdateScene={handleUpdateScene}
                />
              </div>

              {/* Center Live Video Preview Stage */}
              <section className="flex min-h-0 flex-col bg-[#0c0d10]">
                {/* Compact project title & aspect toolbar */}
                <div className="flex items-center justify-between gap-4 border-b border-[#1c1f28] px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      type="text"
                      value={project.title}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, title: e.target.value }))
                      }
                      aria-label="Project title"
                      className="min-w-0 truncate rounded bg-transparent px-1.5 py-1 text-sm font-semibold text-zinc-100 hover:bg-[#161922] focus:bg-[#161922] focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="grid grid-cols-3 gap-0.5 rounded-md border border-[#232631] bg-[#13151b] p-0.5">
                      {(["9:16", "1:1", "16:9"] as AspectRatio[]).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() =>
                            updateProjectWithUndo((prev) => ({
                              ...prev,
                              aspectRatio: ratio,
                            }))
                          }
                          className={`rounded px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                            project.aspectRatio === ratio
                              ? "bg-[#252936] text-zinc-100"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleSaveToLibrary();
                        setShowLibrary((s) => !s);
                      }}
                      title="Save and open project library"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#232631] bg-[#13151b] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 whitespace-nowrap shrink-0"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Projects</span>
                    </button>
                  </div>
                </div>

                {/* Canvas Stage */}
                <div className="relative flex flex-1 min-h-0 items-center justify-center p-4 overflow-hidden">
                  <canvas
                    ref={canvasRef}
                    width={canvasW}
                    height={canvasH}
                    onClick={() => setIsPlaying((p) => !p)}
                    className={`cursor-pointer rounded-lg border border-[#232631] shadow-2xl bg-black ${
                      project.aspectRatio === "9:16"
                        ? "h-full max-h-[470px] w-auto max-w-full"
                        : project.aspectRatio === "1:1"
                          ? "h-full max-h-[440px] w-auto max-w-full"
                          : "w-full max-w-[660px] h-auto max-h-full"
                    }`}
                  />

                  {showLibrary && (
                    <div className="absolute right-4 top-4 z-20 w-72 rounded-xl border border-[#2a2e3a] bg-[#13151b] p-4 shadow-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-100">
                          Saved Projects
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowLibrary(false)}
                          className="text-xs text-zinc-400 hover:text-zinc-200"
                        >
                          Close
                        </button>
                      </div>
                      {savedLibrary.length === 0 ? (
                        <p className="text-xs text-zinc-500">
                          Your saved reels appear here inside this browser.
                        </p>
                      ) : (
                        <div className="max-h-52 space-y-1.5 overflow-y-auto studio-scroll">
                          {savedLibrary.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                handleLoadProject(item);
                                setShowLibrary(false);
                              }}
                              className="flex w-full items-center justify-between rounded-md border border-[#232631] bg-[#0c0d10] px-3 py-2 text-left hover:border-amber-500/60"
                            >
                              <span className="truncate text-xs font-medium text-zinc-200">
                                {item.title}
                              </span>
                              <span className="font-mono text-[10px] tabular-nums text-zinc-500 shrink-0 ml-2">
                                {item.scenes.length}s
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Transport controls */}
                <div className="flex items-center justify-between border-t border-[#1c1f28] px-5 py-2.5">
                  <div className="font-mono text-xs tabular-nums text-zinc-300 w-28">
                    {formatTimecode(currentTime)}
                    <span className="text-zinc-500"> / {formatTimecode(totalDuration)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentTime(0)}
                      aria-label="Restart"
                      className="rounded-md p-2 text-zinc-400 hover:bg-[#181b23] hover:text-zinc-100"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="h-4 w-4 fill-current ml-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentTime((t) => Math.min(totalDuration, t + 3))}
                      aria-label="Skip forward 3 seconds"
                      className="rounded-md p-2 text-zinc-400 hover:bg-[#181b23] hover:text-zinc-100"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-2 w-28">
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? "Unmute" : "Mute"}
                      className="rounded-md p-2 text-zinc-400 hover:bg-[#181b23] hover:text-zinc-100"
                    >
                      {muted ? (
                        <VolumeX className="h-4 w-4 text-rose-400" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentTime(0);
                        setProject(DEFAULT_PROJECT);
                        setSelectedSceneIndex(0);
                        setAiFeedback(null);
                      }}
                      title="Reset to demo reel"
                      className="rounded-md p-2 text-zinc-400 hover:bg-[#181b23] hover:text-zinc-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Right AI Edit Director Panel ("jo bolu vo karde") */}
              <aside className="hidden lg:flex min-h-0 flex-col border-l border-[#232631] bg-[#13151b]">
                <div className="border-b border-[#232631] px-4 py-3">
                  <h2 className="text-sm font-semibold text-zinc-100">AI Edit Assistant</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Tell the editor what to change in English, Hindi, or Hinglish.
                  </p>
                </div>

                <div className="studio-scroll flex-1 overflow-y-auto p-4 space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-zinc-400">One-click commands</span>
                    <div className="flex flex-col gap-1.5">
                      {AI_EDIT_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={aiBusy}
                          onClick={() => void handleRunAiEdit(chip)}
                          className="rounded-md border border-[#232631] bg-[#0c0d10] px-3 py-2 text-left text-xs text-zinc-300 hover:border-amber-500/60 hover:text-zinc-100 disabled:opacity-50 transition-colors"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {aiFeedback && (
                    <div
                      className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                        aiFeedback.error
                          ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                          : "border-[#2a2e3a] bg-[#0c0d10] text-zinc-200"
                      }`}
                    >
                      <p className="leading-relaxed">{aiFeedback.summary}</p>
                      {aiFeedback.changes && aiFeedback.changes.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-zinc-400">
                          {aiFeedback.changes.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {/* Reel metadata summary */}
                  <div className="space-y-2 border-t border-[#232631] pt-4">
                    <span className="text-xs font-medium text-zinc-300">Post caption</span>
                    <textarea
                      rows={3}
                      value={project.socialCaption}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, socialCaption: e.target.value }))
                      }
                      className="w-full rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none resize-none"
                    />
                    <p className="text-[11px] text-zinc-500">
                      {project.hashtags.join(" ")}
                    </p>
                  </div>
                </div>

                {/* Command input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRunAiEdit();
                  }}
                  className="border-t border-[#232631] p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={aiCommand}
                      onChange={(e) => setAiCommand(e.target.value)}
                      placeholder="e.g. fast cuts + phonk music..."
                      className="min-w-0 flex-1 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={aiBusy || !aiCommand.trim()}
                      aria-label="Apply AI edit"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-500 text-zinc-950 hover:bg-amber-400 disabled:opacity-45 transition-colors"
                    >
                      {aiBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </form>
              </aside>
            </div>

            {/* Bottom Multi-Track CapCut-Style Timeline */}
            <Timeline
              project={project}
              currentTime={currentTime}
              selectedSceneIndex={selectedSceneIndex}
              canUndo={history.length > 0}
              onSeek={(t) => {
                setCurrentTime(t);
                const s = findActiveScene(project, t);
                if (s) setSelectedSceneIndex(s.index);
              }}
              onSelectScene={(idx) => setSelectedSceneIndex(idx)}
              onAddScene={handleAddScene}
              onSplitScene={handleSplitScene}
              onDuplicateScene={handleDuplicateScene}
              onDeleteScene={handleDeleteScene}
              onMoveScene={handleMoveScene}
              onUndo={handleUndo}
            />
          </div>
        )}

        {studioTab === "prompt" && (
          <PromptToReelView
            currentProject={project}
            onCreateProject={handleLoadProject}
          />
        )}

        {studioTab === "clipper" && (
          <LinkClipperView
            currentProject={project}
            onLoadProject={handleLoadProject}
          />
        )}

        {studioTab === "thumbnail" && (
          <ThumbnailStudioView
            project={project}
            onUpdateThumbnail={handleUpdateThumbnail}
          />
        )}
      </main>

      <ExportModal
        project={project}
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onImportProject={handleLoadProject}
      />
    </div>
  );
}
