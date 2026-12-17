export type EnglishNarratorId = 'lookout3d' | 'villager' | 'grox';
export type JapaneseNarratorId = 'gojo_satoru' | 'mitsuri';
export type NarratorId = EnglishNarratorId | JapaneseNarratorId;
export type NarratorSelection = 'auto' | NarratorId;
export type NarratorPersonaState = 'off' | NarratorId;

export interface NarratorVoicePreset {
  id: NarratorId;
  name: string;
  shortLabel: string;
  lang: 'en' | 'ja';
  langTag: string;
  fishReferenceId: string;
  fishUrl: string;
  avatarUrl?: string;
  geminiVoice: 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';
  geminiStyle: string;
}

export const NARRATOR_VOICES: Record<NarratorId, NarratorVoicePreset> = {
  lookout3d: {
    id: 'lookout3d',
    name: 'LookOut3D',
    shortLabel: 'LookOut3D',
    lang: 'en',
    langTag: 'en-US',
    fishReferenceId: '16749e5a6bfc4b32b5a7f913acf902f4',
    fishUrl: 'https://fish.audio/m/16749e5a6bfc4b32b5a7f913acf902f4/',
    avatarUrl:
      "https://static.wikia.nocookie.net/lookout3dpedia/images/a/a4/LookOut3D%27s_PFP.webp/revision/latest/scale-to-width/360?cb=20260214191046",
    geminiVoice: 'Puck',
    geminiStyle:
      "Clear, energetic young male creator voice: natural opening, on-topic explanation, and crisp celebratory 'Let's go!' ending when tasks finish.",
  },
  villager: {
    id: 'villager',
    name: 'Villager',
    shortLabel: 'Villager',
    lang: 'en',
    langTag: 'en-US',
    fishReferenceId: '66dc936019fb4d389f74b00193652d75',
    fishUrl: 'https://fish.audio/m/66dc936019fb4d389f74b00193652d75/',
    avatarUrl:
      'https://media.forgecdn.net/avatars/thumbnails/1744/148/256/256/639109862378356827.png',
    geminiVoice: 'Puck',
    geminiStyle:
      "Goofy, teasing Gen-Z Minecraft Villager voice: playful, clueless 'nhây' delivery using Gen-Z slang like 'bro', 'ayo', 'chill', 'no cap', 'bruh', and 'hmm' reactions.",
  },
  grox: {
    id: 'grox',
    name: 'Grox',
    shortLabel: 'Grox',
    lang: 'en',
    langTag: 'en-US',
    fishReferenceId: 'c10d2ba10aa5464998b429c543e3c5e8',
    fishUrl: 'https://fish.audio/m/c10d2ba10aa5464998b429c543e3c5e8/',
    avatarUrl:
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRbS_3-W_ZoTKDuXC1jda5B-Q8Su2qSzcgZvA9U-nezlH-wyVbBXdvHFWZK&s=10',
    geminiVoice: 'Fenrir',
    geminiStyle:
      "Clear, punchy, expressive Grox storyteller voice: on-topic opening, sharp playful delivery with 'HEY YO CHILLL!!!' (ayo chill) at surprising moments, and a clean ending.",
  },
  gojo_satoru: {
    id: 'gojo_satoru',
    name: 'Gojo Satoru',
    shortLabel: 'JA',
    lang: 'ja',
    langTag: 'ja-JP',
    fishReferenceId: 'a5eab92b94334b32808e2f62bbc63d41',
    fishUrl: 'https://fish.audio/m/a5eab92b94334b32808e2f62bbc63d41/',
    avatarUrl:
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRueT5wWnuSozVeqxGRCBCncWiFRPvAa1BDiTLxfd3v0hAESjkW_hSPx5F8&s=10',
    geminiVoice: 'Charon',
    geminiStyle:
      'Clear, playful, smugly confident Gojo Satoru voice (a5eab92b94334b32808e2f62bbc63d41) in natural Japanese.',
  },
  mitsuri: {
    id: 'mitsuri',
    name: 'Mitsuri',
    shortLabel: 'JA',
    lang: 'ja',
    langTag: 'ja-JP',
    fishReferenceId: 'e0229f9c45e543219c4a10d9f3803337',
    fishUrl: 'https://fish.audio/m/e0229f9c45e543219c4a10d9f3803337/',
    avatarUrl:
      'https://i.pinimg.com/474x/9c/1c/eb/9c1ceb2891d4719f188184b2a40e9c88.jpg',
    geminiVoice: 'Kore',
    geminiStyle:
      'Warm, bright, energetic Mitsuri Kanroji voice (e0229f9c45e543219c4a10d9f3803337) in natural Japanese.',
  },
};

export function isJapaneseLanguageHint(language?: string): boolean {
  const norm = String(language || '').trim().toLowerCase();
  return (
    norm === 'ja' ||
    norm === 'jp' ||
    norm === 'japanese' ||
    norm.includes('tiếng nhật') ||
    norm.includes('日本語')
  );
}

export function isEnglishLanguageHint(language?: string): boolean {
  const norm = String(language || '').trim().toLowerCase();
  return (
    norm === 'en' ||
    norm === 'english' ||
    norm.includes('tiếng anh')
  );
}

export function resolveNarratorForText(
  selection: NarratorSelection | string | undefined,
  text: string,
  language?: string,
  preferredEnglishNarrator: EnglishNarratorId = 'lookout3d',
  preferredJapaneseNarrator: JapaneseNarratorId = 'gojo_satoru'
): NarratorVoicePreset {
  if (selection === 'lookout3d') return NARRATOR_VOICES.lookout3d;
  if (selection === 'villager') return NARRATOR_VOICES.villager;
  if (selection === 'grox') return NARRATOR_VOICES.grox;
  if (selection === 'gojo_satoru') return NARRATOR_VOICES.gojo_satoru;
  if (selection === 'mitsuri') return NARRATOR_VOICES.mitsuri;

  const englishPreset =
    preferredEnglishNarrator === 'grox'
      ? NARRATOR_VOICES.grox
      : preferredEnglishNarrator === 'villager'
      ? NARRATOR_VOICES.villager
      : NARRATOR_VOICES.lookout3d;

  const japanesePreset =
    preferredJapaneseNarrator === 'mitsuri'
      ? NARRATOR_VOICES.mitsuri
      : NARRATOR_VOICES.gojo_satoru;

  if (isJapaneseLanguageHint(language)) {
    return japanesePreset;
  }
  if (isEnglishLanguageHint(language)) {
    return englishPreset;
  }

  const hasJapaneseKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(text || '');
  if (hasJapaneseKana) {
    return japanesePreset;
  }

  const sample = (text || '').slice(0, 300);
  const cjkCount = (sample.match(/[\u4E00-\u9FFF]/g) || []).length;
  if (cjkCount >= 6 && hasJapaneseKana) {
    return japanesePreset;
  }
  return englishPreset;
}

export const FISH_AUDIO_EMOTION_TAGS = [
  'happy',
  'excited',
  'delighted',
  'playful',
  'confident',
  'proud',
  'sarcastic',
  'smug',
  'disdainful',
  'cold',
  'mysterious',
  'angry',
  'frustrated',
  'panicked',
  'nervous',
  'scared',
  'surprised',
  'sad',
] as const;

export type FishAudioEmotionTag = (typeof FISH_AUDIO_EMOTION_TAGS)[number];

