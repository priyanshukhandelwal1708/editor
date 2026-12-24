export type AspectRatio = "9:16" | "1:1" | "16:9";

export type BackdropKey =
  | "creator-studio"
  | "city-golden"
  | "mountain-dawn"
  | "minimal-workspace"
  | "street-dusk"
  | "gradient-ember"
  | "gradient-midnight"
  | "gradient-sage"
  | "gradient-noir";

export type CameraMotion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "punch";

export type TransitionType = "fade" | "slide" | "zoom" | "flash" | "cut";

export type FilterPreset =
  | "original"
  | "cinematic"
  | "warm"
  | "moody"
  | "noir"
  | "vibrant"
  | "vintage";

export type MusicMood = "none" | "lofi" | "upbeat" | "cinematic" | "phonk" | "ambient";

export type CaptionStyle =
  | "bold-pop"
  | "karaoke"
  | "minimal"
  | "subtitle-box"
  | "editorial";

export type CaptionPosition = "top" | "center" | "bottom";

export type ThumbnailTemplate =
  | "bold-creator"
  | "editorial"
  | "split-contrast"
  | "minimal";

export type StudioTab = "editor" | "prompt" | "clipper" | "thumbnail";

export type InspectorTab = "scenes" | "captions" | "audio" | "filters";

export interface SceneItem {
  id: string;
  label: string;
  captionText: string;
  voiceover: string;
  duration: number;
  backdropKey: BackdropKey;
  motion: CameraMotion;
  transition: TransitionType;
  overlayTag?: string;
  customMediaType?: "image" | "video";
  customMediaUrl?: string;
  customMediaName?: string;
  videoTrimStart?: number;
  videoTrimEnd?: number;
}

export interface CaptionSettings {
  enabled: boolean;
  style: CaptionStyle;
  position: CaptionPosition;
  fontSize: number;
  primaryColor: string;
  highlightColor: string;
}

export interface FilterSettings {
  preset: FilterPreset;
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: boolean;
  grain: boolean;
  showProgressBar: boolean;
}

export interface AudioSettings {
  musicMood: MusicMood;
  musicVolume: number;
  customMusicUrl?: string;
  customMusicName?: string;
  voiceoverEnabled: boolean;
  voiceoverVolume: number;
  voiceoverUrl?: string;
  voiceoverSource?: "gemini" | "browser" | "upload";
  voiceName: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
}

export interface ThumbnailSettings {
  headline: string;
  accentWord: string;
  subtext: string;
  badge: string;
  template: ThumbnailTemplate;
  backdropKey: BackdropKey;
  customImageUrl?: string;
  accentColor: string;
  aspect: "9:16" | "16:9";
  dimStrength: number;
  fontScale: number;
}

export interface ReelProject {
  id: string;
  title: string;
  hook: string;
  socialCaption: string;
  hashtags: string[];
  aspectRatio: AspectRatio;
  language: "hinglish" | "hindi" | "english";
  scenes: SceneItem[];
  captions: CaptionSettings;
  filters: FilterSettings;
  audio: AudioSettings;
  thumbnail: ThumbnailSettings;
  updatedAt: string;
}

export interface ClipCandidate {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  duration: number;
  angle: string;
  hook: string;
  whyItWorks: string;
  socialCaption: string;
  hashtags: string[];
  musicMood: MusicMood;
  filterPreset: FilterPreset;
  captionStyle: CaptionStyle;
  scenes: SceneItem[];
}

export interface ThumbnailIdea {
  headline: string;
  accentWord: string;
  subtext: string;
  badge: string;
  template: ThumbnailTemplate;
  accentColor?: string;
}

export interface ExportProgressState {
  status: "idle" | "rendering" | "done" | "error";
  progress: number;
  message: string;
  downloadUrl?: string;
  fileName?: string;
  mimeType?: string;
}
