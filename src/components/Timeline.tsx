import React, { useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Music,
  Plus,
  Scissors,
  Subtitles,
  Trash2,
  Undo2,
} from "lucide-react";
import { formatTimecode, getBackdropMeta, getTotalDuration } from "../lib/assets";
import { ReelProject } from "../types/studio";

interface TimelineProps {
  project: ReelProject;
  currentTime: number;
  selectedSceneIndex: number;
  canUndo: boolean;
  onSeek: (timeSec: number) => void;
  onSelectScene: (index: number) => void;
  onAddScene: () => void;
  onSplitScene: () => void;
  onDuplicateScene: () => void;
  onDeleteScene: () => void;
  onMoveScene: (dir: -1 | 1) => void;
  onUndo: () => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  project,
  currentTime,
  selectedSceneIndex,
  canUndo,
  onSeek,
  onSelectScene,
  onAddScene,
  onSplitScene,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onUndo,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const totalDuration = Math.max(1, getTotalDuration(project));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / totalDuration) * 100));

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * totalDuration);
  };

  const rulerTicks: number[] = [];
  const tickStep = totalDuration <= 20 ? 2 : totalDuration <= 45 ? 5 : 10;
  for (let t = 0; t <= Math.ceil(totalDuration); t += tickStep) {
    rulerTicks.push(t);
  }

  return (
    <section className="flex flex-col border-t border-[#232631] bg-[#101217] select-none">
      {/* Timeline toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232631] px-4 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSplitScene}
            title="Split scene at playhead (S)"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2a2e3a] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={onDuplicateScene}
            title="Duplicate selected scene"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2a2e3a] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Duplicate</span>
          </button>

          <button
            type="button"
            onClick={() => onMoveScene(-1)}
            disabled={selectedSceneIndex <= 0}
            title="Move scene earlier"
            className="rounded-md border border-[#2a2e3a] bg-[#161922] p-1.5 text-zinc-200 hover:border-zinc-500 disabled:opacity-35 transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onMoveScene(1)}
            disabled={selectedSceneIndex >= project.scenes.length - 1}
            title="Move scene later"
            className="rounded-md border border-[#2a2e3a] bg-[#161922] p-1.5 text-zinc-200 hover:border-zinc-500 disabled:opacity-35 transition-colors"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onDeleteScene}
            disabled={project.scenes.length <= 1}
            title="Delete selected scene"
            className="rounded-md border border-[#2a2e3a] bg-[#161922] p-1.5 text-zinc-300 hover:border-rose-500/60 hover:text-rose-400 disabled:opacity-35 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo last edit"
            className="inline-flex items-center gap-1 rounded-md border border-[#2a2e3a] bg-[#161922] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 disabled:opacity-35 transition-colors whitespace-nowrap shrink-0"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {project.scenes.length} scenes · {totalDuration.toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={onAddScene}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Scene</span>
          </button>
        </div>
      </div>

      {/* Multi-track area */}
      <div className="flex px-4 py-3 gap-3">
        {/* Track labels */}
        <div className="hidden sm:flex w-20 shrink-0 flex-col gap-2 pt-5 text-[11px] font-medium text-zinc-400">
          <div className="flex h-12 items-center gap-1.5">
            <Film className="h-3.5 w-3.5 text-zinc-500" />
            <span>Video</span>
          </div>
          <div className="flex h-7 items-center gap-1.5">
            <Subtitles className="h-3.5 w-3.5 text-zinc-500" />
            <span>Text</span>
          </div>
          <div className="flex h-7 items-center gap-1.5">
            <Music className="h-3.5 w-3.5 text-zinc-500" />
            <span>Audio</span>
          </div>
        </div>

        {/* Scrubbable tracks */}
        <div
          ref={trackRef}
          onClick={handleTrackClick}
          className="relative flex-1 min-w-0 cursor-pointer"
        >
          {/* Ruler */}
          <div className="relative h-5 border-b border-[#232631] mb-1">
            {rulerTicks.map((t) => {
              const left = Math.min(98, (t / totalDuration) * 100);
              return (
                <div
                  key={t}
                  style={{ left: `${left}%` }}
                  className="absolute top-0 flex flex-col items-start"
                >
                  <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                    {formatTimecode(t).slice(0, 5)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            {/* Video/Scene track */}
            <div className="flex h-12 w-full gap-1">
              {project.scenes.map((scene, idx) => {
                const widthPct = (Math.max(0.8, scene.duration) / totalDuration) * 100;
                const active = idx === selectedSceneIndex;
                const meta = getBackdropMeta(scene.backdropKey);
                const thumbSrc =
                  scene.customMediaType === "image" && scene.customMediaUrl
                    ? scene.customMediaUrl
                    : meta.src;

                return (
                  <button
                    key={scene.id}
                    type="button"
                    style={{ width: `${widthPct}%` }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectScene(idx);
                      let start = 0;
                      for (let i = 0; i < idx; i++) {
                        start += Math.max(0.8, project.scenes[i].duration);
                      }
                      onSeek(start);
                    }}
                    className={`relative h-full min-w-[44px] overflow-hidden rounded-md border text-left transition-colors ${
                      active
                        ? "border-amber-500 ring-1 ring-amber-500/80"
                        : "border-[#2a2e3a] hover:border-zinc-500"
                    }`}
                  >
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={scene.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-75"
                      />
                    ) : (
                      <div
                        className="h-full w-full"
                        style={{
                          background: `linear-gradient(135deg, ${meta.colors?.[0] || "#1c1f29"}, ${meta.colors?.[1] || "#3a3f50"})`,
                        }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/25 px-2 py-1 flex flex-col justify-between">
                      <span className="truncate text-[11px] font-semibold text-zinc-100">
                        {scene.label}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-zinc-300">
                        {scene.duration.toFixed(1)}s
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Caption track */}
            <div className="flex h-7 w-full gap-1">
              {project.scenes.map((scene, idx) => {
                const widthPct = (Math.max(0.8, scene.duration) / totalDuration) * 100;
                const active = idx === selectedSceneIndex;
                return (
                  <div
                    key={`cap_${scene.id}`}
                    style={{ width: `${widthPct}%` }}
                    className={`flex h-full min-w-[44px] items-center rounded border px-2 text-[10px] truncate ${
                      project.captions.enabled
                        ? active
                          ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                          : "border-[#2a2e3a] bg-[#191d27] text-zinc-300"
                        : "border-[#232631] bg-[#12141a] text-zinc-600 line-through"
                    }`}
                  >
                    <span className="truncate">{scene.captionText || "No caption"}</span>
                  </div>
                );
              })}
            </div>

            {/* Audio / Music waveform bar */}
            <div className="relative flex h-7 w-full items-center overflow-hidden rounded border border-[#232631] bg-[#151a22] px-2.5">
              <div className="flex w-full items-center justify-between gap-[2px] opacity-45">
                {Array.from({ length: 64 }).map((_, i) => {
                  const h =
                    project.audio.musicMood === "none" && !project.audio.customMusicUrl
                      ? 2
                      : 4 + ((Math.sin(i * 0.7) * 0.5 + 0.5) * 14 + (i % 4 === 0 ? 4 : 0));
                  return (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className="w-[2px] rounded-full bg-amber-400/70"
                    />
                  );
                })}
              </div>
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 bg-[#151a22]/90 px-1.5 text-[10px] font-medium text-zinc-300 whitespace-nowrap">
                {project.audio.customMusicName
                  ? project.audio.customMusicName
                  : project.audio.musicMood === "none"
                    ? "Music off"
                    : `Music: ${project.audio.musicMood}`}
                {project.audio.voiceoverUrl ? " · AI Voice attached" : ""}
              </span>
            </div>
          </div>

          {/* Playhead line */}
          <div
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute bottom-0 top-0 z-10 w-[2px] bg-amber-500"
          >
            <div className="absolute -left-[5px] -top-1 h-2.5 w-3 rounded-b-sm bg-amber-500" />
          </div>
        </div>
      </div>
    </section>
  );
};