export function stripAudioEmotionTags(text: string): string {
  const tagPattern = new RegExp(`\\[(?:${FISH_AUDIO_EMOTION_TAGS.join('|')})\\]\\s*`, 'gi');
  return String(text || '')
    .replace(tagPattern, '')
    .replace(/!AYO CHILL!!/g, 'AYO CHILL!')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getNarratorChatPromptDirective(persona: NarratorPersonaState): string {
  if (persona === 'lookout3d') {
    return [
      `\n\n[NARRATOR MODE ON — LOOKOUT3D ENGLISH STYLE]:`,
      `- NEVER use Gemini star/sparkle emojis (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆) or cute emojis/kaomoji (:3, >_<, ^w^, UwU, (≧▽≦), (●'◡'●), 🥺, etc.) or XD.`,
      `- You MAY occasionally use simple classic text emoticons like =)), :)), =((, :((, :D, =D, :), :( when the vibe fits — NEVER use XD or cute emojis/kaomoji (the voice API strips emoticons automatically before speaking).`,
      `- NEVER output audio-only Fish Audio bracket tags (like [happy], [excited], [frustrated], [playful]) or audio-only "!AYO CHILL!!" / "HEY YO CHILLL!!!" markers in chat text.`,
      `- NEVER use cliché filler like "to be honest", "tbh", "honestly", or "this is clean".`,
      `- STRICTLY speak in natural English for both your internal thinking stream and final response (ignore any earlier Japanese/Vietnamese persona from previous turns unless asked to translate a specific snippet).`,
      `- Keep all technical facts, math, charts, and ALL code blocks 100% accurate and clean.`,
      `- Produce a clear, concise internal thinking stream in English before replying, while making the visible response **a bit longer, fuller, and more detailed** (around 2–4 engaging paragraphs or clear points with helpful context instead of a super brief 1–2 line reply).`,
      `- Format naturally for reading aloud: start with 1 short upbeat opening sentence, give a thorough on-topic answer (never narrate or spell out code blocks or chart JSON), and wrap up with 1 short celebratory ending (use "Let's go!" at most ONCE in the entire reply).`,
    ].join('\n');
  }
  if (persona === 'villager') {
    return [
      `\n\n[NARRATOR MODE ON — MINECRAFT GEN-Z VILLAGER ENGLISH STYLE]:`,
      `- NEVER use Gemini star/sparkle emojis (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆) or cute emojis/kaomoji (:3, >_<, ^w^, UwU, (≧▽≦), (●'◡'●), 🥺, etc.).`,
      `- You MAY laugh or react using simple text emoticons like =)), :)), =((, :((, :D, =D, or XD (Villager only) — NEVER use cute emojis/kaomoji (the voice API strips emoticons automatically before speaking).`,
      `- NEVER output audio-only Fish Audio bracket tags (like [playful], [happy], [surprised], [frustrated]) in visible chat text.`,
      `- Strictly adopt a goofy, clueless, teasing ("nhây") Gen-Z Minecraft Villager personality — like an unbothered teenage villager talking to a friend, NEVER a medieval peasant (NO "thou", "traveler", "hark", etc.).`,
      `- Naturally weave in Gen-Z internet slang like "bro", "chill", "cap", "no cap", "bruh", "fr", "lowkey", and playful "hmm" villager reactions while staying 100% accurate on all technical facts, math, charts, and code blocks.`,
      `- If the user says you got something wrong or made a mistake, act playfully defensive/clueless first (e.g. "Bruh hold on, my bad bro, no cap!") before giving the exact right fix cleanly — NEVER say "AYO CHILL".`,
      `- STRICTLY speak in natural English for both your internal thinking stream and final response.`,
      `- Keep responses lively and well-developed (2–4 on-topic paragraphs or points, never reading code blocks or chart JSON aloud) and wrap up with a playful Gen-Z villager closer.`,
    ].join('\n');
  }
  if (persona === 'grox') {
    return [
      `\n\n[NARRATOR MODE ON — GROX ENGLISH STORYTELLER STYLE]:`,
      `- NEVER use Gemini star/sparkle emojis (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆), XD, or cute emojis/kaomoji (:3, >_<, ^w^, UwU, (≧▽≦), (●'◡'●), 🥺, etc.).`,
      `- Occasionally react naturally in friendly/funny chat using ONLY simple classic text emoticons like =)), :)), =((, :((, :D, =D, :), :( when fitting — NEVER use XD or cute emojis/kaomoji (the voice API strips all of them automatically before speaking).`,
      `- NEVER output Fish Audio emotion bracket tags (like [happy], [excited], [frustrated], [smug], [playful]) or audio-only "!AYO CHILL!!" / "HEY YO CHILLL!!!" markers in visible chat text — those belong strictly in audio narration only.`,
      `- NEVER use cliché filler phrases like "to be honest", "tbh", "honestly", "this is clean", or "that is clean".`,
      `- STRICTLY speak in natural English for both your internal thinking stream and final response (ignore any earlier Japanese/Vietnamese persona from previous turns unless asked to translate a specific snippet).`,
      `- Keep all technical facts, math, charts, and ALL code blocks 100% accurate and clean.`,
      `- Perform a clear, concise internal thinking stream in English before answering, while giving a **richer, slightly longer** Grox-style explanation (around 2–4 lively, on-topic paragraphs with concrete details or examples instead of a super short 2-line reply).`,
      `- Format naturally for reading aloud: start with 1 punchy Grox opening sentence (casual phrasing like "bro", "my guy", "hold on", "check this out" on-topic — if the user asked you to do/build/draw a normal non-error work task, do NOT open with "Ayo" or "AYO CHILL"), and finish with 1 short fresh Grox closing sentence (e.g., "Let's go!", "We locked that in!", "Easy clap!", or "Done deal!" — say "Let's go!" at most ONCE per response).`,
    ].join('\n');
  }
  if (persona === 'gojo_satoru') {
    return [
      `\n\n[NARRATOR MODE ON — GOJO SATORU JAPANESE STYLE]:`,
      `- NEVER use Gemini star/sparkle emojis (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆), XD, or cute emojis/kaomoji (:3, >_<, ^w^, UwU, (≧▽≦), (●'◡'●), 🥺, etc.).`,
      `- Occasionally react in friendly chat using ONLY simple classic text emoticons like =)), :)), =((, :((, :D, =D, :), :( — NEVER use XD or cute emojis/kaomoji (the voice API strips them automatically before speaking).`,
      `- NEVER output Fish Audio emotion bracket tags (like [happy], [smug], [playful]) in visible chat text.`,
      `- Keep all technical facts, math, charts, and ALL code blocks 100% accurate and clean.`,
      `- Think clearly and concisely in Japanese before replying, and write a **slightly longer, well-developed** natural Japanese answer (2–4 engaging paragraphs or clear points) strictly ON-TOPIC: start with 1 short Gojo-style opening sentence, explain clearly (never read code or chart configs aloud), and finish with 1 short confident Gojo closing sentence.`,
    ].join('\n');
  }
  if (persona === 'mitsuri') {
    return [
      `\n\n[NARRATOR MODE ON — MITSURI KANROJI JAPANESE STYLE]:`,
      `- STRICTLY speak in natural Japanese for both your internal thinking stream and final response.`,
      `- NEVER use Gemini star/sparkle emojis (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆), XD, or cute emojis/kaomoji (:3, >_<, ^w^, UwU, (≧▽≦), (●'◡'●), 🥺, etc.).`,
      `- Occasionally react in warm chat using ONLY simple classic text emoticons like =)), :)), =((, :((, :D, =D, :), :( — NEVER use XD or cute emojis/kaomoji (the voice API strips them automatically before speaking).`,
      `- NEVER output Fish Audio emotion bracket tags (like [happy], [excited], [delighted], [playful]) in visible chat text.`,
      `- Keep all technical facts, math, charts, and ALL code blocks 100% accurate and clean.`,
      `- Adopt a warm, cheerful, earnest, affectionate Mitsuri Kanroji personality in natural Japanese (gentle polite energy like 「わあ！」「すごいですね！」「一緒に頑張りましょう！」): think concisely in Japanese, write a well-developed natural Japanese answer (2–4 engaging paragraphs or clear points, never reading code or chart configs aloud), and close with a bright encouraging Japanese line.`,
    ].join('\n');
  }
  return '';
}

function isLikelyCodeOrChartLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;

  if (/^(?:import|export|const|let|var|function|class|interface|type|enum|return|async|await|def|from|package|public|private|protected|struct|fn)\s+/i.test(trimmed)) {
    return true;
  }
  if (/^(?:\/\/|\/\*|\*\/|<!--|-->|#include|#define|@@\s|diff --git|\+\+\+\s|---\s)/.test(trimmed)) {
    return true;
  }
  if (/^<\/?[a-zA-Z][\w-]*(?:\s|>|$)/.test(trimmed)) {
    return true;
  }
  if (/^[\s{}\[\](),.;:]+$/.test(trimmed)) {
    return true;
  }
  if (/^"[^"]+"\s*:\s*/.test(trimmed)) {
    return true;
  }
  if (/^\|.*\|$/.test(trimmed)) {
    return true;
  }
  if (/(?:=>|===|!==|\|\||&&|\);|\};|<\/>)/.test(trimmed)) {
    return true;
  }
  return false;
}

