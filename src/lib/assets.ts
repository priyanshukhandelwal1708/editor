import {
  BackdropKey,
  CaptionStyle,
  FilterPreset,
  MusicMood,
  ReelProject,
} from "../types/studio";

export interface BackdropMeta {
  key: BackdropKey;
  label: string;
  kind: "image" | "gradient";
  src?: string;
  colors?: [string, string, string];
}

export const BACKDROP_LIBRARY: BackdropMeta[] = [
  {
    key: "creator-studio",
    label: "Film Studio",
    kind: "image",
    src: "/src/assets/images/scene_creator_studio_1798132941844.jpg",
  },
  {
    key: "city-golden",
    label: "Golden Skyline",
    kind: "image",
    src: "/src/assets/images/scene_city_golden_1798132942512.jpg",
  },
  {
    key: "mountain-dawn",
    label: "Alpine Dawn",
    kind: "image",
    src: "/src/assets/images/scene_mountain_dawn_1798132940121.jpg",
  },
  {
    key: "minimal-workspace",
    label: "Walnut Desk",
    kind: "image",
    src: "/src/assets/images/scene_minimal_workspace_1798132941430.jpg",
  },
  {
    key: "street-dusk",
    label: "Blue Hour Street",
    kind: "image",
    src: "/src/assets/images/scene_street_dusk_1798132942499.jpg",
  },
  {
    key: "gradient-ember",
    label: "Tungsten Ember",
    kind: "gradient",
    colors: ["#1c1008", "#78350f", "#090a0f"],
  },
  {
    key: "gradient-midnight",
    label: "Deep Midnight",
    kind: "gradient",
    colors: ["#090e1c", "#1e3a5f", "#0b0d12"],
  },
  {
    key: "gradient-sage",
    label: "Forest Slate",
    kind: "gradient",
    colors: ["#091512", "#1f4539", "#0a0c0e"],
  },
  {
    key: "gradient-noir",
    label: "Carbon Noir",
    kind: "gradient",
    colors: ["#18181b", "#3f3f46", "#09090b"],
  },
];

export function getBackdropMeta(key: string): BackdropMeta {
  return (
    BACKDROP_LIBRARY.find((b) => b.key === key) || BACKDROP_LIBRARY[0]
  );
}

export const FILTER_PRESETS: Array<{
  key: FilterPreset;
  label: string;
  brightness: number;
  contrast: number;
  saturation: number;
  tint?: string;
  cssFilter: string;
}> = [
  {
    key: "original",
    label: "Original",
    brightness: 100,
    contrast: 100,
    saturation: 100,
    cssFilter: "none",
  },
  {
    key: "cinematic",
    label: "Cinematic",
    brightness: 96,
    contrast: 118,
    saturation: 88,
    tint: "rgba(18, 38, 56, 0.14)",
    cssFilter: "contrast(1.18) saturate(0.88) brightness(0.96)",
  },
  {
    key: "warm",
    label: "Warm Golden",
    brightness: 104,
    contrast: 108,
    saturation: 114,
    tint: "rgba(245, 158, 11, 0.12)",
    cssFilter: "sepia(0.18) saturate(1.14) brightness(1.04)",
  },
  {
    key: "moody",
    label: "Moody Slate",
    brightness: 88,
    contrast: 126,
    saturation: 72,
    tint: "rgba(15, 23, 42, 0.22)",
    cssFilter: "contrast(1.26) saturate(0.72) brightness(0.88)",
  },
  {
    key: "noir",
    label: "Noir B&W",
    brightness: 98,
    contrast: 132,
    saturation: 0,
    cssFilter: "grayscale(1) contrast(1.32) brightness(0.98)",
  },
  {
    key: "vibrant",
    label: "Vibrant Pop",
    brightness: 106,
    contrast: 114,
    saturation: 136,
    cssFilter: "saturate(1.36) contrast(1.14) brightness(1.06)",
  },
  {
    key: "vintage",
    label: "Vintage Film",
    brightness: 102,
    contrast: 94,
    saturation: 80,
    tint: "rgba(180, 125, 65, 0.18)",
    cssFilter: "sepia(0.32) contrast(0.94) brightness(1.02)",
  },
];

export const MUSIC_TRACKS: Array<{
  key: MusicMood;
  label: string;
  bpm: number;
  vibe: string;
}> = [
  { key: "none", label: "No Music", bpm: 0, vibe: "Voiceover only" },
  { key: "lofi", label: "Lo-Fi Chill", bpm: 78, vibe: "Soft keys & dusty groove" },
  { key: "upbeat", label: "Viral Upbeat", bpm: 118, vibe: "Bright creator pulse" },
  { key: "cinematic", label: "Cinematic Epic", bpm: 92, vibe: "Warm strings & deep hits" },
  { key: "phonk", label: "Phonk Drive", bpm: 132, vibe: "Heavy punchy bassline" },
  { key: "ambient", label: "Calm Ambient", bpm: 64, vibe: "Airy atmospheric pad" },
];

