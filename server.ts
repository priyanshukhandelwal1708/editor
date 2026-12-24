import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const BACKDROP_KEYS = [
  "creator-studio",
  "city-golden",
  "mountain-dawn",
  "minimal-workspace",
  "street-dusk",
  "gradient-ember",
  "gradient-midnight",
  "gradient-sage",
  "gradient-noir",
];

function validatePublicUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith(".local")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getApiErrorPayload(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Rate limit reached for the free Gemini tier. Please wait a moment and try again.",
    };
  }
  return {
    status: 500,
    message: raw || "AI request failed. Please try again.",
  };
}

function ensureApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured yet. Please add it in Settings > Secrets.",
    });
    return false;
  }
  return true;
}

function extractJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error("AI returned invalid JSON structure. Please try again.");
  }
}

function clampString(val: unknown, fallback: string, maxLen = 500): string {
  if (typeof val !== "string") return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

const app = express();
app.use(express.json({ limit: "2mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

// 1. Prompt -> Complete AI Reel Storyboard
app.post("/api/ai/generate-reel", async (req, res) => {
  if (!ensureApiKey(res)) return;

  const prompt = clampString(req.body?.prompt, "", 1200);
  const language = clampString(req.body?.language, "hinglish", 32);
  const style = clampString(req.body?.style, "viral-hook", 40);
  const targetDuration = clampNumber(req.body?.duration, 30, 10, 60);
  const aspectRatio = ["9:16", "1:1", "16:9"].includes(req.body?.aspectRatio)
    ? req.body.aspectRatio
    : "9:16";

  if (!prompt) {
    res.status(400).json({ error: "Please enter a prompt describing the video you want to create." });
    return;
  }

  const sceneCount = targetDuration <= 18 ? 4 : targetDuration <= 35 ? 5 : targetDuration <= 48 ? 6 : 7;

  const systemInstruction = `You are an elite short-form video director for Instagram Reels, YouTube Shorts, and TikTok.
Create high-retention, punchy, edit-ready video storyboards in the requested language (${language}).
If language is "hinglish", write natural conversational Hindi+English mixed in Roman script (e.g. "Aaj main tumhe ek aisa secret bataunga...").
If language is "hindi", write clear natural Hindi in Devanagari or crisp Roman Hindi matching the user's prompt.
If language is "english", write crisp viral creator English.
Choose backdropKey ONLY from: ${BACKDROP_KEYS.join(", ")}.
Choose motion ONLY from: zoom-in, zoom-out, pan-left, pan-right, punch.
Choose transition ONLY from: fade, slide, zoom, flash, cut.
Choose filterPreset ONLY from: original, cinematic, warm, moody, noir, vibrant, vintage.
Choose musicMood ONLY from: lofi, upbeat, cinematic, phonk, ambient.
Choose captionStyle ONLY from: bold-pop, karaoke, minimal, subtitle-box, editorial.
Make durations add up close to ${targetDuration} seconds.`;

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: systemInstruction,
      input: `Create a ${targetDuration}-second ${aspectRatio} reel plan with ${sceneCount} scenes.
Style: ${style}
Language: ${language}
User prompt: ${prompt}`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            hook: { type: "string" },
            socialCaption: { type: "string" },
            hashtags: { type: "array", items: { type: "string" } },
            filterPreset: { type: "string" },
            musicMood: { type: "string" },
            captionStyle: { type: "string" },
            thumbnailHeadline: { type: "string" },
            thumbnailAccent: { type: "string" },
            thumbnailSubtext: { type: "string" },
            scenes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  captionText: { type: "string" },
                  voiceover: { type: "string" },
                  duration: { type: "number" },
                  backdropKey: { type: "string" },
                  motion: { type: "string" },
                  transition: { type: "string" },
                  overlayTag: { type: "string" },
                },
                required: ["label", "captionText", "voiceover", "duration", "backdropKey", "motion", "transition"],
              },
            },
          },
          required: [
            "title",
            "hook",
            "socialCaption",
            "hashtags",
            "filterPreset",
            "musicMood",
            "captionStyle",
            "thumbnailHeadline",
            "scenes",
          ],
        },
      },
    });

    const parsed = extractJsonObject(interaction.output_text || "{}");
    res.json({ reel: parsed });
  } catch (err) {
    const info = getApiErrorPayload(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 2. Long Video Link / Viral Video URL -> Extract Viral Reel Clips
app.post("/api/ai/clip-link", async (req, res) => {
  if (!ensureApiKey(res)) return;

  const rawUrl = clampString(req.body?.url, "", 600);
  const notes = clampString(req.body?.notes, "", 800);
  const language = clampString(req.body?.language, "hinglish", 32);

  if (!rawUrl && !notes) {
    res.status(400).json({ error: "Please paste a video URL or describe the long video transcript/topic." });
    return;
  }

  let validatedUrl: URL | null = null;
  if (rawUrl) {
    validatedUrl = validatePublicUrl(rawUrl);
    if (!validatedUrl) {
      res.status(400).json({ error: "Please enter a valid public http(s) video or webpage URL." });
      return;
    }
  }

  const promptText = `Analyze this long video or web link and extract 4 viral short-form reel clip concepts (15s to 45s each) ready to edit in a vertical 9:16 video editor.
${validatedUrl ? `Video URL: ${validatedUrl.toString()}` : ""}
${notes ? `Additional context / transcript / instructions from user: ${notes}` : ""}
Output language for hooks, captions, voiceover, and titles: ${language}.

Return ONLY valid JSON matching this exact structure (no markdown fences needed):
{
  "sourceTitle": "string",
  "sourceSummary": "string",
  "clips": [
    {
      "title": "string",
      "startTime": "00:45",
      "endTime": "01:18",
      "duration": 33,
      "angle": "Shock Hook | Story Peak | Hot Take | Actionable Tip",
      "hook": "string",
      "whyItWorks": "string",
      "socialCaption": "string",
      "hashtags": ["#reels", "#viral"],
      "musicMood": "lofi | upbeat | cinematic | phonk | ambient",
      "filterPreset": "original | cinematic | warm | moody | noir | vibrant | vintage",
      "captionStyle": "bold-pop | karaoke | minimal | subtitle-box | editorial",
      "scenes": [
        {
          "label": "Hook",
          "captionText": "string",
          "voiceover": "string",
          "duration": 5,
          "backdropKey": "creator-studio | city-golden | mountain-dawn | minimal-workspace | street-dusk",
          "motion": "zoom-in | zoom-out | pan-left | pan-right | punch",
          "transition": "fade | slide | zoom | flash | cut",
          "overlayTag": "string"
        }
      ]
    }
  ]
}`;

  try {
    const tools: Array<{ type: "url_context" } | { type: "google_search" }> = validatedUrl
      ? [{ type: "url_context" }, { type: "google_search" }]
      : [];

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: promptText,
      system_instruction:
        "You are an expert viral clip editor like OpusClip. If a YouTube or video URL gives limited transcript access, use search context and page metadata faithfully and transparently note the inferred structure in sourceSummary. Always return valid JSON with 4 actionable clip edits.",
      tools: tools.length > 0 ? tools : undefined,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const parsed = extractJsonObject(interaction.output_text || "{}");
    const sources: Array<{ url: string; title?: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === "model_output") {
        for (const block of step.content ?? []) {
          if (block.type === "text") {
            for (const ann of block.annotations ?? []) {
              if (ann.type === "url_citation" && ann.url) {
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    res.json({ result: parsed, sources });
  } catch (err) {
    const info = getApiErrorPayload(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 3. Natural Language AI Edit Command ("jo bolu vo karde")
app.post("/api/ai/edit-command", async (req, res) => {
  if (!ensureApiKey(res)) return;

  const command = clampString(req.body?.command, "", 1000);
  const project = req.body?.project;

  if (!command || !project || typeof project !== "object") {
    res.status(400).json({ error: "Please enter an edit command and ensure a project is loaded." });
    return;
  }

  const systemInstruction = `You are an intelligent CapCut-style AI video editor assistant.
The user will give an edit command in English, Hindi, or Hinglish (for example: "make it faster with dramatic captions", "is reel ko cinematic banao aur music phonk lagao", "add a strong CTA scene at the end", "translate captions to Hindi", "warm sunset vibe karo", "hook aur viral karo").
Modify the provided project JSON faithfully according to their request while preserving every existing scene's id if kept (and generating short string ids for new scenes).
Allowed values:
- aspectRatio: "9:16", "1:1", "16:9"
- filterPreset: "original", "cinematic", "warm", "moody", "noir", "vibrant", "vintage"
- musicMood: "lofi", "upbeat", "cinematic", "phonk", "ambient"
- captionStyle: "bold-pop", "karaoke", "minimal", "subtitle-box", "editorial"
- captionPosition: "top", "center", "bottom"
- backdropKey: ${BACKDROP_KEYS.join(", ")}
- motion: "zoom-in", "zoom-out", "pan-left", "pan-right", "punch"
- transition: "fade", "slide", "zoom", "flash", "cut"
Never strip custom user uploaded video/image references (leave preserveMediaId intact if present).
Return JSON with:
{
  "summary": "Brief friendly explanation of what edits were applied (in the user's language)",
  "changes": ["short bullet 1", "short bullet 2"],
  "project": { ...updated project fields... }
}`;

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: systemInstruction,
      input: `Current project JSON (compact):\n${JSON.stringify(project).slice(0, 12000)}\n\nUser edit command: ${command}`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
      },
    });

    const parsed = extractJsonObject(interaction.output_text || "{}");
    res.json({ edit: parsed });
  } catch (err) {
    const info = getApiErrorPayload(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 4. Viral Thumbnail Ideas Generator
app.post("/api/ai/thumbnail-ideas", async (req, res) => {
  if (!ensureApiKey(res)) return;

  const topic = clampString(req.body?.topic, "", 500);
  const language = clampString(req.body?.language, "hinglish", 32);

  if (!topic) {
    res.status(400).json({ error: "Please provide a topic or reel title." });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "Generate 4 high-click-through-rate thumbnail text overlays for Reels/Shorts/YouTube. Keep headline short (3-5 words max), accentWord (1-2 punchy words inside or beside it), subtext (short curiosity line), badge (1-2 words like SECRET, 2026, FREE, GUIDE), and template (bold-creator | editorial | split-contrast | minimal).",
      input: `Topic: ${topic}\nLanguage: ${language}`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            ideas: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  headline: { type: "string" },
                  accentWord: { type: "string" },
                  subtext: { type: "string" },
                  badge: { type: "string" },
                  template: { type: "string" },
                  accentColor: { type: "string" },
                },
                required: ["headline", "accentWord", "subtext", "badge", "template"],
              },
            },
          },
          required: ["ideas"],
        },
      },
    });

    const parsed = extractJsonObject(interaction.output_text || "{}");
    res.json({ ideas: Array.isArray(parsed.ideas) ? parsed.ideas : [] });
  } catch (err) {
    const info = getApiErrorPayload(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 5. Gemini AI Voiceover TTS (gemini-3.8-flash-lite-tts, returns WAV base64)
app.post("/api/ai/tts", async (req, res) => {
  if (!ensureApiKey(res)) return;

  const text = clampString(req.body?.text, "", 1600);
  const voice = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"].includes(req.body?.voice)
    ? req.body.voice
    : "Puck";
  const style = clampString(req.body?.style, "Energetic, clear short-form video creator narration", 120);
  const language = clampString(req.body?.language, "en-IN", 16);

  if (!text) {
    res.status(400).json({ error: "No narration text provided for voiceover." });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text,
          annotations: [
            {
              type: "speech_metadata",
              style,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "Voiceover model did not return audio data." });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
    });
  } catch (err) {
    const info = getApiErrorPayload(err);
    res.status(info.status).json({ error: info.message });
  }
});

// Serve Vite in dev or built static bundle in prod
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CutFree Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