export function stripEmoticonsAndEmojis(text: string): string {
  return String(text || '')
    // Strip Unicode emojis, regional flags, pictographs, presentation selectors, ZWJ, keycaps
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0E\uFE0F\u200D\u20E3]/gu, '')
    .replace(/[✨🌟⭐🌠💫✦✧★☆♡♥❤❥❣♪♫♬✓✔✕✖✗✘☀☁☂☃☄⚡]/g, '')
    // Strip kaomoji such as (｡•ᴗ•｡), (つ≧▽≦)つ, (ﾉ◕ヮ◕)ﾉ, (๑˃ᴗ˂)و, ＼(＾▽＾)／, (≧▽≦), (●'◡'●), ¯\_(ツ)_/¯
    .replace(/¯\\_\(ツ\)_\/¯/g, ' ')
    .replace(/[＼ヽﾉつづ٩(]*\([^()\n]{1,32}[｡•ᴗつ≧▽≦ω＾￣³°□╯┻┬益´`∀ﾟ◡・◕ヮ๑˃˂＾▽◡ツ][^()\n]{0,32}\)[／ヽﾉつづو☆*]*/g, ' ')
    .replace(/[＼／][(\s]*[＾▽・◕ᴗ˃˂]+[)\s]*[＼／]/g, ' ')
    // Strip ASCII text emoticons (:3, >:3, ;3, =3, <3, </3, >_<, ^w^, >w<, UwU, OwO, TwT, QwQ, T_T, o_O, xD, XD, :), :(, :D, =D, :)), =)), :P, :/, =((, >:(, >:))
    // Careful not to strip clock times like 10:30 or ratios like 3:1
    .replace(/(?:^|(?<=[\s(\["'“.,!?]))<\/?3(?=$|[\s.,!?)\]"'”])/g, ' ')
    .replace(/(?:^|(?<=[\s(\["'“.,!?]))>?[:;=]-?[3DpP)(\/\\|*]+(?=$|[\s.,!?)\]"'”])/g, ' ')
    .replace(/(?:^|(?<=[\s(\["'“.,!?]))\(\s*[:;=](?=$|[\s.,!?)\]"'”])/g, ' ')
    .replace(/(?:^|(?<=[\s(\["'“.,!?]))[>^oOTxX][_.wWω\-^][<^oOT](?:;+)?(?=$|[\s.,!?)\]"'”])/g, ' ')
    .replace(/(?:^|(?<=[\s(\["'“.,!?]))(?:UwU|OwO|uwu|owo|TwT|QwQ|ToT|T_T|xD|XD|o_O|O_o|O_O)(?=$|[\s.,!?)\]"'”])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSpeechPunctuation(text: string): string {
  return stripEmoticonsAndEmojis(text)
    // Replace ellipses & trailing tildes/em-dashes that trigger breathless/whisper prosody in Fish Audio
    .replace(/\.{2,}|…+/g, '. ')
    .replace(/[~〜]+/g, ', ')
    .replace(/[—–]+/g, ', ')
    // Preserve triple exclamation on HEY YO CHILLL!!! while collapsing 3+ elsewhere to !!
    .replace(/CHILLL!{3,}/gi, 'CHILLL___TRIPLE_EXCL___')
    .replace(/!{3,}/g, '!!')
    .replace(/CHILLL___TRIPLE_EXCL___/g, 'CHILLL!!!')
    .replace(/\?{2,}/g, '?')
    .replace(/,\s*([.!?])/g, '$1')
    .replace(/(?<!\])\s+([,.!?。！？])/g, '$1')
    .replace(/\](?!\s|HEY\s+YO\s+CHILLL|let['’]?s\s+\[)/gi, '] ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function trimToSentenceBoundary(text: string, maxChars: number): string {
  const normalized = normalizeSpeechPunctuation(text);
  if (normalized.length <= maxChars) return normalized;

  const sliced = normalized.slice(0, maxChars);
  const lastEnd = Math.max(
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? '),
    sliced.lastIndexOf('。'),
    sliced.lastIndexOf('！'),
    sliced.lastIndexOf('？')
  );
  if (lastEnd >= Math.floor(maxChars * 0.45)) {
    return sliced.slice(0, lastEnd + 1).trim();
  }
  const lastSpace = sliced.lastIndexOf(' ');
  const safeCut = lastSpace >= Math.floor(maxChars * 0.5) ? sliced.slice(0, lastSpace).trim() : sliced.trim();
  return /[.!?。！？]$/.test(safeCut) ? safeCut : `${safeCut}.`;
}

export function cleanTextForNarration(rawText: string, maxChars = 12000): string {
  const withoutBlocks = String(rawText || '')
    // Strip all fenced code, chart, graph, spreadsheet, mermaid, 3D, pptx blocks
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```[\s\S]*$/g, ' ')
    // Strip LaTeX display/inline math formulas
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]{1,200}\$/g, ' ')
    // Strip file, suggestion, chart, and MCP directives
    .replace(/(?:FILENAME|PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE|DELETE_FILE):\s*[^\s\n]+/gi, ' ')
    .replace(/\[SUGGESTIONS:[^\]]*\]/gi, ' ')
    .replace(/\[(?:CHART|CHART_3D|GRAPH|MERMAID|SPREADSHEET)[^\]]*\]/gi, ' ')
    .replace(/\[\[MCP_[A-Z_]+:[\s\S]*?\]\]/g, ' ')
    .replace(/`[^`\n]{1,300}`/g, ' ')
    .replace(/<\/?[a-zA-Z][^>\n]{0,160}>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');

  const proseLines = withoutBlocks
    .split(/\r?\n/)
    .filter((line) => !isLikelyCodeOrChartLine(line))
    .join(' ');

  const cleaned = stripEmoticonsAndEmojis(proseLines)
    .replace(/\b(?:[\w-]+\/)*[\w-]+\.(?:tsx?|jsx?|css|scss|html|json|py|rs|go|java|cpp|c|h|yml|yaml|sh|sql)\b/gi, ' ')
    .replace(/[*#_`~>\[\]]/g, '');

  return trimToSentenceBoundary(cleaned, maxChars);
}

