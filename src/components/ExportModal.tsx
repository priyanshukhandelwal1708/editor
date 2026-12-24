import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  Image as ImageIcon,
  Loader2,
  Subtitles,
  Upload,
  X,
} from "lucide-react";
import { getTotalDuration } from "../lib/assets";
import {
  downloadBlob,
  exportProjectVideo,
  exportScriptTxt,
  exportThumbnailPng,
  generateSrt,
  slugify,
} from "../lib/exportUtils";
import { ExportProgressState, ReelProject } from "../types/studio";

interface ExportModalProps {
  project: ReelProject;
  open: boolean;
  onClose: () => void;
  onImportProject: (project: ReelProject) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  open,
  onClose,
  onImportProject,
}) => {
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");
  const [fps, setFps] = useState<30 | 60>(30);
  const [burnCaptions, setBurnCaptions] = useState(true);
  const [state, setState] = useState<ExportProgressState>({
    status: "idle",
    progress: 0,
    message: "",
  });
  const abortRef = useRef<AbortController | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const totalSec = getTotalDuration(project);

  const handleStartExport = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState({ status: "rendering", progress: 2, message: "Starting export..." });
    try {
      const result = await exportProjectVideo(project, {
        resolution,
        fps,
        burnCaptions,
        signal: controller.signal,
        onProgress: (progress, message) => {
          setState({ status: "rendering", progress, message });
        },
      });
      const downloadUrl = URL.createObjectURL(result.blob);
      setState({
        status: "done",
        progress: 100,
        message: "Your video is ready.",
        downloadUrl,
        fileName: result.fileName,
        mimeType: result.mimeType,
      });
    } catch (err) {
      setState({
        status: "error",
        progress: 0,
        message: err instanceof Error ? err.message : "Export failed.",
      });
    }
  };

  const handleCancelRender = () => {
    abortRef.current?.abort();
    setState({ status: "idle", progress: 0, message: "" });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ReelProject;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        onImportProject(parsed);
        onClose();
      }
    } catch {
      setState({
        status: "error",
        progress: 0,
        message: "Invalid project backup JSON file.",
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#2a2e3a] bg-[#13151b] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-100">Export Reel & Assets</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Free unlimited browser rendering · {project.aspectRatio} · {totalSec.toFixed(1)}s
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (state.status === "rendering") handleCancelRender();
              onClose();
            }}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-[#1e212b] hover:text-zinc-100"
            aria-label="Close export dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Settings */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-zinc-300">Resolution</span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
              {(["720p", "1080p"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={state.status === "rendering"}
                  onClick={() => setResolution(r)}
                  className={`rounded py-1.5 text-xs font-medium ${
                    resolution === r
                      ? "bg-[#232631] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-zinc-300">Frame rate</span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-[#232631] bg-[#0c0d10] p-1">
              {([30, 60] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  disabled={state.status === "rendering"}
                  onClick={() => setFps(f)}
                  className={`rounded py-1.5 text-xs font-medium tabular-nums ${
                    fps === f
                      ? "bg-[#232631] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {f} fps
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between rounded-md border border-[#232631] bg-[#0c0d10] px-3 py-2.5 text-xs text-zinc-200 cursor-pointer">
          <span>Burn animated captions into video</span>
          <input
            type="checkbox"
            checked={burnCaptions}
            disabled={state.status === "rendering"}
            onChange={(e) => setBurnCaptions(e.target.checked)}
            className="h-4 w-4 accent-amber-500"
          />
        </label>

        {/* Render status */}
        {state.status === "rendering" && (
          <div className="space-y-2 rounded-lg border border-[#232631] bg-[#0c0d10] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 text-zinc-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                {state.message}
              </span>
              <span className="font-mono tabular-nums text-amber-400">{state.progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#232631]">
              <div
                className="h-full bg-amber-500 transition-all duration-150"
                style={{ width: `${state.progress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={handleCancelRender}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel render
            </button>
          </div>
        )}

        {state.status === "done" && state.downloadUrl && (
          <div className="space-y-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{state.message}</span>
            </div>
            <video
              controls
              src={state.downloadUrl}
              className="max-h-52 w-full rounded-md bg-black"
            />
            <a
              href={state.downloadUrl}
              download={state.fileName || "cutfree-reel.webm"}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Download {state.fileName}</span>
            </a>
          </div>
        )}

        {state.status === "error" && (
          <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {state.message}
          </p>
        )}

        {state.status !== "rendering" && (
          <button
            type="button"
            onClick={handleStartExport}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>{state.status === "done" ? "Render Again" : "Render & Download Video"}</span>
          </button>
        )}

        {/* Secondary exports */}
        <div className="border-t border-[#232631] pt-4 space-y-2">
          <span className="text-xs font-medium text-zinc-400">More exports & backup</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void exportThumbnailPng(project.thumbnail, project.title)}
              className="flex items-center justify-center gap-2 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Thumbnail PNG</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  new Blob([generateSrt(project)], { type: "text/plain;charset=utf-8" }),
                  `${slugify(project.title)}.srt`
                )
              }
              className="flex items-center justify-center gap-2 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <Subtitles className="h-3.5 w-3.5" />
              <span>SRT Captions</span>
            </button>
            <button
              type="button"
              onClick={() => exportScriptTxt(project)}
              className="flex items-center justify-center gap-2 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Script & Hashtags</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }),
                  `${slugify(project.title)}.json`
                )
              }
              className="flex items-center justify-center gap-2 rounded-md border border-[#2a2e3a] bg-[#0c0d10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>Save Project JSON</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-[#2a2e3a] py-2 text-xs text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Project JSON</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportJson}
          />
        </div>
      </div>
    </div>
  );
};
