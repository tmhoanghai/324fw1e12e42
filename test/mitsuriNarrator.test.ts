import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cleanTextForNarration,
  computeSpeechSegmentHash,
  getNarratorChatPromptDirective,
  hasPersonaSignature,
  NARRATOR_VOICES,
  normalizeSpeechPunctuation,
  resolveNarratorForText,
  splitNarrationChunks,
  styleNarrationScript,
} from '../src/lib/narratorVoices';

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Mitsuri Japanese narrator voice (30 tests)', () => {
  const EXPECTED_ID = 'e0229f9c45e543219c4a10d9f3803337';
  const OLD_REPLACED_ID = 'cbe13152c7ff4da98be9a95d448a1f39';
  const EXPECTED_AVATAR =
    'https://i.pinimg.com/474x/9c/1c/eb/9c1ceb2891d4719f188184b2a40e9c88.jpg';

  it('01: registers Mitsuri preset in NARRATOR_VOICES', () => {
    expect(NARRATOR_VOICES.mitsuri).toBeDefined();
    expect(NARRATOR_VOICES.mitsuri.id).toBe('mitsuri');
  });

  it('02: uses exact updated Fish Audio reference ID e0229f9c45e543219c4a10d9f3803337', () => {
    expect(NARRATOR_VOICES.mitsuri.fishReferenceId).toBe(EXPECTED_ID);
    expect(NARRATOR_VOICES.mitsuri.fishReferenceId).not.toBe(OLD_REPLACED_ID);
  });

  it('03: sets exact fishUrl for updated Mitsuri voice ID', () => {
    expect(NARRATOR_VOICES.mitsuri.fishUrl).toBe(`https://fish.audio/m/${EXPECTED_ID}/`);
  });

  it('04: sets exact Mitsuri avatar URL', () => {
    expect(NARRATOR_VOICES.mitsuri.avatarUrl).toBe(EXPECTED_AVATAR);
  });

  it('05: configures Mitsuri strictly for Japanese (lang=ja, langTag=ja-JP, Kore)', () => {
    expect(NARRATOR_VOICES.mitsuri.name).toBe('Mitsuri');
    expect(NARRATOR_VOICES.mitsuri.shortLabel).toBe('JA');
    expect(NARRATOR_VOICES.mitsuri.lang).toBe('ja');
    expect(NARRATOR_VOICES.mitsuri.langTag).toBe('ja-JP');
    expect(NARRATOR_VOICES.mitsuri.geminiVoice).toBe('Kore');
  });

  it('06: preserves Gojo Satoru voice preset alongside Mitsuri', () => {
    expect(NARRATOR_VOICES.gojo_satoru.fishReferenceId).toBe('a5eab92b94334b32808e2f62bbc63d41');
    expect(NARRATOR_VOICES.gojo_satoru.lang).toBe('ja');
  });

  it('07: resolves explicit "mitsuri" selection regardless of message text or UI language', () => {
    expect(resolveNarratorForText('mitsuri', 'Hello world', 'en').id).toBe('mitsuri');
    expect(resolveNarratorForText('mitsuri', 'Xin chào', 'vi').id).toBe('mitsuri');
  });

  it.each(['ja', 'jp', 'Japanese', 'Tiếng Nhật', '日本語'])(
    '08-12: resolves auto + language hint "%s" to mitsuri when preferredJapaneseNarrator is mitsuri',
    (langHint) => {
      const resolved = resolveNarratorForText('auto', 'テストです。', langHint, 'lookout3d', 'mitsuri');
      expect(resolved.id).toBe('mitsuri');
      expect(resolved.fishReferenceId).toBe(EXPECTED_ID);
    }
  );

  it('13: defaults Japanese auto resolution to gojo_satoru when 5th param omitted', () => {
    expect(resolveNarratorForText('auto', 'こんにちは', 'ja', 'grox').id).toBe('gojo_satoru');
  });

  it('14: detects Japanese kana text and chooses mitsuri when preferredJapaneseNarrator is mitsuri', () => {
    expect(resolveNarratorForText('auto', '桜餅がとても美味しいですね！', '', 'grox', 'mitsuri').id).toBe(
      'mitsuri'
    );
  });

  it('15: respects explicit English language hint even when sample quotes kana', () => {
    expect(
      resolveNarratorForText('auto', 'In Japanese people say ありがとう.', 'English', 'grox', 'mitsuri').id
    ).toBe('grox');
  });

  it('16: directive instructs strict natural Japanese for thinking and final response', () => {
    const directive = getNarratorChatPromptDirective('mitsuri');
    expect(directive).toContain('MITSURI');
    expect(directive).toContain('STRICTLY speak in natural Japanese');
  });

  it('17: directive forbids Gemini sparkle emojis, kaomoji, and Fish bracket tags', () => {
    const directive = getNarratorChatPromptDirective('mitsuri');
    expect(directive).toContain('NEVER use Gemini star/sparkle emojis');
    expect(directive).toContain('NEVER output Fish Audio emotion bracket tags');
  });

  it('18: styleNarrationScript adds Mitsuri Japanese opener & closer for plain Japanese text', () => {
    const out = styleNarrationScript('これは素晴らしいアイデアです。', NARRATOR_VOICES.mitsuri);
    expect(out.startsWith('わぁ！')).toBe(true);
    expect(out).toContain('これは素晴らしいアイデアです。');
    expect(out).toContain('頑張りましょう');
  });

  it('19: styleNarrationScript does not duplicate opener when text starts with わあ / わぁ / こんにちは', () => {
    const out = styleNarrationScript('こんにちは、今日も良い天気ですね。', NARRATOR_VOICES.mitsuri);
    expect(out.startsWith('わぁ！こんにちは')).toBe(false);
    expect(out.startsWith('こんにちは')).toBe(true);
  });

  it('20: styleNarrationScript does not duplicate closer when text already ends politely/encouragingly', () => {
    const out = styleNarrationScript('わぁ！とっても素敵ですね！', NARRATOR_VOICES.mitsuri);
    expect(out).toBe('わぁ！とっても素敵ですね！');
  });

  it('21: styleNarrationScript strips Gojo signature phrases from Mitsuri output', () => {
    const out = styleNarrationScript('テスト結果が出ました。', NARRATOR_VOICES.mitsuri);
    expect(out).not.toContain('やっほー');
    expect(out).not.toContain('僕なら余裕');
  });

  it('22: styleNarrationScript preserves Japanese without applying English kana-stripping filter', () => {
    const out = styleNarrationScript('関数の実装が完了しました。確認してください。', NARRATOR_VOICES.mitsuri);
    expect(out).toContain('関数の実装が完了しました。');
    expect(/[\u3040-\u309F\u30A0-\u30FF]/.test(out)).toBe(true);
  });

  it('23: strips emojis, kaomoji, code blocks, and ellipses cleanly for Japanese Mitsuri text', () => {
    const raw = 'わぁ！完成しました✨ (≧▽≦) ```ts\nconst a = 1;\n``` 本当にすごい…！';
    const cleaned = cleanTextForNarration(raw);
    expect(cleaned).not.toContain('✨');
    expect(cleaned).not.toContain('(≧▽≦)');
    expect(cleaned).not.toContain('const a');
    expect(cleaned).not.toContain('…');
    expect(cleaned).toContain('完成しました');
  });

  it('24: hasPersonaSignature distinguishes Mitsuri openers from Gojo openers', () => {
    expect(hasPersonaSignature('わぁ！すごく綺麗ですね。', 'mitsuri')).toBe(true);
    expect(hasPersonaSignature('えへへ、できましたよ！', 'mitsuri')).toBe(true);
    expect(hasPersonaSignature('やっほー、大丈夫だよ。', 'mitsuri')).toBe(false);
    expect(hasPersonaSignature('やっほー、大丈夫だよ。', 'gojo_satoru')).toBe(true);
  });

  it('25: splits long Japanese Mitsuri narration cleanly within maxChunkChars', () => {
    const longJa = Array.from({ length: 14 }, (_, i) => `第${i + 1}のポイントはとても大切です。`).join('');
    const styled = styleNarrationScript(longJa, NARRATOR_VOICES.mitsuri);
    const chunks = splitNarrationChunks(styled, 160, 20);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(160);
    }
    expect(chunks.join('')).toContain('第14のポイント');
  });

  it('26: computes distinct speech segment cache hashes between mitsuri and gojo_satoru', () => {
    const text = normalizeSpeechPunctuation('わぁ！とても上手にできました！');
    const hMitsuri = computeSpeechSegmentHash('mitsuri', text);
    const hGojo = computeSpeechSegmentHash('gojo_satoru', text);
    expect(hMitsuri.startsWith('seg:mitsuri:')).toBe(true);
    expect(hMitsuri).not.toBe(hGojo);
  });

  it('27: old ID d13fed12650b448da3656fa0b9cab17f is completely absent from src/ and api/', () => {
    const voicesSrc = readRepoFile('src/lib/narratorVoices.ts');
    const appSrc = readRepoFile('src/App.tsx');
    const apiSrc = readRepoFile('api/_app.ts');
    expect(voicesSrc).not.toContain(OLD_REPLACED_ID);
    expect(appSrc).not.toContain(OLD_REPLACED_ID);
    expect(apiSrc).not.toContain(OLD_REPLACED_ID);
  });

  it('28: ChatInput renders both gojo_satoru and mitsuri options in Japanese mode', () => {
    const chatInputSrc = readRepoFile('src/components/ChatInput.tsx');
    expect(chatInputSrc).toContain("['gojo_satoru', 'mitsuri']");
    expect(chatInputSrc).toContain('preferredJapaneseNarrator');
  });

  it('29: App.tsx & MessageList.tsx persist and wire preferredJapaneseNarrator cleanly', () => {
    const appSrc = readRepoFile('src/App.tsx');
    const msgListSrc = readRepoFile('src/components/MessageList.tsx');
    expect(appSrc).toContain('themaster_japanese_narrator');
    expect(appSrc).toContain('preferredJapaneseNarrator');
    expect(appSrc).toContain("preset.id === 'mitsuri'");
    expect(msgListSrc).toContain('preferredJapaneseNarrator');
  });

  it('30: backend /api/tts/narrate resolves preferredJapaneseNarrator and adapts non-JA text when lang=ja', () => {
    const apiSrc = readRepoFile('api/_app.ts');
    expect(apiSrc).toContain("req.body?.preferredJapaneseNarrator === 'mitsuri'");
    expect(apiSrc).toContain("preset.id === 'mitsuri'");
    expect(apiSrc).toContain("preset.lang === 'ja' && !hasJapaneseKana");
  });
});