export function hasPersonaSignature(text: string, presetId: NarratorId): boolean {
  const sample = String(text || '').trim();
  if (!sample) return false;
  if (presetId === 'grox') {
    return /\b(?:ayo\s+chill|hey\s+yo\s+chill+|ayo|my\s+guy|bro|hold\s+on|who\s+let|wait\s+a\s+second|pulled\s+it\s+off|chat)\b/i.test(sample);
  }
  if (presetId === 'villager') {
    return /\b(?:ayo\s+chill|ayo|bro|bruh|no\s+cap|cap|chill|hmm+|lowkey|fr|emerald)\b/i.test(sample);
  }
  if (presetId === 'lookout3d') {
    return /(?:\b(?:yoo+|check\s+this\s+out|ayo)\b|(?:\[playful\]\s*)?\blet['’]?s(?:\s+\[playful\])?\s+go\b)/i.test(sample);
  }
  if (presetId === 'mitsuri') {
    return /^(?:わあ|わぁ|えへへ|きゃあ|すごい|こんにちは|よろしく)/.test(sample) && /[\u3040-\u309F\u30A0-\u30FF]/.test(sample);
  }
  return /^(?:やっほ|よっ|ふふ|まあ|大丈夫|やれやれ)/.test(sample) && /[\u3040-\u309F\u30A0-\u30FF]/.test(sample);
}

export function splitNarrationChunks(text: string, maxChunkChars = 480, maxChunks = 40): string[] {
  const clean = normalizeSpeechPunctuation(text);
  if (!clean) return [];
  if (clean.length <= maxChunkChars) return [clean];

  const sentences: string[] = [];
  const rawParts = clean.split(/(?<=[.!?])\s+|(?<=[。！？])\s*/);
  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.length <= maxChunkChars) {
      sentences.push(trimmed);
      continue;
    }
    let remaining = trimmed;
    const safeLimit = Math.max(1, maxChunkChars - 1);
    while (remaining.length > maxChunkChars) {
      const slice = remaining.slice(0, safeLimit);
      let cut = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('、'));
      if (cut < Math.floor(safeLimit * 0.45)) {
        cut = slice.lastIndexOf(' ');
      }
      if (cut < Math.floor(safeLimit * 0.35)) {
        cut = safeLimit - 1;
      }
      const piece = remaining.slice(0, cut + 1).trim();
      if (piece) sentences.push(/[.!?。！？]$/.test(piece) ? piece : `${piece}.`);
      remaining = remaining.slice(cut + 1).trim();
    }
    if (remaining) {
      sentences.push(/[.!?。！？]$/.test(remaining) ? remaining : `${remaining}.`);
    }
  }

  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if (!current) {
      current = s;
    } else if (current.length + 1 + s.length <= maxChunkChars) {
      current = `${current} ${s}`;
    } else {
      chunks.push(current);
      if (chunks.length >= maxChunks) {
        current = '';
        break;
      }
      current = s;
    }
  }
  if (current && chunks.length < maxChunks) {
    chunks.push(current);
  }
  return chunks.slice(0, maxChunks);
}

