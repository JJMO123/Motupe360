import { GoogleGenAI, type Part } from '@google/genai';
import { ApiRequestError } from './_analyzePlaceService.js';

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const MAX_TTS_TEXT_CHARS = 2200;
const MAX_MEMORY_CACHE_ENTRIES = 30;

const memoryAudioCache = new Map<string, string>();
let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

type TtsSpeechPart = Part & {
  speechMetadata?: {
    style?: string;
  };
};

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new ApiRequestError(
      503,
      'Falta configurar GEMINI_API_KEY en el servidor para generar audioguías con voz neuronal.'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function clampSpeechText(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_TTS_TEXT_CHARS) return clean;
  const sliced = clean.slice(0, MAX_TTS_TEXT_CHARS);
  const lastPeriod = Math.max(
    sliced.lastIndexOf('.'),
    sliced.lastIndexOf('!'),
    sliced.lastIndexOf('?')
  );
  if (lastPeriod > MAX_TTS_TEXT_CHARS * 0.6) {
    return sliced.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 0 ? sliced.slice(0, lastSpace) : sliced).trim();
}

export type SynthesizeTourAudioInput = {
  text: string;
  lang?: string;
  placeId?: string;
};

export type SynthesizeTourAudioResult = {
  audioBase64: string;
  mimeType: 'audio/wav';
  cached: boolean;
};

export async function synthesizeTourAudio(
  input: SynthesizeTourAudioInput
): Promise<SynthesizeTourAudioResult> {
  const cleanText = clampSpeechText(typeof input.text === 'string' ? input.text : '');
  if (cleanText.length < 5) {
    throw new ApiRequestError(400, 'El texto de la audioguía es demasiado corto.');
  }

  const normalizedLang = input.lang === 'en' ? 'en' : 'es';
  const safePlaceId = typeof input.placeId === 'string' ? input.placeId.trim().slice(0, 64) : '';
  const cacheKey = `${normalizedLang}::${safePlaceId}::${cleanText.slice(0, 240)}`;

  const existing = memoryAudioCache.get(cacheKey);
  if (existing) {
    // Refresh LRU order
    memoryAudioCache.delete(cacheKey);
    memoryAudioCache.set(cacheKey, existing);
    return {
      audioBase64: existing,
      mimeType: 'audio/wav',
      cached: true,
    };
  }

  const ai = getTtsClient();
  const voiceName = normalizedLang === 'en' ? 'Aoede' : 'Kore';
  const style =
    normalizedLang === 'en'
      ? 'Warm, natural, well-paced cultural tour guide narration in clear English.'
      : 'Narración cálida, natural y pausada de guía turístico cultural peruano en español.';

  const speechPart: TtsSpeechPart = {
    text: cleanText,
    speechMetadata: { style },
  };

  const response = await ai.models.generateContent({
    model: TTS_MODEL,
    contents: [
      {
        role: 'user',
        parts: [speechPart],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  let audioBase64 = '';
  for (const part of parts) {
    if (part.inlineData?.data) {
      audioBase64 = part.inlineData.data;
      break;
    }
  }

  if (!audioBase64) {
    throw new ApiRequestError(502, 'No se pudo generar el audio neuronal en este momento.');
  }

  if (memoryAudioCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryAudioCache.keys().next().value;
    if (oldestKey) {
      memoryAudioCache.delete(oldestKey);
    }
  }
  memoryAudioCache.set(cacheKey, audioBase64);

  return {
    audioBase64,
    mimeType: 'audio/wav',
    cached: false,
  };
}
