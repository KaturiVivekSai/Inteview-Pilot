import { apiPostJson } from './api';
import type { SpeechMetrics } from '../types';

const FILLER_PATTERNS = [
  /\bum+\b/gi,
  /\buh+\b/gi,
  /\berm?\b/gi,
  /\blike\b/gi,
  /\byou know\b/gi,
  /\bbasically\b/gi,
  /\bactually\b/gi,
  /\bliterally\b/gi,
  /\bsort of\b/gi,
  /\bkind of\b/gi,
];

export function analyzeSpeechTranscript(
  transcript: string,
  durationSeconds: number,
  pauseCount: number
): SpeechMetrics {
  const clean = transcript.trim();
  const words = clean ? clean.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const effectiveSec = Math.max(1, Math.round(durationSeconds));
  const wordsPerMinute = wordCount > 0 ? Math.round((wordCount / effectiveSec) * 60) : 0;

  const fillerWordsFound: string[] = [];
  let fillerWordCount = 0;

  for (const regex of FILLER_PATTERNS) {
    const matches = clean.match(regex);
    if (matches && matches.length > 0) {
      fillerWordCount += matches.length;
      const sample = matches[0].toLowerCase();
      if (!fillerWordsFound.includes(sample)) {
        fillerWordsFound.push(sample);
      }
    }
  }

  let clarityNote = 'Balanced pacing and concise phrasing.';
  if (wordsPerMinute > 175) {
    clarityNote = 'Speaking pace is slightly fast (>175 WPM). Slowing down improves technical clarity.';
  } else if (wordsPerMinute > 0 && wordsPerMinute < 95) {
    clarityNote = 'Speaking pace is deliberate (<95 WPM). Shortening long pauses keeps momentum steady.';
  }
  if (fillerWordCount >= 4) {
    clarityNote += ` Detected ${fillerWordCount} filler words (${fillerWordsFound.join(', ')}).`;
  }

  return {
    durationSeconds: effectiveSec,
    wordCount,
    wordsPerMinute,
    fillerWordCount,
    fillerWordsFound,
    pauseCount: Math.max(0, Math.round(pauseCount)),
    clarityNote,
  };
}

let activeAudioElement: HTMLAudioElement | null = null;

export function stopInterviewerSpeech() {
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakInterviewerText(
  text: string,
  preferGeminiTts = true
): Promise<void> {
  stopInterviewerSpeech();
  if (!text.trim()) return;

  if (preferGeminiTts) {
    try {
      const res = await apiPostJson<{ audioBase64: string; mimeType: string }>('/api/speech/tts', {
        text: text.slice(0, 900),
      });
      if (res.audioBase64) {
        const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
        activeAudioElement = audio;
        await audio.play();
        return;
      }
    } catch {
      // Fall back gracefully to browser speechSynthesis
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  }
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function createBrowserSpeechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  const instance = new Ctor();
  instance.continuous = true;
  instance.interimResults = true;
  instance.lang = 'en-US';
  return instance;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