export const CAPTION_STYLES: Array<{
  key: CaptionStyle;
  label: string;
  sample: string;
}> = [
  { key: "bold-pop", label: "Bold Pop", sample: "BIG IMPACT" },
  { key: "karaoke", label: "Karaoke Gold", sample: "Word by word" },
  { key: "minimal", label: "Minimal Clean", sample: "Clean studio type" },
  { key: "subtitle-box", label: "Subtitle Box", sample: "High contrast bar" },
  { key: "editorial", label: "Editorial", sample: "Film title card" },
];

export function makeId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const DEFAULT_PROJECT: ReelProject = {
  id: "demo_creator_reel",
  title: "3 Editing Secrets for Viral Reels",
  hook: "90% reels fail in the first 2 seconds — yaha dekho fix",
  socialCaption:
    "Tight cuts, synced captions, aur crisp audio hi ek average video ko scroll-stopping reel banate hain. Save karo aur next edit mein try karo.",
  hashtags: ["#reels", "#videoediting", "#contentcreator", "#viralreels", "#filmmaking"],
  aspectRatio: "9:16",
  language: "hinglish",
  scenes: [
    {
      id: "sc_1",
      label: "Hook",
      captionText: "90% log apni reel pehle 2 second mein lose kar dete hain",
      voiceover: "90 percent log apni reel pehle 2 second mein lose kar dete hain.",
      duration: 4.5,
      backdropKey: "creator-studio",
      motion: "punch",
      transition: "fade",
      overlayTag: "01 · Hook",
    },
    {
      id: "sc_2",
      label: "Pacing",
      captionText: "Har 3 second mein camera motion ya angle change karo",
      voiceover: "Pehla rule: har teen second mein camera motion ya angle change karo.",
      duration: 4.5,
      backdropKey: "street-dusk",
      motion: "zoom-in",
      transition: "slide",
      overlayTag: "02 · Pacing",
    },
    {
      id: "sc_3",
      label: "Captions",
      captionText: "Bold synced captions lagao taaki mute pe bhi watch time badhe",
      voiceover: "Doosra rule: bold synced captions lagao taaki log mute par bhi poora video dekhein.",
      duration: 5.0,
      backdropKey: "minimal-workspace",
      motion: "pan-right",
      transition: "zoom",
      overlayTag: "03 · Captions",
    },
    {
      id: "sc_4",
      label: "Color & Audio",
      captionText: "Subtle cinematic grade aur clean music track se vibe set hoti hai",
      voiceover: "Teesra rule: cinematic color grade aur clean background beat se mood instantly elevate hota hai.",
      duration: 5.0,
      backdropKey: "city-golden",
      motion: "zoom-out",
      transition: "fade",
      overlayTag: "04 · Vibe",
    },
    {
      id: "sc_5",
      label: "CTA",
      captionText: "Is reel ko save karo aur apna next edit 10x better banao",
      voiceover: "Ab is reel ko save karo aur apna agla video bilkul pro level banao.",
      duration: 4.5,
      backdropKey: "mountain-dawn",
      motion: "zoom-in",
      transition: "fade",
      overlayTag: "Save This",
    },
  ],
  captions: {
    enabled: true,
    style: "karaoke",
    position: "bottom",
    fontSize: 54,
    primaryColor: "#FFFFFF",
    highlightColor: "#F59E0B",
  },
  filters: {
    preset: "cinematic",
    brightness: 98,
    contrast: 112,
    saturation: 96,
    vignette: true,
    grain: true,
    showProgressBar: true,
  },
  audio: {
    musicMood: "cinematic",
    musicVolume: 0.35,
    voiceoverEnabled: true,
    voiceoverVolume: 0.95,
    voiceName: "Puck",
  },
  thumbnail: {
    headline: "STOP LOSING VIEWS",
    accentWord: "FIRST 2 SEC",
    subtext: "3 editing rules that actually hold attention",
    badge: "CREATOR GUIDE",
    template: "bold-creator",
    backdropKey: "creator-studio",
    accentColor: "#F59E0B",
    aspect: "9:16",
    dimStrength: 0.55,
    fontScale: 1,
  },
  updatedAt: new Date().toISOString(),
};

export const PROMPT_STARTERS = [
  "Morning discipline routine for students in Hinglish with energetic cuts",
  "5 mind-blowing AI facts in Hindi that sound impossible",
  "Motivational sunset story about starting before you feel ready",
  "Budget travel guide for solo weekend trip in India",
  "Why most creators quit after 10 videos — honest breakdown in English",
];

export const AI_EDIT_CHIPS = [
  "Fast paced cuts & bold pop captions",
  "Warm golden filter aur lo-fi music lagao",
  "Is reel ko aur dramatic banao",
  "Translate captions to English",
  "Add a stronger hook in scene 1",
  "Switch to noir B&W cinematic vibe",
];

export function getTotalDuration(project: ReelProject): number {
  return project.scenes.reduce((acc, s) => acc + Math.max(0.8, s.duration), 0);
}

export function getCanvasDimensions(aspect: "9:16" | "1:1" | "16:9", baseShort = 720): {
  width: number;
  height: number;
} {
  if (aspect === "9:16") {
    return { width: baseShort, height: Math.round((baseShort * 16) / 9) };
  }
  if (aspect === "1:1") {
    return { width: baseShort, height: baseShort };
  }
  return { width: Math.round((baseShort * 16) / 9), height: baseShort };
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}
