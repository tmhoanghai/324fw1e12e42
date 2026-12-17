export function extractDallePromptText(text: string): string | null {
  const trimmed = String(text || '').trim();
  if (!trimmed || !/dalle\.text2im/i.test(trimmed)) return null;

  try {
    const startIdx = trimmed.indexOf('{');
    const endIdx = trimmed.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      const outer = JSON.parse(trimmed.slice(startIdx, endIdx + 1));
      if (outer && typeof outer.action === 'string' && /dalle/i.test(outer.action)) {
        if (typeof outer.action_input === 'string') {
          try {
            const inner = JSON.parse(outer.action_input);
            if (inner?.prompt) return String(inner.prompt);
          } catch {
            const m = outer.action_input.match(/"prompt"\s*:\s*"([^"]+)"/i);
            if (m) return m[1];
            return outer.action_input;
          }
        } else if (outer.action_input && typeof outer.action_input.prompt === 'string') {
          return outer.action_input.prompt;
        }
      }
    }
  } catch {
    // Fallback regex extraction when streaming/partially malformed JSON
  }

  const promptMatch = trimmed.match(/\\?"prompt\\?"\s*:\s*\\?"((?:[^"\\]|\\.)*)\\?"/i);
  if (promptMatch?.[1]) {
    return promptMatch[1].replace(/\\"/g, '"');
  }
  return trimmed;
}

export function isDalleToolJsonPayload(text: string): boolean {
  const s = String(text || '').trim();
  return /\{\s*"action"\s*:\s*"dalle\.text2im"/i.test(s) || (s.includes('"dalle.text2im"') && s.includes('"action_input"'));
}

export function isPhysicsOrBlackHolePrompt(text: string): boolean {
  const s = String(text || '').toLowerCase();
  return /\b(black\s*hole|hố\s*đen|gargantua|interstellar|phoenix\s*a|m87\*?|sgr\s*a\*?|sagittarius\s*a|ton\s*618|cygnus\s*x-?1|accretion\s*disk|đĩa\s*bồi\s*tụ|event\s*horizon|chân\s*trời\s*sự\s*kiện|spaghettification|gravitational\s*lensing|thấu\s*kính\s*hấp\s*dẫn|spacetime\s*grid|không[\s-]*thời\s*gian|solar\s*system|hệ\s*mặt\s*trời|hành\s*tinh|planet|mô\s*phỏng\s*vật\s*l[ýí]|vật\s*l[ýí]\s*(?:10|11|12|đại\s*học|nâng\s*cao)|physics\s*sim(?:ulation)?|mặt\s*phẳng\s*nghiêng|trượt\s*dốc|incline|rơi\s*tự\s*do|tăng\s*tốc\s*rơi|free[\s-]*fall|ròng\s*rọc|atwood|pulley|định\s*luật\s*newton|newton|quán\s*tính|phản\s*lực|con\s*lắc|pendulum|ném\s*(?:xiên|ngang|đứng)|projectile|con\s*lắc\s*lò\s*xo|harmonic\s*oscillator|va\s*chạm\s*đàn\s*hồi|collision\s*sim|giao\s*thoa\s*sóng|wave\s*interference|khí\s*lý\s*tưởng|ideal\s*gas|điện\s*trường|lực\s*lorentz|electric\s*field|nam\s*châm|năm\s*trâm|từ\s*trường|từ\s*quyển|magnetic\s*field|magnetosphere|cảm\s*ứng\s*điện\s*từ|faraday|phanh\s*từ|eddy\s*brake|làm\s*chậm\s*vật|phân\s*hạch|nhiệt\s*hạch|fission|fusion|urani\w*|u-?235|lượng\s*tử|quantum|đường\s*hầm|bohr|quang\s*phổ|giãn\s*nở\s*thời\s*gian|time\s*dilation|khe\s*y-?âng|double[\s-]*slit|phóng\s*xạ|bán\s*rã|radioactive|n-body|kepler|gia\s*tốc\s*(?:hạt|thẳng)|máy\s*gia\s*tốc|particle\s*accelerator|lhc|cyclotron|linac|synchrotron|cern|higgs|định\s*l[íý]\s*(?:lượng\s*tử|vật\s*l[ýí])|redstone(?:\s*minecraft)?|minecraft\s*(?:redstone|piston|mạch|logic)|đá\s*đỏ)\b/i.test(
    s
  );
}
