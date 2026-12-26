import { browserModels } from "./data";
import { playgroundRunConfig, playgroundTaskFor } from "@/components/playground/registry";
import type { PlaygroundTask } from "@/components/playground/types";

const tasks = [
  {
    modelId: "modnet",
    runner: "rmbg" as PlaygroundTask,
    eyebrow: "Offline cutout · PNG alpha · No upload",
    title: "Remove a portrait background",
    h1: "Cut out a portrait background in your browser",
    seoTitle: "Private portrait background remover in browser · localmodel.run",
    description:
      "Remove a portrait background and download a transparent PNG without uploading your photo to a server. Runs locally in the tab with MODNet.",
    summary:
      "Drop in a headshot, inspect the edges, and save a transparent PNG. Your photo never leaves this tab, so it works for client portraits, ID-style crops, and slide decks you would rather not upload.",
    bestFor: [
      "Headshots for team pages, speaker bios, and slide decks",
      "Photos you cannot send to a third-party cloud remover",
      "Quick cutouts when you do not want to open Photoshop or pay credits",
    ],
    skipIf: [
      "You are cutting out products, cars, or furniture instead of a person",
      "The subject has wispy hair against a busy background and needs pixel-perfect masking",
    ],
    privacyProof:
      "The model downloads from Hugging Face once you click Remove background. Every pixel of your photo is processed locally in this tab.",
    steps: [
      "Pick a portrait photo (or load the sample) to preview it before downloading any model files.",
      "Press Remove background to fetch MODNet and generate the cutout on your device.",
      "Inspect the shoulders and hairline, then download the transparent PNG.",
    ],
    caveat:
      "MODNet is tuned for human portraits. Flyaway hair, glasses, and cluttered backgrounds may need a quick manual touch-up.",
    package: "@huggingface/transformers",
    docs: "https://huggingface.co/docs/transformers.js/api/pipelines#module_pipelines.BackgroundRemovalPipeline",
    code: `import { pipeline } from "@huggingface/transformers";

const removeBackground = await pipeline("background-removal", "Xenova/modnet", {
  device: "wasm",
  dtype: "uint8",
});

// imageUrl: an object URL from a local File, or a same-origin image URL.
export async function cutout(imageUrl) {
  const result = await removeBackground(imageUrl);
  const image = Array.isArray(result) ? result[0] : result;
  return image.toBlob("image/png");
}`,
  },
  {
    modelId: "whisper-tiny",
    runner: "asr" as PlaygroundTask,
    eyebrow: "Offline STT · Speech to text · No upload",
    title: "Turn speech into text",
    h1: "Transcribe speech to text in your browser",
    seoTitle: "Private speech-to-text in browser (Whisper) · localmodel.run",
    description:
      "Transcribe voice notes right in your browser with Whisper Tiny. No account, no cloud API, and no audio uploaded to a server.",
    summary:
      "Record a short voice note or run the sample clip, read the transcript, and copy or download plain text. Audio stays inside your browser tab, so rough memos and private quotes stay on your machine.",
    bestFor: [
      "Turning a quick voice memo into text before you forget the wording",
      "Drafting transcripts for private notes you do not want sent to a cloud API",
      "Testing client-side speech recognition before shipping Whisper in your own app",
    ],
    skipIf: [
      "You need accurate punctuation on hour-long meetings or multi-speaker calls",
      "The room is noisy or full of rare names, acronyms, and heavy crosstalk",
    ],
    privacyProof:
      "Whisper Tiny downloads from Hugging Face only after you press Run. Your microphone recording is transcribed inside this tab and never uploaded.",
    steps: [
      "Press Run to download Whisper Tiny into your browser cache.",
      "Record a clear clip from your microphone and hit Stop and transcribe, or test the built-in sample.",
      "Skim the text for names and numbers, then copy it or save a .txt file.",
    ],
    caveat:
      "Whisper Tiny trades accuracy for speed and a smaller download. Expect occasional errors on proper nouns, strong accents, and background noise; proofread before publishing.",
    package: "@huggingface/transformers",
    docs: "https://huggingface.co/docs/transformers.js/api/pipelines#module_pipelines.AutomaticSpeechRecognitionPipeline",
    code: `import { pipeline } from "@huggingface/transformers";

const transcriber = await pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny", {
  device: "wasm",
  dtype: "fp32",
});

// audioUrl: an object URL from a local audio File, or a same-origin audio URL.
export async function transcribe(audioUrl) {
  const result = await transcriber(audioUrl);
  return result.text;
}`,
  },
  {
    modelId: "kokoro-82m",
    runner: "tts" as PlaygroundTask,
    eyebrow: "Offline TTS · Text to speech · WAV export",
    title: "Turn text into speech",
    h1: "Generate speech from text in your browser",
    seoTitle: "Private text-to-speech in browser (Kokoro WAV) · localmodel.run",
    description:
      "Generate natural English speech and download a WAV file directly in your browser using Kokoro 82M. No API key, no credits, no upload.",
    summary:
      "Paste a short script, pick an English voice, play it back, and save a clean WAV file. Everything synthesizes locally in the tab with no signup wall or per-character billing.",
    bestFor: [
      "Listening to your own draft aloud to catch stiff sentences before hitting publish",
      "Creating scratch voiceovers for product demos, tutorials, or prototypes",
      "Generating short English audio clips without creating an API key or paying per character",
    ],
    skipIf: [
      "You need non-English languages or custom cloned voices",
      "You are rendering a full audiobook or long podcast chapter in one pass",
    ],
    privacyProof:
      "Kokoro 82M downloads from Hugging Face once you press Run. The text you type and the WAV you generate stay on your device.",
    steps: [
      "Press Run to load Kokoro 82M into your browser tab.",
      "Type or paste a short English passage, choose a voice, and press Speak.",
      "Listen back for pacing and pronunciation, then download the WAV file.",
    ],
    caveat:
      "The built-in voices are English only. Unusual names, abbreviations, and numbers can sound flat, so test a sentence or two before exporting a longer script.",
    package: "kokoro-js",
    docs: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX",
    code: `import { KokoroTTS } from "kokoro-js";

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
  device: "wasm",
  dtype: "q8",
});

export async function speak(text) {
  const audio = await tts.generate(text, { voice: "af_heart" });
  return audio.toBlob();
}`,
  },
];

export const localTasks = tasks.map((task) => {
  const model = browserModels.find((row) => row.id === task.modelId);
  if (!model || playgroundTaskFor(model) !== task.runner) {
    throw new Error(`Local task has no supported runner: ${task.modelId}`);
  }
  return { ...task, model, run: playgroundRunConfig(model), href: `/browser/${model.id}` };
});