export function isGroxWorkTask(userPrompt = '', responseText = ''): boolean {
  const combinedPrompt = String(userPrompt || '').trim();
  const combinedResponse = String(responseText || '').trim();
  if (/```|FILENAME:|PATCH_FILE:|\[(?:CHART|CHART_3D|GRAPH|SPREADSHEET|MERMAID)/i.test(combinedResponse)) {
    return true;
  }
  if (!combinedPrompt) return false;
  return /(?:(?:hãy|giúp|bạn|em|ai)?\s*làm(?!\s+(?:sai|nhầm|hỏng|lộn)\b)(?:\s+(?:dùm|giùm|giúp|hộ|cho|cái|bài|web|app|game|file|slide|bảng|code|đồ|mô\s+hình|một|1|đi|nào|lại|tiếp))?\b|(?:giúp|hộ)\s+(?:mình|tôi|tao|em|anh|tui)|(?:vẽ|tạo|viết|thiết\s+kế|dựng|xây|chế|sửa|chỉnh\s+sửa|tính|lập|phân\s+tích|dịch|soạn|tổng\s+hợp|tóm\s+tắt|chuyển|xuất|cài|thêm|xóa|đổi|chỉnh|mở|chạy|tích\s+hợp|cải\s+thiện|nâng\s+cấp|tối\s+ưu|viết\s+lại|giải\s+(?:bài|toán|phương\s+trình|hệ))\b|\b(?:can\s+you\s+(?:do|make|build|create|write|draw|code|fix|add|update|design|solve|generate)|could\s+you\s+(?:do|make|build|create|write|draw|code|fix|add|update|design|solve|generate)|please\s+(?:do|make|build|create|write|draw|code|fix|add|update|design|solve|generate)|help\s+me\b|do\s+(?:this|that|it|a|the|my)\b|fix|debug|refactor|build|create|make|draw|generate|write|code|implement|solve|calculate|render|design|edit|update|add|summarize|convert|setup|set\s+up|export|optimize|rewrite|improve|integrate)\b)/i.test(
    combinedPrompt
  );
}

export function isGroxHardOrErrorTask(userPrompt = '', responseText = ''): boolean {
  const promptOnly = String(userPrompt || '').trim();
  const responseSample = String(responseText || '').slice(0, 1200);
  if (promptOnly) {
    const promptWithoutNoCap = promptOnly.replace(/\b(?:no|zero)\s+cap\b/gi, '');
    if (
      /\b(?:fix(?:\s+(?:it|this|that|bug|bugs|error|errors|issue|issues|đi|lại|giúp|dùm|giùm|hộ|cho))?|debug|(?:drew|draw|drawn|did|done|wrote|written|coded|built|made|rendered|got)\s+(?:it|that|this)?\s*wrong|wrong\s+(?:shape|drawing|picture|image|answer|code|output|chart)|too\s+hard|impossible|weird|bizarre|strange|cursed)\b|sửa\s+(?:lỗi|bug|sai|nhầm|hỏng|lộn)|chữa\s+lỗi|\bbị\s*lỗi|\blỗi\b|(?:vẽ|viết|code|tính|đoán|dựng|thiết\s+kế|tạo|chạy|hiển\s+thị|nói|trả\s+lời|làm)\s+(?:sai|nhầm|bậy|lộn|hỏng|tào\s+lao|xạo)|vẽ\s+gì\s+(?:vậy|kì|thế|lạ|đây)|vẽ\s+hình\s+như\s+(?:này|thế\s+này)\s+à|sai\s+(?:rồi|bét|lè|chỗ|quá|vãi|luôn|nữa|lầm|kìa|hết)|bị\s+(?:sai|nhầm|hỏng)|chưa\s+đúng|không\s+đúng|có\s+đúng\s+đâu|nhầm\s+(?:rồi|lẫn)|lộn\s+rồi|trật\s+lất|quá\s+khó|khó\s+(?:quá|vãi|vl|thế|vậy|kinh|khủng)|cực\s+khó|bất\s+khả\s+thi|không\s+thể\s+làm|kì\s+lạ|kỳ\s+lạ|kì\s+quặc|kỳ\s+quặc|dị\s+(?:vãi|vl|quá|thế|hợm)|quái\s+đản|\b(?:cap|lying|false)\b/i.test(
        promptWithoutNoCap
      )
    ) {
      return true;
    }
  }
  const combined = `${promptOnly} ${responseSample}`;
  return /\b(?:error|fail|failed|failure|bug|broken|crash|crashing|panic|panicking|impossible|brutal|nightmare|critical|fatal|exception|undefined|timeout|overloaded|stuck|cursed|scary|wrong|mistake|incorrect|messed\s+up|screwed\s+up|did\s+(?:it|that|this)\s+wrong|made\s+a\s+mistake|not\s+right|my\s+bad|sorry\s+for\s+the\s+(?:mistake|error|confusion)|let\s+me\s+(?:correct|fix)\s+that)\b|làm\s+sai|vẽ\s+sai|sai\s+rồi|bị\s+sai|sai\s+bét|sai\s+chỗ|chưa\s+đúng|không\s+đúng|nhầm\s+rồi|bị\s+nhầm|lộn\s+rồi|lỗi\s+rồi|bị\s+lỗi|chạy\s+lỗi|không\s+chạy|quá\s+khó|khó\s+quá|cực\s+khó|khó\s+vl|khó\s+vãi|căng\s+đét|hỏng\s+rồi|toang|sập|lỗi\s+nặng|bó\s+tay/i.test(
    combined
  );
}

export function isGroxBoldOrWildIdea(userPrompt = '', responseText = ''): boolean {
  const combined = `${String(userPrompt || '')} ${String(responseText || '').slice(0, 900)}`;
  return /\b(?:bold|wild|crazy|insane|absurd|ambitious|extreme|unhinged|chaotic|mind[\s-]?blowing|overkill|over\s+the\s+top|too\s+much|way\s+too\s+(?:much|far|hard|weird|crazy)|ridiculous|outlandish|surreal|cursed|weird|bizarre|strange|freaky|fever\s+dream|world\s+domination|time\s+travel|apocalypse|laser\s+sharks?|out\s+of\s+control|plot\s+twist|next[\s-]?level|game[\s-]?changer|epic|multiverse|alien\s+invasion)\b|táo\s+bạo|điên\s+rồ|bá\s+đạo|không\s+tưởng|ảo\s+ma|cực\s+gắt|vượt\s+giới\s+hạn|siêu\s+cấp|tối\s+thượng|nổ\s+tung|thống\s+trị|làm\s+chủ\s+vũ\s+trụ|quá\s+đỉnh|tuyệt\s+đỉnh|lố\s+(?:quá|vãi|vl|rồi|bịch)|quá\s+lố|làm\s+lố|hơi\s+lố|kì\s+lạ|kỳ\s+lạ|kì\s+quái|kỳ\s+quái|quái\s+vật|quái\s+dị|siêu\s+tưởng|viễn\s+tưởng|hư\s+cấu|đa\s+vũ\s+trụ|du\s+hành\s+thời\s+gian|hủy\s+diệt\s+(?:thế\s+giới|trái\s+đất|vũ\s+trụ)|ý\s+tưởng\s+(?:độc\s+lạ|khủng|liều)/i.test(
    combined
  );
}

export function isGroxGreetingOrStarter(userPrompt = ''): boolean {
  const p = String(userPrompt || '').trim();
  if (!p) return false;
  return /^(?:chào|xin\s+chào|hello|hi+|hey+|yo+|alo+|sup|what'?s\s+up|good\s+(?:morning|afternoon|evening)|chúc\s+buổi|tám\s+chuyện|nói\s+chuyện|này|ê|bạn\s+ơi)\b/i.test(
    p
  );
}

export interface GroxAudioMode {
  useAightBetMp3: boolean;
  useAyoChill: boolean;
  isHardOrWarning: boolean;
  isBoldOrWild: boolean;
  isWorkTask: boolean;
}

export function isVillagerMistakeTrigger(userPrompt = '', responseText = ''): boolean {
  const promptOnly = String(userPrompt || '').trim();
  const responseSample = String(responseText || '').slice(0, 700);
  if (promptOnly) {
    const promptWithoutNoCap = promptOnly.replace(/\b(?:no|zero)\s+cap\b/gi, '');
    if (
      /\b(?:wrong|mistake|incorrect|error|bug|broken|false|cap|lying|messed\s+up|screwed\s+up|not\s+right|did\s+(?:it|that|this)\s+wrong|answered?\s+wrong|got\s+(?:it|that|this)\s+wrong|fix\s+(?:it|this|that))\b|trả\s+lời\s+(?:sai|nhầm|bậy|lộn)|nói\s+(?:sai|bậy|xạo|nhầm)|làm\s+(?:sai|nhầm)|sai\s+(?:rồi|bét|chỗ|quá|vãi|luôn|nữa)|bị\s+sai|chưa\s+đúng|không\s+đúng|có\s+đúng\s+đâu|nhầm\s+rồi|bị\s+nhầm|lộn\s+rồi|bị\s+lỗi|lỗi\s+rồi|xạo|tào\s+lao|trật\s+lất/i.test(
        promptWithoutNoCap
      )
    ) {
      return true;
    }
  }
  if (
    /\b(?:my\s+bad|i\s+(?:made\s+a\s+mistake|got\s+(?:that|it)\s+wrong|was\s+wrong|messed\s+up|fumbled)|sorry\s+for\s+the\s+(?:mistake|error|confusion)|let\s+me\s+(?:correct|fix)\s+that)\b/i.test(
      responseSample
    )
  ) {
    return true;
  }
  return false;
}

export interface VillagerAudioMode {
  useVillagerMp3: boolean;
  useAyoChill: boolean;
  isMistake: boolean;
}

export function resolveVillagerAudioMode(userPrompt = '', responseText = ''): VillagerAudioMode {
  const isMistake = isVillagerMistakeTrigger(userPrompt, responseText);
  if (!isMistake) {
    return {
      useVillagerMp3: false,
      useAyoChill: false,
      isMistake: false,
    };
  }
  // Whenever the user points out a mistake, always play grox-villager.mp3 (never AYO CHILL)
  return {
    useVillagerMp3: true,
    useAyoChill: false,
    isMistake: true,
  };
}

export function resolveGroxAudioMode(userPrompt = '', responseText = ''): GroxAudioMode {
  const hard = isGroxHardOrErrorTask(userPrompt, responseText);
  const bold = isGroxBoldOrWildIdea(userPrompt, responseText);
  const work = isGroxWorkTask(userPrompt, responseText);
  const starter = isGroxGreetingOrStarter(userPrompt);

  // Mutual exclusion & smart context detection:
  // 1. Error-fix / wrong drawing / too hard / weird -> !AYO CHILL!! (HEY YO CHILLL!!!, NO aight bet mp3)
  // 2. Over-the-top / bold / wild / bizarre idea (even with work verb) -> !AYO CHILL!! (NO aight bet mp3)
  // 3. Normal work request -> grox-aight-bet.mp3 ONLY (NO AYO CHILL)
  // 4. Greeting / conversation starter -> !AYO CHILL!! (NO aight bet mp3)
  // 5. Calm everyday Q&A -> normal Grox opener (neither aight bet nor AYO CHILL)
  if (hard) {
    return {
      useAightBetMp3: false,
      useAyoChill: true,
      isHardOrWarning: true,
      isBoldOrWild: bold,
      isWorkTask: work,
    };
  }
  if (bold) {
    return {
      useAightBetMp3: false,
      useAyoChill: true,
      isHardOrWarning: false,
      isBoldOrWild: true,
      isWorkTask: work,
    };
  }
  if (work) {
    return {
      useAightBetMp3: true,
      useAyoChill: false,
      isHardOrWarning: false,
      isBoldOrWild: false,
      isWorkTask: true,
    };
  }
  if (starter) {
    return {
      useAightBetMp3: false,
      useAyoChill: true,
      isHardOrWarning: false,
      isBoldOrWild: false,
      isWorkTask: false,
    };
  }
  return {
    useAightBetMp3: false,
    useAyoChill: false,
    isHardOrWarning: false,
    isBoldOrWild: false,
    isWorkTask: false,
  };
}

export function sanitizeForbiddenAudioPhrases(text: string): string {
  return String(text || '')
    .replace(/\bto\s+be\s+honest\b,?\s*/gi, '')
    .replace(/\bhonestly\b,?\s*/gi, '')
    .replace(/\btbh\b,?\s*/gi, '')
    .replace(/\b(?:this|that|it)(?:'s|\s+is)\s+(?:so\s+|super\s+|really\s+|pretty\s+)?clean\b[.!]*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const AUDIO_EMPHASIS_WORDS: Record<string, string> = {
  amazing: 'Amazing!',
  awesome: 'Awesome!',
  broken: 'Broken!',
  brutal: 'Brutal!',
  chill: 'Chill!',
  crazy: 'Crazy!',
  critical: 'Critical!',
  done: 'Done!',
  error: 'Error!',
  exact: 'Exact!',
  fixed: 'Fixed!',
  huge: 'Huge!',
  insane: 'Insane!',
  legendary: 'Legendary!',
  massive: 'Massive!',
  never: 'Never',
  perfect: 'Perfect!',
  ready: 'Ready!',
  serious: 'Serious?',
  solved: 'Solved!',
  stop: 'Stop!',
  wait: 'Wait!',
  what: 'What?',
  whoa: 'Whoa!',
  why: 'Why?',
  winning: 'Winning!',
  wild: 'Wild!',
};

function capitalizeEmphasisWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function emphasizeSentenceWordsForAudio(sentence: string): string {
  let out = sentence.replace(
    /\b(amazing|awesome|broken|brutal|chill|crazy|critical|done|error|exact|fixed|huge|insane|legendary|massive|never|perfect|ready|serious|solved|stop|wait|what|whoa|why|winning|wild)\b([!?.,]*)/gi,
    (match, w: string, punct: string, offset: number, fullStr: string) => {
      const lower = w.toLowerCase();
      const target = AUDIO_EMPHASIS_WORDS[lower] || capitalizeEmphasisWord(w);
      if (punct) {
        return `${capitalizeEmphasisWord(w)}${punct}`;
      }
      const after = fullStr.slice(offset + match.length);
      const isAtClauseEnd = /^\s*$/.test(after);
      const isLeadingInterjection = offset === 0 && /^(?:whoa|wait|what|stop)$/i.test(lower);
      if ((isAtClauseEnd || isLeadingInterjection) && (target.endsWith('?') || target.endsWith('!'))) {
        return target;
      }
      return capitalizeEmphasisWord(w);
    }
  );
  out = out.replace(/([!?])\s*([,.!?])/g, '$1');
  return out;
}

function pickEmotionTagForSentence(sentence: string, fallbackTag: FishAudioEmotionTag): FishAudioEmotionTag {
  const s = sentence.toLowerCase();
  if (/\b(?:panick|emergency|help|oh\s+no|chaos|mayday)\b/.test(s)) return 'panicked';
  if (/\b(?:scary|scared|terrify|creepy|spooky|fear)\b/.test(s)) return 'scared';
  if (/\b(?:nervous|worry|worried|anxious|uh\s+oh|unsure|risk)\b/.test(s)) return 'nervous';
  if (/\b(?:angry|furious|mad|rage|unacceptable)\b/.test(s)) return 'angry';
  if (/\b(?:error|fail|failed|bug|broken|crash|issue|problem|wrong|stuck|frustrat|annoy|hard)\b/.test(s)) return 'frustrated';
  if (/\b(?:sad|sorry|unfortunately|lost|miss|rip)\b/.test(s)) return 'sad';
  if (/\b(?:whoa|wait|hold\s+on|what\?|no\s+way|shock|sudden|surpris|plot\s+twist)\b/.test(s)) return 'surprised';
  if (/\b(?:obvious|seriously|bro\s+really|yeah\s+right|surely|sarcas)\b/.test(s)) return 'sarcastic';
  if (/\b(?:told\s+you|easy|effortless|too\s+good|smug|beat\s+that)\b/.test(s)) return 'smug';
  if (/\b(?:trash|pathetic|ridiculous|yikes|weak)\b/.test(s)) return 'disdainful';
  if (/\b(?:zero\s+mercy|cold|strict|dead\s+serious|no\s+cap|pure\s+facts)\b/.test(s)) return 'cold';
  if (/\b(?:secret|hidden|mystery|mysterious|classified|shadow|unknown)\b/.test(s)) return 'mysterious';
  if (/\b(?:delighted|thrilled|wonderful|love\s+to\s+see)\b/.test(s)) return 'delighted';
  if (/\b(?:let'?s\s+go|boom|nailed\s+it|done|built|ready|fixed|solved|success|victory|hyped)\b/.test(s)) return 'excited';
  if (/\b(?:proud|pulled\s+it\s+off|masterpiece|locked\s+it\s+in)\b/.test(s)) return 'proud';
  if (/\b(?:guaranteed|lock|solid|confident|100%|always|exact)\b/.test(s)) return 'confident';
  if (/\b(?:haha|lol|joke|funny|bro|my\s+guy|playful|vibe|chill)\b/.test(s)) return 'playful';
  if (/\b(?:glad|great|nice|awesome|happy|welcome|good\s+news)\b/.test(s)) return 'happy';
  return fallbackTag;
}

export function annotateAudioEmotionsAndEmphasis(
  text: string,
  defaultTag: FishAudioEmotionTag = 'playful'
): string {
  const sentences = String(text || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return '';

  const hasExistingTag = new RegExp(`^\\[(?:${FISH_AUDIO_EMOTION_TAGS.join('|')})\\]`, 'i');
  return sentences
    .map((sentence, idx) => {
      const emphasized = emphasizeSentenceWordsForAudio(sentence);
      if (hasExistingTag.test(emphasized)) {
        return emphasized;
      }
      // Attach emotion tag cleanly next to key emotional phrases (first sentence & emotional shifts)
      const tag = pickEmotionTagForSentence(emphasized, defaultTag);
      if (idx === 0 || tag !== defaultTag || idx === sentences.length - 1) {
        return `[${tag}] ${emphasized}`;
      }
      return emphasized;
    })
    .join(' ')
    .trim();
}

const LETS_GO_FORMATTED = "[playful]let's [playful] go";

export function formatLetsGoForAudio(text: string): string {
  const tagAlt = FISH_AUDIO_EMOTION_TAGS.join('|');
  // Preserve already formatted [playful]let's [playful] go first
  const placeholder = '__TM_LETS_GO_PLAYFUL__';
  let out = String(text || '').replace(
    /\[playful\]\s*let['’]?s\s+\[playful\]\s*go\b/gi,
    placeholder
  );
  // Replace any standalone emotion tag right before let's go (so we don't stack [excited] [playful])
  out = out.replace(
    new RegExp(`(?:\\[(?:${tagAlt})\\]\\s*)?\\blet['’]?s\\s+go\\b`, 'gi'),
    placeholder
  );
  return out.replace(new RegExp(placeholder, 'g'), LETS_GO_FORMATTED);
}

const LOOKOUT_OPENERS = [
  'Yooo, here is the breakdown. ',
  'Alright, check this out. ',
  'Hey, let us dive right in. ',
];

const LOOKOUT_SUCCESS_ENDINGS = [
  " Everything looks solid, let's go!",
  " Everything is locked in, let's go!",
  " All systems are rolling, let's go!",
  " Mission accomplished, ready for the next move!",
  " Built and ready to ship, let's go!",
  " Total win right there, let's go!",
];

const GROX_CHILL_OPENERS = [
  '[playful]HEY YO CHILLL!!! Listen Up, Bro.',
  '[playful]HEY YO CHILLL!!! Hold On A Second!',
  '[playful]HEY YO CHILLL!!! Hear Me Out On This!',
];

const GROX_CALM_OPENERS = [
  '[confident] Alright My Guy, Check This Out.',
  '[happy] Say Less, Here Is The Breakdown.',
  '[playful] Listen Up, Bro, Here Is How It Works.',
];

const GROX_HARD_OPENERS = [
  '[playful]HEY YO CHILLL!!! [frustrated] Hold On, Bro!',
  '[playful]HEY YO CHILLL!!! [panicked] Wait A Second, What Is Happening?!',
  '[playful]HEY YO CHILLL!!! [nervous] Okay Deep Breath, Bro!',
];

const GROX_ENDINGS_STANDARD = [
  "[playful]let's [playful] go!!",
  "[proud] We Locked That In! [playful]let's [playful] go!",
  "[happy] Boom, Done Deal! [playful]let's [playful] go!",
  "[delighted] Mission Accomplished, My Guy! [playful]let's [playful] go!",
  "[confident] Built Different, Bro! Ready To Roll!",
  "[playful] Easy Clap, My Guy! [playful]let's [playful] go!",
  "[smug] Too Easy For Us, Bro! What Next?",
  "[excited] Straight Fire, Let's Keep Pushing!",
  "[proud] Crushed It Every Single Time! [playful]let's [playful] go!",
  "[happy] All Set And Rolling! Catch You On The Next One!",
  "[confident] Precision Mode Locked! [playful]let's [playful] go!",
  "[delighted] Say Less, We Stay Winning! [playful]let's [playful] go!",
];

const GROX_HARD_ENDINGS = [
  "[confident] Stay Sharp, We Fix This Fast! [playful]let's [playful] go!",
  "[proud] Tough Bug, But We Got It! Done Deal!",
  "[excited] No Panic, We Clutch This, My Guy!",
  "[playful] Plot Twist Handled, Ready To Roll!",
];

const GROX_ENDINGS_WITH_CHILL = [
  "[playful]HEY YO CHILLL!!! [playful]let's [playful] go!!",
  "[playful]HEY YO CHILLL!!! [confident] We Got This, My Guy!",
  "[playful]HEY YO CHILLL!!! That Was Wild, My Guy!",
  "[playful]HEY YO CHILLL!!! [happy] Catch That Vibe, We Locked It In!",
  "[playful]HEY YO CHILLL!!! [smug] We Too Smooth With It, Bro!",
  "[playful]HEY YO CHILLL!!! [delighted] Legendary Stuff Right There!",
];

const VILLAGER_MISTAKE_POST_MP3_OPENERS = [
  '[playful] Bruh, okay, okay, my bad bro, no cap!',
  '[nervous] Ayo, wait a second bro, I lowkey fumbled that one!',
  '[playful] Hmmm, chill bro, I got the real fix right here!',
];

const VILLAGER_CASUAL_OPENERS = [
  '[playful] Hmmm, ayo bro, check this out, no cap.',
  '[happy] Yo bruh, listen up, zero cap on this one.',
  '[playful] Hmmm, wait a second bro, here is the deal.',
];

const VILLAGER_ENDINGS = [
  '[playful] No cap bro, that trade is locked in!',
  '[happy] Chill vibes only, bruh, we good!',
  '[smug] Two emeralds for that answer, bro, no cap!',
  '[playful] Hmmm, easy fix, catch you next round bro!',
];

const LETS_GO_OCCURRENCE_RE = /(?:\[playful\]\s*)?\blet['’]?s(?:\s+\[playful\])?\s+go\b([!?.]*)/gi;
const HAS_LETS_GO_RE = /(?:\[playful\]\s*)?\blet['’]?s(?:\s+\[playful\])?\s+go\b/i;

function dedupeLetsGoOccurrences(text: string): string {
  let seenLetsGo = false;
  return String(text || '')
    .replace(LETS_GO_OCCURRENCE_RE, (full) => {
      if (!seenLetsGo) {
        seenLetsGo = true;
        return full;
      }
      return '';
    })
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function pickFromPoolRespectingLetsGo(pool: string[], seedText: string, alreadyHasLetsGo: boolean): string {
  const candidates = alreadyHasLetsGo
    ? pool.filter((item) => !HAS_LETS_GO_RE.test(item))
    : pool;
  const activePool = candidates.length > 0 ? candidates : pool;
  return activePool[pickVariedIndex(seedText, activePool.length)];
}

function pickVariedIndex(seedText: string, poolLength: number): number {
  if (poolLength <= 1) return 0;
  let hash = seedText.length * 31;
  const step = Math.max(1, Math.floor(seedText.length / 8));
  for (let i = 0; i < seedText.length; i += step) {
    hash = (hash * 33 + seedText.charCodeAt(i)) >>> 0;
  }
  return hash % poolLength;
}

export interface StyleNarrationOptions {
  useAightBetMp3?: boolean;
  useVillagerMp3?: boolean;
  userPrompt?: string;
}

export function styleNarrationScript(
  cleanedText: string,
  preset: NarratorVoicePreset,
  maxChars = 12000,
  options?: StyleNarrationOptions
): string {
  let base = normalizeSpeechPunctuation(sanitizeForbiddenAudioPhrases(cleanedText));
  if (!base) return '';

  if (preset.id === 'gojo_satoru') {
    const hasJapaneseKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(base);
    if (hasJapaneseKana) {
      const hasOpener = /^(?:やっほ|よっ|ふふ|まあ|大丈夫|やれやれ)/.test(base);
      const hasCloser = /(?:最強だから|すごいっしょ|すごいでしょ|余裕|いいね)[!！。]*$/.test(base);
      const opener = hasOpener ? '' : 'やっほー。';
      const closer = hasCloser ? '' : ' ま、僕なら余裕だけどね。';
      return trimToSentenceBoundary(`${opener}${base}${closer}`, maxChars);
    }
    return trimToSentenceBoundary(base, maxChars);
  }

  if (preset.id === 'mitsuri') {
    const hasJapaneseKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(base);
    if (hasJapaneseKana) {
      const hasOpener = /^(?:わあ|わぁ|えへへ|きゃあ|すごい|こんにちは|よろしく|はい)/.test(base);
      const hasCloser = /(?:素敵|頑張りましょう|がんばりましょう|嬉しい|うれしい|いいね|ですね)[!！。]*$/.test(base);
      const opener = hasOpener ? '' : 'わぁ！';
      const closer = hasCloser ? '' : ' 素敵ですね、一緒に頑張りましょう！';
      return trimToSentenceBoundary(`${opener}${base}${closer}`, maxChars);
    }
    return trimToSentenceBoundary(base, maxChars);
  }

  // English narrators (LookOut3D, Villager, Grox): NEVER emit Japanese kana/CJK characters
  base = base
    .replace(/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return '';

  if (preset.id === 'villager') {
    const userPrompt = String(options?.userPrompt || '');
    const villagerMode = resolveVillagerAudioMode(userPrompt, base);
    const mp3Plays =
      typeof options?.useVillagerMp3 === 'boolean'
        ? options.useVillagerMp3
        : villagerMode.useVillagerMp3;

    let body = dedupeLetsGoOccurrences(
      base.replace(/\b(?:ayo\s+chill|hey\s+yo\s+chill+)[!?.]*/gi, '').trim()
    );
    if (!body) {
      body = 'Bro, here is the updated fix, no cap.';
    }

    const defaultEmotion: FishAudioEmotionTag = villagerMode.isMistake
      ? 'nervous'
      : 'playful';
    const annotatedBody = annotateAudioEmotionsAndEmphasis(body, defaultEmotion);

    let opener = '';
    const alreadyHasOpening = /^(?:\[[^\]]+\]\s*)?(?:ayo|yo+|bro|bruh|hmm+|chill|wait|hold\s+on)\b/i.test(body);
    if (mp3Plays || villagerMode.isMistake) {
      opener = alreadyHasOpening
        ? ''
        : VILLAGER_MISTAKE_POST_MP3_OPENERS[pickVariedIndex(body, VILLAGER_MISTAKE_POST_MP3_OPENERS.length)];
    } else if (!alreadyHasOpening) {
      opener = VILLAGER_CASUAL_OPENERS[pickVariedIndex(body, VILLAGER_CASUAL_OPENERS.length)];
    }

    const alreadyHasEnding = /(?:no\s+cap|chill|emerald|next\s+round|let['’]?s\s+go|locked\s+in)[!?.]*$/i.test(body);
    const ending = alreadyHasEnding
      ? ''
      : VILLAGER_ENDINGS[pickVariedIndex(body, VILLAGER_ENDINGS.length)];

    return trimToSentenceBoundary(
      dedupeLetsGoOccurrences([opener, annotatedBody, ending].filter(Boolean).join(' ')),
      maxChars
    );
  }

  if (preset.id === 'grox') {
    const userPrompt = String(options?.userPrompt || '');
    const groxMode = resolveGroxAudioMode(userPrompt, base);
    // Strict mutual exclusion: if aight-bet MP3 is playing at the start, NEVER include AYO or AYO CHILL!
    const aightBetPlays = options?.useAightBetMp3 === true && !groxMode.useAyoChill;

    let body = dedupeLetsGoOccurrences(base.replace(/\b(?:ayo\s+chill|hey\s+yo\s+chill+)[!?.]*/gi, '').trim());
    if (aightBetPlays) {
      body = body
        .replace(/^(?:[!\s]*(?:ayo\s+chill|hey\s+yo\s+chill+|ayo|yo+|aight\s+bet|alright\s+bet)\b[!?,.\s]*)+/i, '')
        .trim();
      if (!body) {
        body = 'Everything you asked for is ready on screen.';
      } else {
        body = body.charAt(0).toUpperCase() + body.slice(1);
      }
    }

    const defaultEmotion: FishAudioEmotionTag = groxMode.isHardOrWarning
      ? 'frustrated'
      : groxMode.isBoldOrWild
      ? 'surprised'
      : aightBetPlays
      ? 'excited'
      : 'playful';

    const annotatedBody = annotateAudioEmotionsAndEmphasis(body, defaultEmotion);
    const bodyHasLetsGo = HAS_LETS_GO_RE.test(body);
    const alreadyHasEnding = /(?:(?:\[playful\]\s*)?let['’]?s(?:\s+\[playful\])?\s+go|locked\s+that\s+in|done\s+deal|ready\s+to\s+roll|keep\s+pushing|stay\s+winning|what\s+next|easy\s+clap|clutch\s+this)[!?.]*$/i.test(body);

    let opener = '';
    if (!aightBetPlays) {
      const alreadyHasOpening = /^(?:\[[^\]]+\]\s*)?(?:!?\s*(?:ayo\s+chill|hey\s+yo\s+chill+)|yo+|wait|hold\s+on|bro|alright|nah|okay|say\s+less)\b/i.test(body);
      if (!alreadyHasOpening) {
        if (groxMode.isHardOrWarning) {
          opener = GROX_HARD_OPENERS[pickVariedIndex(body, GROX_HARD_OPENERS.length)];
        } else if (groxMode.useAyoChill) {
          opener = GROX_CHILL_OPENERS[pickVariedIndex(body, GROX_CHILL_OPENERS.length)];
        } else {
          opener = GROX_CALM_OPENERS[pickVariedIndex(body, GROX_CALM_OPENERS.length)];
        }
      }
    }

    let ending = '';
    if (!alreadyHasEnding) {
      if (aightBetPlays) {
        // When aightBetPlays, never add HEY YO CHILLL / AYO CHILL to ending; never repeat Let's Go if body already has it
        ending = pickFromPoolRespectingLetsGo(GROX_ENDINGS_STANDARD, body, bodyHasLetsGo);
      } else if (groxMode.isHardOrWarning) {
        ending = pickFromPoolRespectingLetsGo(GROX_HARD_ENDINGS, body, bodyHasLetsGo);
      } else if (groxMode.useAyoChill && !opener.includes('HEY YO CHILLL')) {
        ending = pickFromPoolRespectingLetsGo(GROX_ENDINGS_WITH_CHILL, body, bodyHasLetsGo);
      } else {
        ending = pickFromPoolRespectingLetsGo(GROX_ENDINGS_STANDARD, body, bodyHasLetsGo);
      }
    }

    const assembled = formatLetsGoForAudio(
      dedupeLetsGoOccurrences([opener, annotatedBody, ending].filter(Boolean).join(' '))
    );
    return trimToSentenceBoundary(assembled, maxChars);
  }

  // LookOut3D: 1 natural English opening + exact chat content + 1 short celebratory ending ("Let's go!" at most once)
  const dedupedBase = dedupeLetsGoOccurrences(base);
  const alreadyHasOpening = /^(?:yoo+|ayo|alright|hey|here\s+is|check\s+this)\b/i.test(dedupedBase);
  const baseHasLetsGo = HAS_LETS_GO_RE.test(dedupedBase);
  const alreadyHasEnding = /(?:(?:\[playful\]\s*)?let['’]?s(?:\s+\[playful\])?\s+go|ready\s+to\s+ship|next\s+move)[!.]*$/i.test(dedupedBase);
  const isFinishedOrSuccess = /\b(?:done|success|built|ready|created|complete|finished|working|fixed)\b/i.test(dedupedBase);

  const opener = alreadyHasOpening ? '' : LOOKOUT_OPENERS[pickVariedIndex(dedupedBase, LOOKOUT_OPENERS.length)];
  const ending =
    alreadyHasEnding
      ? ''
      : baseHasLetsGo
      ? ' Mission accomplished, ready for the next move!'
      : isFinishedOrSuccess
      ? LOOKOUT_SUCCESS_ENDINGS[pickVariedIndex(dedupedBase, LOOKOUT_SUCCESS_ENDINGS.length)]
      : " Let's go!";

  return trimToSentenceBoundary(dedupeLetsGoOccurrences(`${opener}${dedupedBase}${ending}`), maxChars);
}

export const GROX_AIGHT_BET_SEGMENT_HASH = 'seg:grox:asset_aight_bet_mp3';
export const VILLAGER_MP3_SEGMENT_HASH = 'seg:villager:asset_grox_villager_mp3';

export function computeSpeechSegmentHash(narratorId: string, segmentText: string): string {
  const normNarrator = String(narratorId || 'lookout3d').trim().toLowerCase();
  const normText = String(segmentText || '').replace(/\s+/g, ' ').trim();
  const payload = `${normNarrator}::${normText}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `seg:${normNarrator}:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
