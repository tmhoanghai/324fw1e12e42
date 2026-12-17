import { describe, it, expect } from 'vitest';
import {
  NARRATOR_VOICES,
  FISH_AUDIO_EMOTION_TAGS,
  GROX_AIGHT_BET_SEGMENT_HASH,
  VILLAGER_MP3_SEGMENT_HASH,
  computeSpeechSegmentHash,
  normalizeSpeechPunctuation,
  resolveNarratorForText,
  resolveGroxAudioMode,
  resolveVillagerAudioMode,
  isVillagerMistakeTrigger,
  isGroxWorkTask,
  cleanTextForNarration,
  splitNarrationChunks,
  styleNarrationScript,
  stripAudioEmotionTags,
  getNarratorChatPromptDirective,
} from '../src/lib/narratorVoices';

describe('narratorVoices', () => {
  it('registers correct Fish Audio reference IDs, avatars, and all 18 Fish Audio emotion tags', () => {
    expect(NARRATOR_VOICES.lookout3d.fishReferenceId).toBe('16749e5a6bfc4b32b5a7f913acf902f4');
    expect(NARRATOR_VOICES.villager.fishReferenceId).toBe('66dc936019fb4d389f74b00193652d75');
    expect(NARRATOR_VOICES.villager.avatarUrl).toBe(
      'https://media.forgecdn.net/avatars/thumbnails/1744/148/256/256/639109862378356827.png'
    );
    expect(NARRATOR_VOICES.grox.fishReferenceId).toBe('c10d2ba10aa5464998b429c543e3c5e8');
    expect(NARRATOR_VOICES.gojo_satoru.fishReferenceId).toBe('a5eab92b94334b32808e2f62bbc63d41');
    expect(NARRATOR_VOICES.gojo_satoru.avatarUrl).toContain('RueT5wWnuSozVeqxGRCBCncWiFRPvAa1BDiTLxfd3v0hAESjkW_hSPx5F8');
    expect(FISH_AUDIO_EMOTION_TAGS).toHaveLength(18);
    expect(getNarratorChatPromptDirective('grox')).toContain('=))');
    expect(getNarratorChatPromptDirective('grox')).toContain('NEVER use XD or cute emojis/kaomoji');
    expect(getNarratorChatPromptDirective('grox')).toContain('NEVER output Fish Audio emotion bracket tags');
    expect(getNarratorChatPromptDirective('lookout3d')).toContain('NEVER use XD or cute emojis/kaomoji');
    const villagerDirective = getNarratorChatPromptDirective('villager');
    expect(villagerDirective).toContain('Gen-Z Minecraft Villager');
    expect(villagerDirective).toContain('no cap');
    expect(villagerDirective).toContain('XD (Villager only)');
    expect(villagerDirective).toContain('NEVER say "AYO CHILL"');
  });

  it('resolves explicit narrator selection and preferred English narrator', () => {
    expect(resolveNarratorForText('lookout3d', 'こんにちは', 'ja').id).toBe('lookout3d');
    expect(resolveNarratorForText('villager', 'Hello world', 'en').id).toBe('villager');
    expect(resolveNarratorForText('grox', 'Hello world', 'en').id).toBe('grox');
    expect(resolveNarratorForText('gojo_satoru', 'Hello world', 'en').id).toBe('gojo_satoru');
    expect(resolveNarratorForText('auto', 'Hello world', 'en', 'villager').id).toBe('villager');
    expect(resolveNarratorForText('auto', 'Hello world', 'en', 'grox').id).toBe('grox');
    expect(resolveNarratorForText('auto', 'In Japanese people say ありがとう.', 'English', 'grox').id).toBe('grox');
    expect(resolveNarratorForText('auto', 'こんにちは', 'ja', 'grox').id).toBe('gojo_satoru');
  });

  it('strips code blocks, chart blocks, inline code, math, cute/laughing kaomoji & emoticons, star emojis, and breathless punctuation', () => {
    const raw =
      "Meeting at 10:30 is ready :3 >_< ^w^ UwU <3 (｡•ᴗ•｡) (≧▽≦) (●'◡'●) (ﾉ◕ヮ◕)ﾉ (๑˃ᴗ˂)و ＼(＾▽＾)／ 🥺🔥✨... ```ts\nconst x = 1;\n``` ```chart\n{\"type\":\"bar\"}\n``` Done building =)) :)) :D =D XD~!";
    const cleaned = cleanTextForNarration(raw);
    expect(cleaned).toContain('10:30');
    expect(cleaned).not.toMatch(/(?<!\d):3(?!\d)/);
    expect(cleaned).not.toContain('>_<');
    expect(cleaned).not.toContain('<3');
    expect(cleaned).not.toContain('^w^');
    expect(cleaned).not.toContain('UwU');
    expect(cleaned).not.toContain('(｡•ᴗ•｡)');
    expect(cleaned).not.toContain('(≧▽≦)');
    expect(cleaned).not.toContain("(●'◡'●)");
    expect(cleaned).not.toContain('(ﾉ◕ヮ◕)ﾉ');
    expect(cleaned).not.toContain('(๑˃ᴗ˂)و');
    expect(cleaned).not.toContain('＼(＾▽＾)／');
    expect(cleaned).not.toContain('=))');
    expect(cleaned).not.toContain(':))');
    expect(cleaned).not.toContain('XD');
    expect(cleaned).not.toContain('🥺');
    expect(cleaned).not.toContain('🔥');
    expect(cleaned).not.toContain('const x');
    expect(cleaned).not.toContain('bar');
    expect(cleaned).not.toContain('✨');
    expect(cleaned).not.toContain('...');
    expect(cleaned).not.toContain('~');
    expect(cleaned).toContain('Meeting at 10:30 is ready');
    expect(cleaned).toContain('Done building');
  });

  it('enforces mutual exclusion between grox-aight-bet.mp3 and [playful]HEY YO CHILLL!!!, expands task/mistake triggers, and formats Grox vs LookOut3D lets go', () => {
    // 1. Work requests -> aight bet mp3 ONLY, NEVER AYO CHILL, no forbidden phrases
    const workMode = resolveGroxAudioMode('làm dùm mình cái giao diện web này', 'Your layout is done and ready.');
    expect(workMode.useAightBetMp3).toBe(true);
    expect(workMode.useAyoChill).toBe(false);
    expect(isGroxWorkTask('vẽ giúp mình hình tròn', '')).toBe(true);
    expect(isGroxWorkTask('làm cho mình một trang quản lý bán hàng', '')).toBe(true);
    expect(isGroxWorkTask('can you build a pricing table for me', '')).toBe(true);

    const styledGroxWork = styleNarrationScript(
      'Ayo, check this out! Honestly, your chart is ready. To be honest, this is clean.',
      NARRATOR_VOICES.grox,
      12000,
      { useAightBetMp3: true, userPrompt: 'vẽ dùm mình biểu đồ này' }
    );
    expect(styledGroxWork.toUpperCase()).not.toContain('AYO CHILL');
    expect(styledGroxWork.toUpperCase()).not.toContain('HEY YO CHILLL');
    expect(styledGroxWork.toLowerCase()).not.toMatch(/^(?:\[[^\]]+\]\s*)?ayo\b/);
    expect(styledGroxWork.toLowerCase()).not.toContain('aight bet');
    expect(styledGroxWork.toLowerCase()).not.toContain('to be honest');
    expect(styledGroxWork.toLowerCase()).not.toContain('this is clean');
    expect(styledGroxWork.toLowerCase()).not.toContain('honestly');
    expect(styledGroxWork).toMatch(/\[(?:excited|happy|proud|confident|playful|smug|delighted)\]/);
    expect(styledGroxWork).toMatch(/(?:\[playful\]let's \[playful\] go|Ready To Roll|Keep Pushing|What Next|Next One)/);

    // 2. Hard / error-fix / mistake correction -> [playful]HEY YO CHILLL!!! ONLY, NEVER aight bet mp3
    const hardMode = resolveGroxAudioMode('cái này quá khó và bị lỗi crash', 'Server error found.');
    expect(hardMode.useAightBetMp3).toBe(false);
    expect(hardMode.useAyoChill).toBe(true);
    expect(hardMode.isHardOrWarning).toBe(true);

    const mistakeMode = resolveGroxAudioMode('bạn làm sai rồi chỗ này chưa đúng đâu', 'My bad, let me fix that part.');
    expect(mistakeMode.useAightBetMp3).toBe(false);
    expect(mistakeMode.useAyoChill).toBe(true);
    expect(mistakeMode.isHardOrWarning).toBe(true);

    const fixWorkMode = resolveGroxAudioMode('sửa bug giúp mình', 'Fixed the broken bug now.');
    expect(fixWorkMode.isHardOrWarning).toBe(true);
    expect(fixWorkMode.useAightBetMp3).toBe(false);
    expect(fixWorkMode.useAyoChill).toBe(true);

    const fixSimpleMode = resolveGroxAudioMode('fix đi', 'Fixed it now.');
    expect(fixSimpleMode.isHardOrWarning).toBe(true);
    expect(fixSimpleMode.useAightBetMp3).toBe(false);
    expect(fixSimpleMode.useAyoChill).toBe(true);

    const wrongDrawMode = resolveGroxAudioMode('vẽ sai rồi, vẽ hình như này à???', 'My bad, let me redraw that properly.');
    expect(wrongDrawMode.isHardOrWarning).toBe(true);
    expect(wrongDrawMode.useAightBetMp3).toBe(false);
    expect(wrongDrawMode.useAyoChill).toBe(true);

    const overTheTopMode = resolveGroxAudioMode('vẽ cái gì lố quá với kì lạ và quá khó đi', 'Whoa, that is wild.');
    expect(overTheTopMode.useAightBetMp3).toBe(false);
    expect(overTheTopMode.useAyoChill).toBe(true);

    const styledGroxChaos = styleNarrationScript(
      'There is a broken bug crashing the server. こんにちは',
      NARRATOR_VOICES.grox,
      12000,
      { useAightBetMp3: false, userPrompt: 'sửa bug giúp mình' }
    );
    expect(styledGroxChaos).toContain('[playful]HEY YO CHILLL!!!');
    expect(normalizeSpeechPunctuation(styledGroxChaos)).toContain('[playful]HEY YO CHILLL!!!');
    expect(styledGroxChaos).toContain('[frustrated]');
    expect(styledGroxChaos).toContain('Broken bug');
    expect(styledGroxChaos).not.toContain('Broken! bug');
    expect(styledGroxChaos).not.toContain('こんにちは');
    expect(stripAudioEmotionTags(styledGroxChaos)).not.toContain('[frustrated]');
    expect(stripAudioEmotionTags(styledGroxChaos)).not.toContain('[playful]');

    // 3. Greeting / Over-the-top & weird wild ideas -> [playful]HEY YO CHILLL!!! ONLY; Calm Q&A -> normal Grox opener
    const chatMode = resolveGroxAudioMode(
      'chào bạn hôm nay sao rồi',
      'I am doing great today and ready to help you with anything you want to build.'
    );
    expect(chatMode.useAightBetMp3).toBe(false);
    expect(chatMode.useAyoChill).toBe(true);
    const styledGroxGreeting = styleNarrationScript(
      'Doing great today and ready to help!',
      NARRATOR_VOICES.grox,
      12000,
      { useAightBetMp3: false, userPrompt: 'chào bạn hôm nay sao rồi' }
    );
    expect(styledGroxGreeting).toContain('[playful]HEY YO CHILLL!!!');

    const boldWorkMode = resolveGroxAudioMode(
      'làm dùm mình ý tưởng táo bạo xây thành phố trên sao Hỏa với cá mập bắn laser đi!',
      'That is a wild cosmic blueprint.'
    );
    expect(boldWorkMode.isBoldOrWild).toBe(true);
    expect(boldWorkMode.isWorkTask).toBe(true);
    expect(boldWorkMode.useAightBetMp3).toBe(false);
    expect(boldWorkMode.useAyoChill).toBe(true);

    const terrasactDrawMode = resolveGroxAudioMode('draw me an terrasact', 'Here is your 4D tesseract model.');
    expect(terrasactDrawMode.isWorkTask).toBe(true);
    expect(terrasactDrawMode.useAightBetMp3).toBe(true);
    expect(terrasactDrawMode.useAyoChill).toBe(false);
    const styledGroxBold = styleNarrationScript(
      'A Mars city powered by plasma domes is bold indeed.',
      NARRATOR_VOICES.grox,
      12000,
      { useAightBetMp3: false, userPrompt: 'ý tưởng táo bạo quá đi!' }
    );
    expect(styledGroxBold).toContain('[playful]HEY YO CHILLL!!!');

    const calmQaMode = resolveGroxAudioMode(
      'Explain how React useEffect works.',
      'React useEffect synchronizes components with external systems.'
    );
    expect(calmQaMode.useAightBetMp3).toBe(false);
    expect(calmQaMode.useAyoChill).toBe(false);
    const styledGroxCalm = styleNarrationScript(
      'Coffee gives great focus in the morning.',
      NARRATOR_VOICES.grox,
      12000,
      { useAightBetMp3: false, userPrompt: 'Explain how coffee affects morning focus.' }
    );
    expect(styledGroxCalm.toUpperCase()).not.toContain('AYO CHILL');
    expect(styledGroxCalm.toUpperCase()).not.toContain('HEY YO CHILLL');
    expect(styledGroxCalm).toMatch(/\[(?:excited|happy|proud|confident|playful|smug|delighted)\]/);

    // Ensure diverse endings across distinct messages
    const distinctEndings = new Set(
      [
        'Alpha chart ready.',
        'Beta layout built cleanly.',
        'Gamma data processed fast.',
        'Delta report exported now.',
        'Epsilon server running smooth.',
        'Zeta style updated right now.',
      ].map((msg) =>
        styleNarrationScript(msg, NARRATOR_VOICES.grox, 12000, {
          useAightBetMp3: true,
          userPrompt: 'làm dùm mình',
        })
      )
    );
    expect(distinctEndings.size).toBeGreaterThanOrEqual(4);

    // 4. LookOut3D keeps plain "Let's go!" without "[playful]let's [playful] go" tags
    const styledLookout = styleNarrationScript('The model is built and ready.', NARRATOR_VOICES.lookout3d);
    expect(styledLookout).toContain('The model is built and ready.');
    expect(styledLookout.toLowerCase()).toContain("let's go");
    expect(styledLookout).not.toContain("[playful]let's [playful] go");
    expect(styledLookout.toLowerCase()).not.toContain('this is clean');

    // 5. Grox speaks "let's go" strictly as "[playful]let's [playful] go" and at most once
    const groxSingleLetsGo = styleNarrationScript(
      "Let's go ahead and review this setup! The build is done, let's go!",
      NARRATOR_VOICES.grox,
      12000,
      { useAightBetMp3: true, userPrompt: 'làm dùm mình' }
    );
    expect(groxSingleLetsGo).toContain("[playful]let's [playful] go");
    expect(normalizeSpeechPunctuation(groxSingleLetsGo)).toContain("[playful]let's [playful] go");
    expect(groxSingleLetsGo.match(/(?:\[playful\]\s*)?\blet['’]?s(?:\s+\[playful\])?\s+go\b/gi) || []).toHaveLength(1);

    const lookoutSingleLetsGo = styleNarrationScript(
      "Let's go check out the dashboard! Everything works great, let's go!",
      NARRATOR_VOICES.lookout3d
    );
    expect(lookoutSingleLetsGo.match(/\blet['’]?s\s+go\b/gi) || []).toHaveLength(1);
    expect(lookoutSingleLetsGo).not.toContain('[playful]');
  });

  it('preserves full long chat content, splits chunks with [playful]let\'s [playful] go intact, and hashes segments deterministically', () => {
    const paragraphs = Array.from({ length: 10 }, (_, idx) =>
      `Point number ${idx + 1} explains an important detail accurately so nothing in the response is ever omitted or cut off.`
    ).join(' ');
    const styledFull = styleNarrationScript(paragraphs, NARRATOR_VOICES.grox, 12000, {
      useAightBetMp3: false,
      userPrompt: 'Explain these points',
    });
    expect(styledFull).toContain('Point number 1');
    expect(styledFull).toContain('Point number 10');

    const allChunks = splitNarrationChunks(styledFull, 340, 40);
    expect(allChunks.length).toBeGreaterThanOrEqual(4);
    expect(allChunks.join(' ')).toContain('Point number 10');
    for (const chunk of allChunks) {
      expect(chunk.length).toBeLessThanOrEqual(340);
    }

    const h1 = computeSpeechSegmentHash('grox', "[playful]let's [playful] go!!");
    const h2 = computeSpeechSegmentHash('grox', "[playful]let's [playful] go!!");
    const h3 = computeSpeechSegmentHash('lookout3d', "[playful]let's [playful] go!!");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(GROX_AIGHT_BET_SEGMENT_HASH).toBe('seg:grox:asset_aight_bet_mp3');
    expect(VILLAGER_MP3_SEGMENT_HASH).toBe('seg:villager:asset_grox_villager_mp3');
  });

  it('handles Gen-Z Minecraft Villager mistake triggers with grox-villager.mp3 (never AYO CHILL!) and non-mistake no-cap answers', () => {
    // Normal question with Gen-Z "no cap" should NOT trigger mistake mode
    expect(isVillagerMistakeTrigger('What is 2 plus 2?', 'Bro, 2 plus 2 is 4, no cap.')).toBe(false);
    const normalMode = resolveVillagerAudioMode('Explain photosynthesis', 'Plants turn sunlight into energy, bro, no cap.');
    expect(normalMode.isMistake).toBe(false);
    expect(normalMode.useVillagerMp3).toBe(false);
    expect(normalMode.useAyoChill).toBe(false);

    const styledNormal = styleNarrationScript(
      'Plants turn sunlight into energy, bro.',
      NARRATOR_VOICES.villager,
      12000,
      { useVillagerMp3: false, userPrompt: 'Explain photosynthesis' }
    );
    expect(styledNormal.toUpperCase()).not.toContain('AYO CHILL');

    // Mistake prompts ALWAYS trigger grox-villager.mp3 and NEVER use AYO CHILL!
    const mistakeSamples = [
      'bạn trả lời sai rồi',
      'you got that wrong bro',
      'câu trước bị sai bét rồi',
      'that answer is wrong, fix it',
      'nói sai rồi kìa',
      'incorrect answer, try again',
    ];
    const modes = mistakeSamples.map((prompt) =>
      resolveVillagerAudioMode(prompt, 'Here is the updated answer.')
    );
    expect(modes.every((m) => m.isMistake && m.useVillagerMp3 && !m.useAyoChill)).toBe(true);

    const styledEvenWithoutFlag = styleNarrationScript(
      'AYO CHILL! Okay, the real answer is 42.',
      NARRATOR_VOICES.villager,
      12000,
      { useVillagerMp3: false, userPrompt: 'bạn trả lời sai rồi' }
    );
    expect(styledEvenWithoutFlag.toUpperCase()).not.toContain('AYO CHILL');

    const styledWithMp3 = styleNarrationScript(
      'The real answer is 42.',
      NARRATOR_VOICES.villager,
      12000,
      { useVillagerMp3: true, userPrompt: 'bạn trả lời sai rồi' }
    );
    expect(styledWithMp3.toUpperCase()).not.toContain('AYO CHILL');
  });
});
