
import { TheMasterCore } from "@/lib/shadowBrain";
import { MasterNeuralNetworkBridge, classifyImplicitVisualIntent, detectDetectiveIntent, getSystemPrompt, normalizeUserFacingError } from "@/lib/neuralBridge";
import { AIMode, Language, Message, Attachment, GroundingSource, WorkspaceFile } from "@/types";
import { buildAsciiTreeFromPaths } from "@/lib/fileGenerator";
import { inferMediaMimeType, isAudioMedia, isNativeMultimodalMedia, isVideoMedia } from "@/lib/mediaUtils";
import { getUiExtras } from "@/lib/i18nExtended";
import { getNarratorChatPromptDirective, NarratorPersonaState } from "@/lib/narratorVoices";
import {
  buildMedicalContextPrompt,
  ClinicalPersonaMode,
  detectMedicalIntent,
  maskMedicalPii,
} from "@/lib/medicalEngine";

export const brain = new TheMasterCore();
const client = new MasterNeuralNetworkBridge();

export function clearChatMemory() {
  brain.clear();
}

export function getMemoryData() {
  return {
    nodes: brain.getMemoryNodes(),
    stats: brain.getContext().memoryStats
  };
}

export function deleteMemoryNode(id: string) {
  brain.deleteNode(id);
}

export function tagMemoryNode(id: string, tag: string) {
  brain.tagNode(id, tag);
}

function summarizeFileExports(file: WorkspaceFile): string {
  if (file.isBinary || typeof file.content !== 'string') return '';
  if (!/\.(tsx?|jsx?|mjs|cjs)$/i.test(file.path)) return '';
  const c = file.content;
  const exps: string[] = [];
  if (/\bexport\s+default\b/.test(c)) exps.push('default');
  for (const m of c.matchAll(/\bexport\s+(?:async\s+)?(?:function\*?\s+|const\s+|let\s+|class\s+|interface\s+|type\s+)([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    if (!exps.includes(m[1])) exps.push(m[1]);
    if (exps.length >= 8) break;
  }
  return exps.length > 0 ? `exports: [${exps.join(', ')}]` : '';
}

export async function* sendMessageStream(
  message: string,
  history: Message[],
  mode: AIMode,
  language: Language,
  attachments: Attachment[] = [],
  signal?: AbortSignal,
  isEcoMode: boolean = false,
  model: string = 'gemini-3.1-flash-lite',
  _isApiOnline: boolean = true,
  username?: string,
  workspaceFiles: WorkspaceFile[] = [],
  workspaceName: string = 'project',
  enableWebSearch: boolean = false,
  narratorPersona: NarratorPersonaState = 'off',
  clinicalPersona: ClinicalPersonaMode = 'patient'
) {
  const isMedicalContext = mode === AIMode.MEDICAL || detectMedicalIntent(message);
  const maskedMedical = isMedicalContext ? maskMedicalPii(message) : null;
  const outboundUserText = maskedMedical ? maskedMedical.maskedText : message;

  brain.addMessage("user", outboundUserText);

  const context = brain.getContext();
  let enhancedContext = context.summary;

  // Identify if User is Owner TMkingreal / king
  if (username) {
    const norm = username.toLowerCase();
    if (norm.includes("kingreal") || norm.includes("tm_") || norm === "king") {
      enhancedContext += `\n\n[XÁC THỰC CHỦ SỞ HỮU]: Người dùng đang trò chuyện là TMkingreal (king), người sáng tạo ra TheMaster.`;
    }
  }

  const currentIQ = brain.getCognitiveLevel();

  // Collect any previously uploaded images in history so AI can embed them in docx/pptx across turns
  const historyImages: { id: string; name: string }[] = [];
  for (const h of history) {
    if (h.attachments) {
      for (const att of h.attachments) {
        if (att.type === 'image' && att.data) {
          historyImages.push({ id: att.id, name: att.name });
        }
      }
    }
  }
  if (historyImages.length > 0) {
    enhancedContext += `\n[ẢNH ĐÃ ĐÍNH KÈM TRONG HỘI THOẠI (dùng để chèn vào DOCX/PPTX nếu cần)]:\n` +
      historyImages.map((img, i) => `- Ảnh #${i + 1}: "${img.name}" -> IMAGE_ID: attach://${img.id}`).join('\n');
  }

  // Carry forward recent editable text/code attachments across turns if workspace is empty
  if (!workspaceFiles || workspaceFiles.length === 0) {
    const recentEditableAtts = new Map<string, { name: string; content: string; lang?: string }>();
    const currentAttNames = new Set((attachments || []).map((a) => a.name.toLowerCase()));
    for (const h of history) {
      for (const att of h.attachments || []) {
        if (typeof att.textContent === 'string' && att.textContent.trim() && !currentAttNames.has(att.name.toLowerCase())) {
          recentEditableAtts.set(att.name.toLowerCase(), {
            name: att.name,
            content: att.textContent,
            lang: att.detectedLanguage,
          });
        }
      }
    }
    if (recentEditableAtts.size > 0) {
      let attBudget = 28000;
      const attContextParts: string[] = [];
      for (const entry of recentEditableAtts.values()) {
        const snippet = entry.content.slice(0, 12000);
        if (attBudget - snippet.length < 0 && attContextParts.length > 0) break;
        attBudget -= snippet.length;
        attContextParts.push(
          `--- TỆP ĐÍNH KÈM TRƯỚC ĐÓ: ${entry.name}${entry.lang ? ` (${entry.lang})` : ''} ---\n\`\`\`\n${snippet}\n\`\`\``
        );
      }
      if (attContextParts.length > 0) {
        enhancedContext +=
          `\n\n[TỆP MÃ NGUỒN / VĂN BẢN ĐÃ GỬI TRONG HỘI THOẠI (hệ thống tự động áp dụng & lưu diff nếu bạn sửa bằng PATCH_FILE: ten_file hoặc FILENAME: ten_file)]:\n` +
          attContextParts.join('\n\n');
      }
    }
  }

  if (workspaceFiles && workspaceFiles.length > 0) {
    const allPaths = workspaceFiles.map(f => f.path);
    const pathsForTree = allPaths.length > 250 ? allPaths.slice(0, 250) : allPaths;
    const projectTree =
      buildAsciiTreeFromPaths(pathsForTree, workspaceName || 'project') +
      (allPaths.length > 250 ? `\n... (+${allPaths.length - 250} tệp khác trong workspace)` : '');
    const assetItems = workspaceFiles.filter(f => f.dataUrl || f.mimeType?.startsWith('image/'));
    const textFiles = workspaceFiles.filter(f => !f.isBinary && typeof f.content === 'string');
    const { runWorkspaceBuildCheck } = await import("@/lib/workspaceBuilder");
    const diag = runWorkspaceBuildCheck(workspaceFiles, workspaceName || 'project');

    const pkgFile = textFiles.find(f => f.path.toLowerCase() === 'package.json');
    let pkgDepsNote = '';
    if (pkgFile?.content) {
      try {
        const pkg = JSON.parse(pkgFile.content);
        const deps = Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) });
        if (deps.length > 0) pkgDepsNote = `\n- Dependencies trong package.json: ${deps.join(', ')}`;
      } catch {}
    }

    enhancedContext += `\n\n[THƯ MỤC DỰ ÁN WORKSPACE HIỆN TẠI: ${workspaceName || 'project'} (${workspaceFiles.length} tệp | Stack: ${diag.framework})]:\n${projectTree}${pkgDepsNote}`;

    if (diag.errors.length > 0 || diag.warnings.length > 0) {
      enhancedContext += `\n\n[CHẨN ĐOÁN LỖI & CẢNH BÁO HIỆN TẠI TRONG FOLDER]:`;
      if (diag.errors.length > 0) {
        enhancedContext += `\n- Lỗi (${diag.errors.length}):\n  • ${diag.errors.slice(0, 20).join('\n  • ')}`;
      }
      if (diag.warnings.length > 0) {
        enhancedContext += `\n- Cảnh báo (${diag.warnings.length}):\n  • ${diag.warnings.slice(0, 12).join('\n  • ')}`;
      }
    }

    const exportSummaryLines: string[] = [];
    for (const tf of textFiles) {
      const sym = summarizeFileExports(tf);
      if (sym) {
        exportSummaryLines.push(`- ${tf.path}: ${sym}`);
        if (exportSummaryLines.length >= 120) break;
      }
    }
    if (exportSummaryLines.length > 0) {
      enhancedContext += `\n\n[MỤC LỤC EXPORTS CỦA CÁC MODULE]:\n${exportSummaryLines.join('\n')}`;
    }

    if (assetItems.length > 0) {
      enhancedContext += `\n\n[ẢNH TRONG THƯ MỤC ASSET (dùng đường dẫn này trong code HTML/React hoặc DOCX/PPTX)]:\n` +
        assetItems.slice(0, 80).map(a => `- ${a.path}`).join('\n');
    }

    let charBudget = 90000;
    const priorityScore = (p: string) => {
      const l = p.toLowerCase();
      if (
        l === 'manifest.json' ||
        l.endsWith('/manifest.json') ||
        l === 'package.json' ||
        l === 'index.html' ||
        l === 'build.gradle' ||
        l === 'build.gradle.kts' ||
        l === 'gradle.properties' ||
        l.endsWith('/fabric.mod.json')
      ) return 0;
      if (
        /^(src\/)?(main|app|popup|content|background|options|sidepanel)\.(tsx|jsx|ts|js|vue|html|py)$/i.test(l) ||
        /screen\.(java|kt)$/i.test(l) ||
        /lang\/.*\.json$/i.test(l) ||
        /\.(frag|glsl|bf)$/i.test(l)
      ) return 1;
      return 2;
    };
    const sortedCode = [...textFiles].sort((a, b) => priorityScore(a.path) - priorityScore(b.path));
    enhancedContext += `\n\n[NỘI DUNG MÃ NGUỒN TRONG THƯ MỤC DỰ ÁN]:\n`;
    const omittedFiles: string[] = [];
    for (const file of sortedCode) {
      const rawContent = file.content || '';
      const wasTruncated = rawContent.length > 24000;
      const snippet = rawContent.slice(0, 24000);
      if (charBudget - snippet.length < 0 && enhancedContext.length > 95000) {
        omittedFiles.push(file.path);
        continue;
      }
      charBudget -= snippet.length;
      enhancedContext += `\n--- FILE: ${file.path}${wasTruncated ? ' [ĐÃ CẮT NGẮN]' : ''} ---\n\`\`\`\n${snippet}\n\`\`\`\n`;
    }
    if (omittedFiles.length > 0) {
      enhancedContext += `\n[CÁC TỆP CHƯA ĐỌC HẾT DO GIỚI HẠN NGỮ CẢNH]: ${omittedFiles.join(', ')}`;
    }
    enhancedContext += `\n(QUY TẮC BẮT BUỘC KHI CODE, TẠO FILE & SỬA FILE TRONG FOLDER:
1. Đọc kỹ toàn bộ cây thư mục, mục lục exports và chẩn đoán lỗi ở trên trước khi viết. Tìm đúng NGUYÊN NHÂN GỐC RỄ (đặc biệt sai default/named import, gọi sai hàm \`... is not a function\`, thiếu guard mảng/object null, sai props).
2. TUYỆT ĐỐI KHÔNG chỉ giải thích bằng lời khi người dùng yêu cầu tạo/sửa/thêm code — khi sửa tệp dài (> 40 dòng) đã có trong folder, ƯU TIÊN xuất \`PATCH_FILE: duong_dan/file.ext\` kèm \`<<<<<<< SEARCH ... ======= ... >>>>>>> REPLACE\` (hoặc unified \`diff\` \`@@ ... @@\`) để vá chính xác không mất code cũ; với tệp mới hoặc ngắn hãy xuất \`FILENAME: duong_dan/file.ext\`. Có thể dùng \`DELETE_FILE: duong_dan/file.ext\` khi cần xóa file. Kiểm tra đồng bộ mọi tệp gọi/import nhau.
3. Mỗi khối code xuất bằng \`FILENAME:\` phải ĐẦY ĐỦ 100% — TUYỆT ĐỐI CẤM \`// ...\`, \`// ... existing code ...\`, CẤM TS trong \`.js/.jsx\`, CẤM quên \`import { useState, ... } from 'react'\`, CẤM tạo import tới file không tồn tại.
4. Hệ thống sẽ tự động ghi vào folder, giữ lại diff hoàn tác 1-click và TỰ CHẠY THỬ CODE TRONG SANDBOX kiểm tra lỗi build & runtime trước khi giao cho người dùng.)`;
  }

  const hasWorkspaceFiles = Boolean(workspaceFiles && workspaceFiles.length > 0);
  let visualIntent = classifyImplicitVisualIntent(message);
  let visualSourceText = message;
  if (
    visualIntent.reason === 'plain_qa' &&
    /\b(?:vẽ|draw|redraw|render|dựng|tạo|làm\s+lại|không\s+(?:vẽ\s+)?ascii)\b/i.test(message) &&
    Array.isArray(history)
  ) {
    const prevUserMsgs = history.filter((m) => m.role === 'user' && typeof m.content === 'string').slice(-3);
    for (let idx = prevUserMsgs.length - 1; idx >= 0; idx--) {
      const candidateIntent = classifyImplicitVisualIntent(prevUserMsgs[idx].content);
      if (candidateIntent.preferModel3D || candidateIntent.preferShape2D || candidateIntent.preferPhysicsSim) {
        visualIntent = candidateIntent;
        visualSourceText = `${prevUserMsgs[idx].content} ${message}`;
        break;
      }
    }
  }
  const effectiveVisualIntent =
    hasWorkspaceFiles &&
    visualIntent.reason !== 'explicit_or_implicit_3d_4d' &&
    visualIntent.reason !== 'explicit_or_implicit_2d_shape' &&
    visualIntent.reason !== 'explicit_physics_or_blackhole' &&
    !visualIntent.preferFlowchart &&
    !visualIntent.preferChart
      ? undefined
      : visualIntent;

  if (effectiveVisualIntent) {
    if (effectiveVisualIntent.reason === 'explicit_physics_or_blackhole') {
      const imgGuide =
        attachments && attachments.length > 0
          ? ` Người dùng có đính kèm ẢNH bài toán/hiện tượng vật lý: hãy đọc thật kỹ mọi dữ kiện trong ảnh (góc dốc α, ma sát μ, độ cao h₀ / dropHeight, chiều dài dốc slopeLength, vận tốc v₀, khối lượng m₁/m₂, g...), tính kiểm chứng đúng định luật vật lý rồi xuất khối \`\`\`physics ... \`\`\` với tham số trích xuất chuẩn xác và gắn \`"sourceImage":"attach://${attachments[0].id}"\`.`
          : '';
      enhancedContext += `\n\n[GỢI Ý HỘP MÔ PHỎNG VẬT LÝ & HỐ ĐEN TRỰC QUAN]: Xuất khối tương tác (KHÔNG xuất code HTML/JS/Python, CẤM \`dalle.text2im\`, CẤM dùng nhầm \`orbit\` cho trượt/rơi tự do). Dùng \`\`\`blackhole ... \`\`\` cho hố đen (\`preset\`: \`"interstellar"\`|\`"phoenix_a"\`|\`"m87"\`|\`"sgr_a"\`|\`"ton_618"\`|\`"cygnus_x1"\`; \`viewMode\`: \`"visual"\`|\`"grid"\`|\`"split"\`) hoặc \`\`\`physics ... \`\`\` với ĐÚNG \`type\`: \`"incline"\` (trượt mặt phẳng nghiêng góc \`angleDeg\`, ma sát \`frictionMu\`, chiều dài \`slopeLength\`, rơi sau dốc \`dropHeight\`), \`"free_fall"\` (rơi tự do từ \`h0\`, cản \`drag\`), \`"pulley"\` (ròng rọc \`pulleyMode\`, \`mass\`, \`mass2\`), \`"projectile"\` (ném xiên/ngang từ \`h0\`, \`v0\`, \`angleDeg\`), \`"collision"\`, \`"ideal_gas"\`, \`"pendulum"\`, \`"spring"\`, \`"wave"\`, \`"electric_field"\`, \`"double_slit"\`, \`"radioactive"\`, \`"solar_system"\`, \`"orbit"\`.${imgGuide}`;
    } else if (effectiveVisualIntent.reason === 'explicit_or_implicit_3d_4d') {
      enhancedContext += `\n\n[GỢI Ý MÔ HÌNH 3D/4D/5D NGỮ CẢNH]: Yêu cầu này là dựng mô hình 3D, nhân vật 2D/anime, kiến trúc, vật thể, đa diện 4D/5D hoặc dựng 3D chuẩn từ ảnh 2D gốc. BẮT BUỘC xuất khối \`\`\`model3d ... \`\`\` JSON chuẩn (TUYỆT ĐỐI KHÔNG vẽ ASCII art, KHÔNG dùng \`\`\`tree, KHÔNG xuất \`main.txt\`, KHÔNG vẽ trên Oxyz). Ví dụ 4D tesseract: \`\`\`model3d\n{"title":"Tesseract 4D","category":"shape_4d","model4d":{"shape":"tesseract"}}\n\`\`\` | Ví dụ 5D penteract: \`\`\`model3d\n{"title":"Penteract 5D","category":"shape_5d","model5d":{"shape":"penteract"}}\n\`\`\` (hỗ trợ shape_4d: "tesseract","16cell","5cell","duoprism","clifford_torus"; shape_5d: "penteract","5orthoplex","5simplex","demipenteract","5torus"). Nếu người dùng đính kèm ảnh (nhân vật anime, người, tượng, vật thể...), LUÔN gắn \`"category":"image_3d"\` (hoặc \`"object_3d"\` kèm \`parts\` phụ trợ) với \`"image":"attach://IMAGE_ID"\`, \`"reconMode":"volumetric"\`, \`"depth":0.95\` để hệ thống tách nền & dựng khối 3D phồng 2 mặt giữ đúng hình dáng/màu sắc ảnh gốc (hoặc \`"lathe"\` cho đồ tròn xoay như chai/lọ/ly/bình). Nếu người dùng yêu cầu cụ thể xuất file .obj thuần, hãy xuất \`FILENAME: model.obj\` kèm khối \`\`\`obj ... \`\`\` hợp lệ để trình xem 3D Viewer render trực tiếp trong tin nhắn.`;
    } else if (effectiveVisualIntent.reason === 'explicit_or_implicit_2d_shape') {
      const isCadSheet = /(?:^|[\s,.;:!?("'“])(bảng\s*thiết\s*kế|bản\s*vẽ\s*kỹ\s*thuật|blueprint|cutaway|mặt\s*cắt|cad|project\s*1794)(?=$|[\s,.;:!?)”"'])/i.test(message);
      const refAttachmentHint =
        attachments && attachments.length > 0
          ? ` Người dùng có đính kèm ẢNH tham chiếu: hãy quan sát bố cục kỹ thuật, các lớp mặt cắt (cutaway), vòng đồng tâm, gân tăng cứng, chữ chú thích leader callouts và phong cách bảng vẽ giấy trắng / cyan trong ảnh để dựng lại thật sắc nét, cân đối.`
          : '';
      enhancedContext += isCadSheet
        ? `\n\n[GỢI Ý BẢNG THIẾT KẾ KỸ THUẬT CAD / BLUEPRINT]: Yêu cầu này là bảng thiết kế / bản vẽ kỹ thuật CAD 2D hoặc mặt cắt cutaway. BẮT BUỘC xuất khối \`\`\`blueprint ... \`\`\` (hoặc \`\`\`shape2d ... \`\`\`) chứa JSON chuẩn với \`"style":"blueprint_paper"\`, \`"coordSystem":"screen"\`, \`"viewBox":[0,0,1200,740]\`, \`"titleBlock":{"figure":"...","code":"...","scale":"...","stamp":"DECLASSIFIED"}\`, và \`shapes\` chi tiết gồm \`ellipse\`, \`polygon\` (\`hatch:"diag"\`), \`radial_vents\`, \`path\`, \`line\` (\`lineStyle:"centerline"\`), \`dimension\`, và nhiều \`callout\` chỉ dẫn từng bộ phận — hoặc \`{"preset":"radial_aircraft_cutaway","style":"blueprint_paper"}\` cho bản vẽ cutaway khí động học dạng đĩa tròn. TUYỆT ĐỐI KHÔNG vẽ ASCII art hay chỉ trả lời bằng chữ.${refAttachmentHint}`
        : `\n\n[GỢI Ý VẼ HÌNH 2 CHIỀU (2D)]: Yêu cầu này là vẽ hình học phẳng hoặc bản vẽ 2D. BẮT BUỘC xuất khối \`\`\`shape2d ... \`\`\` chứa JSON chuẩn (\`title\`, \`coordSystem\`, \`shapes\` gồm \`triangle\`, \`circle\`, \`rect\`, \`regular_polygon\`, \`segment\`, \`angle\`, \`right_angle\`, \`point\`, \`arc\`, \`path\`, \`text\`, \`callout\`, \`dimension\`) để hiển thị trong khung vẽ 2D có zoom/pan tương tác — TUYỆT ĐỐI KHÔNG vẽ ASCII art.${refAttachmentHint}`;
    } else if (effectiveVisualIntent.preferFlowchart) {
      enhancedContext += `\n\n[BẮT BUỘC VẼ BIỂU ĐỒ HOẠT ĐỘNG]: Người dùng đang yêu cầu vẽ biểu đồ/sơ đồ hoạt động, quy trình hoặc cơ chế vận hành. BẮT BUỘC xuất trực tiếp khối \`\`\`recharts ... \`\`\` với \`"type":"flowchart"\`, \`"title":"..."\`, \`"nodes":[{"id":"b1","label":"...","kind":"start|process|decision|io|end","description":"..."}]\`, \`"edges":[{"from":"b1","to":"b2","label":"..."}]\` (hoặc \`\`\`mermaid ... \`\`\`). TUYỆT ĐỐI KHÔNG chỉ giải thích bằng chữ suông và CẤM dùng \`vis_prompt\`.`;
    } else if (effectiveVisualIntent.reason === 'explicit_or_implicit_math_data') {
      enhancedContext += `\n\n[GỢI Ý TRỰC QUAN NGỮ CẢNH]: Câu hỏi này có yếu tố biểu đồ, hàm số/toán tọa độ/so sánh số liệu, lộ trình hoặc xu hướng. Hãy chủ động vẽ kèm biểu đồ \`\`\`recharts ... \`\`\` (hoặc \`\`\`tradingview ... \`\`\` nếu là giá tài sản) phù hợp dù người dùng không nhắc từ "vẽ". LƯU Ý: Nếu chỉ vẽ biểu đồ dữ liệu/lộ trình/hoạt động thông thường, KHÔNG xuất đồ thị hàm số/tọa độ.`;
    } else if (effectiveVisualIntent.reason === 'explicit_or_implicit_sheet') {
      enhancedContext += `\n\n[GỢI Ý BẢNG TÍNH NGỮ CẢNH]: Yêu cầu này cần bảng tính có công thức cộng/nhân/trung bình nhiều dòng. Hãy chủ động xuất khối \`\`\`spreadsheet ... \`\`\` chuẩn JSON với công thức (=SUM, =AVERAGE, =IF...) dù người dùng không gõ từ "bảng tính".`;
    } else if (effectiveVisualIntent.suppressVisuals && !/\b(?:vẽ|draw|render|dựng|tạo\s+hình)\b/i.test(message)) {
      enhancedContext += `\n\n[GỢI Ý NGỮ CẢNH]: Đây là câu hỏi chữ / hỏi đáp ngắn / lập trình — KHÔNG tự ý vẽ biểu đồ hay bảng tính thừa nếu không thực sự cần thiết.`;
    }
  }

  if (detectDetectiveIntent(message)) {
    enhancedContext += `\n\n[CHẾ ĐỘ TRINH THÁM & PHÁ ÁN CHUYÊN SÂU — CHỈ KÍCH HOẠT DO NGƯỜI DÙNG YÊU CẦU]:
Hãy vận dụng tư duy trinh thám phân tích sắc bén ở mức cao nhất:
1. **Khôi phục Dòng thời gian & Ràng buộc Vật lý/Số (Timeline & Physical Constraints)**: Đối chiếu từng mốc giờ, khoảng cách di chuyển, hiện trường, metadata, dấu vết vật lý hoặc kỹ thuật số để kiểm tra tính khả thi thực tế.
2. **Ma trận Mâu thuẫn & Kiểm tra Ngoại phạm (Alibi & Slip Detection)**: Chỉ ra mọi chi tiết tự mâu thuẫn trong lời khai, chi tiết "chỉ kẻ gây án mới biết", động cơ–phương tiện–cơ hội (Motive–Means–Opportunity), và nhận diện bẫy đánh lạc hướng (red herrings).
3. **Phân tách Bắt buộc**: Tách bạch rõ **[XÁC THỰC]** (sự kiện hiển nhiên trong đề bài) với **[SUY LUẬN]** (kết luận rút ra từ logic) — tuyệt đối không bịa thêm bằng chứng ngoài dữ kiện, nếu thiếu dữ kiện hãy chỉ rõ giả thuyết nào chưa thể chốt.
4. **Loại trừ Bayes & Kết luận**: Loại trừ lần lượt từng nghi phạm/giả thuyết bất khả thi, chấm độ tin cậy giả thuyết khả dĩ nhất và nêu ngắn gọn câu hỏi/manh mối cần kiểm chứng tiếp theo nếu vụ án còn điểm mở.`;
  }

  if (isMedicalContext && maskedMedical) {
    enhancedContext += `\n\n${buildMedicalContextPrompt(maskedMedical.maskedText, maskedMedical, clinicalPersona)}`;
  }

  if (narratorPersona !== 'off') {
    enhancedContext += getNarratorChatPromptDirective(narratorPersona);
  }

  const systemInstruction = getSystemPrompt(mode, language, context.profile, enhancedContext, isEcoMode, currentIQ, {
    userPrompt: outboundUserText,
    hasWorkspace: hasWorkspaceFiles,
    hasAttachments: Boolean(attachments && attachments.length > 0),
    visualIntent: effectiveVisualIntent,
  });

  const userParts: any[] = [{ text: outboundUserText }];
  let hasAudioAttachment = false;
  let hasVideoAttachment = false;

  attachments.forEach(att => {
    const normalizedMime = inferMediaMimeType(att.name, att.mimeType);
    const isAudio = isAudioMedia(normalizedMime, att.name);
    const isVideo = isVideoMedia(normalizedMime, att.name);
    const isNativeMultimodal = Boolean(att.data) && isNativeMultimodalMedia(normalizedMime, att.name);

    if (isAudio) hasAudioAttachment = true;
    if (isVideo) hasVideoAttachment = true;

    if (isNativeMultimodal) {
      userParts.push({ inlineData: { mimeType: normalizedMime, data: att.data } });

      if (att.textContent) {
        userParts[0].text += `\n\n[Tệp Tài Liệu: ${att.name}${att.detectedLanguage ? ` | Ngôn ngữ: ${att.detectedLanguage}` : ''}]\n${att.textContent}`;
      } else if (att.type === 'image' || normalizedMime.startsWith('image/')) {
        userParts[0].text += `\n\n[Đã đính kèm ảnh: "${att.name}" | IMAGE_ID để chèn vào DOCX/PPTX/model3d: attach://${att.id}]`;
      } else if (isVideo) {
        userParts[0].text += `\n\n[Đã đính kèm tệp Video (${normalizedMime}): ${att.name}]`;
      } else if (isAudio) {
        userParts[0].text += `\n\n[Đã đính kèm tệp Âm thanh (${normalizedMime}): ${att.name}]`;
      } else {
        userParts[0].text += `\n\n[Đã đính kèm tệp phương tiện đa phương thức (${normalizedMime}): ${att.name}]`;
      }
    } else {
      // For source code, text files and other document configurations
      userParts[0].text += `\n\n--- DỮ LIỆU TỆP ĐÍNH KÈM SẴN CÓ ---`;
      userParts[0].text += `\n- Tên tệp: ${att.name}`;
      userParts[0].text += `\n- Loại nội dung: ${normalizedMime || 'unknown'}`;
      if (att.detectedLanguage) {
        userParts[0].text += `\n- Ngôn ngữ phát hiện: ${att.detectedLanguage}`;
      }
      if (att.docPageCount) {
        userParts[0].text += `\n- Số trang/slide hiện có: ${att.docPageCount}`;
      }
      userParts[0].text += `\n- Kích thước: ${(att.size / 1024).toFixed(1)} KB`;
      if (att.textContent) {
        userParts[0].text += `\n- Nội dung tệp thực tế (khi sửa tệp này, hãy dùng \`PATCH_FILE: ${att.name}\` với SEARCH/REPLACE hoặc unified diff; nếu tạo file mới hoặc viết lại toàn bộ không lược bỏ thì dùng \`FILENAME: ${att.name}\` — hệ thống sẽ tự áp dụng thẳng vào tệp):\n\`\`\`\n${att.textContent}\n\`\`\``;
      }
      userParts[0].text += `\n---------------------------------------`;
    }
  });

  if (hasAudioAttachment || hasVideoAttachment) {
    userParts[0].text += `\n\n[YÊU CẦU PHÂN TÍCH MEDIA CHUẨN XÁC]: Hãy nghe/xem thật kỹ dữ liệu ${hasVideoAttachment ? 'video (cả hình ảnh từng khung cảnh, chữ trên màn hình OCR, âm thanh)' : 'âm thanh'} đính kèm. Trình bày có mốc thời gian [MM:SS - MM:SS], phiên âm nguyên văn chuẩn xác các đoạn lời thoại/âm thanh quan trọng, nêu chi tiết bối cảnh/nhịp điệu/chuyển cảnh/đối tượng. Chỉ báo cáo những gì thực sự nghe và thấy trong tệp, tuyệt đối không bịa thêm hoặc đoán mò chi tiết không có trong tệp.`;
  }

  // Context Pruning & Compaction so long chats with many messages never trigger 503 overload
  const isHeavyHistoryMode =
    mode === AIMode.CODE ||
    mode === AIMode.APP_PREVIEW ||
    mode === AIMode.DEEP ||
    mode === AIMode.RESEARCH ||
    mode === AIMode.TRADING;
  const historyLimit = isEcoMode || mode === AIMode.FAST ? -4 : isHeavyHistoryMode ? -14 : -10;
  const rawBrainPrior = context.recent.slice(historyLimit, -1);
  const rawUiPrior = Array.isArray(history)
    ? history
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0)
        .slice(historyLimit)
        .map((m) => ({ role: m.role, content: m.content }))
    : [];
  const priorHistory = rawBrainPrior.length >= rawUiPrior.length ? rawBrainPrior : rawUiPrior;

  const compactTurnText = (raw: string, isRecentTurn: boolean): string => {
    let txt = String(raw || '').trim();
    if (!txt) return '';
    if (isRecentTurn) {
      txt = txt.replace(/```[\s\S]{4000,}?```/g, '```[long block omitted]```');
      return txt.length > 3200 ? `${txt.slice(0, 3200)}\n...[truncated]` : txt;
    }
    txt = txt.replace(/```[\s\S]{600,}?```/g, '[omitted code/visual block]');
    return txt.length > 750 ? `${txt.slice(0, 750)}...[truncated]` : txt;
  };

  const totalHistoryCharBudget = isEcoMode || mode === AIMode.FAST ? 8000 : isHeavyHistoryMode ? 24000 : 16000;
  let usedHistoryChars = 0;
  const selectedTurnsReversed: { role: 'user' | 'model'; text: string }[] = [];

  for (let i = priorHistory.length - 1; i >= 0; i--) {
    const msg = priorHistory[i];
    const isRecentTurn = i >= priorHistory.length - 4;
    const rawCompacted = compactTurnText(msg.content || '', isRecentTurn);
    const compacted = isMedicalContext && msg.role === 'user' ? maskMedicalPii(rawCompacted).maskedText : rawCompacted;
    if (!compacted) continue;
    if (usedHistoryChars + compacted.length > totalHistoryCharBudget && selectedTurnsReversed.length >= 2) {
      break;
    }
    usedHistoryChars += compacted.length;
    selectedTurnsReversed.push({
      role: msg.role === 'user' ? 'user' : 'model',
      text: compacted,
    });
  }

  const contents: any[] = [];
  for (const item of selectedTurnsReversed.reverse()) {
    const prev = contents[contents.length - 1];
    if (prev && prev.role === item.role) {
      prev.parts[0].text += `\n\n${item.text}`;
    } else {
      contents.push({ role: item.role, parts: [{ text: item.text }] });
    }
  }

  const prevLast = contents[contents.length - 1];
  if (prevLast && prevLast.role === 'user' && attachments.length === 0) {
    prevLast.parts[0].text += `\n\n${userParts[0].text}`;
  } else {
    contents.push({
      role: 'user',
      parts: userParts
    });
  }

  let fullAssistantResponse = "";
  const logs: any[] = [];
  try {
    const config: any = { 
      systemInstruction,
      enableSearch: Boolean(enableWebSearch),
      enableDeepSearch: Boolean(enableWebSearch && (mode === AIMode.DEEP || mode === AIMode.RESEARCH)),
      fastNarratorMode: narratorPersona !== 'off',
      narratorPersona,
    };
    
    const stream = client.generateStream(contents, config, mode, signal, model, language);

    for await (const chunk of stream) {
      if (signal?.aborted) break;
      
      const rawTextChunk = chunk.text || '';
      const text = rawTextChunk.replace(/[✨🌟⭐🌠💫✦✧★☆]/g, '');
      const thought = chunk.thought;
      const sources = chunk.sources;
      fullAssistantResponse += text;

      yield { 
        text, 
        thought, 
        sources,
        terminalLogs: [] 
      };
    }

    // Guarantee interactive 3D/4D/5D rendering if the model ignored instructions and fell back to ASCII/text
    if (
      !signal?.aborted &&
      effectiveVisualIntent?.preferModel3D &&
      !/```(?:model3d|3dmodel|model4d|4d|model5d|5d|design3d|shape2d|2d|obj)\b/i.test(fullAssistantResponse)
    ) {
      let fallbackModelBlock = '';
      if (/5\s*d|5\s*chiều|5-?dimensional|pent[ae]r|pentact|5-?cube|5-?orthoplex|pentacross|5-?simplex|hexateron|demipenteract|5torus/i.test(visualSourceText)) {
        const { normalize5DShape } = await import("@/lib/model3dEngine");
        const shape5d = normalize5DShape(visualSourceText);
        fallbackModelBlock = `\n\n\`\`\`model3d\n${JSON.stringify({ title: `${shape5d} (5D)`, category: 'shape_5d', model5d: { shape: shape5d } })}\n\`\`\`\n`;
      } else if (/4\s*d|4\s*chiều|4-?dimensional|tess?err?|terr?ass?|hype?rcub|16-?cell|5-?cell|pentachoron|duoprism|clifford|đa\s+chiều/i.test(visualSourceText)) {
        const { normalize4DShape } = await import("@/lib/model3dEngine");
        const shape4d = normalize4DShape(visualSourceText);
        fallbackModelBlock = `\n\n\`\`\`model3d\n${JSON.stringify({ title: `${shape4d} (4D)`, category: 'shape_4d', model4d: { shape: shape4d } })}\n\`\`\`\n`;
      }
      if (fallbackModelBlock) {
        fullAssistantResponse += fallbackModelBlock;
        yield {
          text: fallbackModelBlock,
          thought: '',
          sources: [],
          terminalLogs: [],
        };
      }
    }

    if (
      !signal?.aborted &&
      effectiveVisualIntent?.preferShape2D &&
      !/```(?:blueprint|cad|cad2d|technical_drawing|shape2d|shape_2d|2d|svg)\b/i.test(fullAssistantResponse) &&
      /(?:^|[\s,.;:!?("'“])(bảng\s*thiết\s*kế|cutaway|project\s*1794|aircraft\s*structure|bản\s*vẽ\s*kỹ\s*thuật|đĩa\s*bay)(?=$|[\s,.;:!?)”"'])/i.test(visualSourceText)
    ) {
      const { createBlueprintPreset } = await import("@/lib/shape2dEngine");
      const presetSpec = createBlueprintPreset('radial_aircraft_cutaway', { style: 'blueprint_paper' });
      const fallbackBlueprintBlock = `\n\n\`\`\`blueprint\n${JSON.stringify({
        preset: 'radial_aircraft_cutaway',
        title: presetSpec.title,
        style: 'blueprint_paper',
      })}\n\`\`\`\n`;
      fullAssistantResponse += fallbackBlueprintBlock;
      yield {
        text: fallbackBlueprintBlock,
        thought: '',
        sources: [],
        terminalLogs: [],
      };
    }

    logs.length = 0;
    logs.push({ message: `[SOURCE: CLOUD_API] Data stream via TheMaster.`, type: 'info' });

    if (fullAssistantResponse.trim()) {
      brain.addMessage("assistant", fullAssistantResponse);
    }

    yield { 
      text: "", 
      isLearned: false,
      isUsedLocal: false,
      terminalLogs: logs
    };

  } catch (error: any) {
    if (error?.name === 'AbortError' || signal?.aborted) {
      throw error;
    }

    const errMsg = String(error?.message || '');
    const isQuota = error?.message?.includes('quota') || error?.status === 'RESOURCE_EXHAUSTED' || error?.code === 429 || errMsg.includes('429');
    const is503 = error?.code === 503 || error?.status === 'UNAVAILABLE' || /503|high demand|quá tải tạm thời|unavailable/i.test(errMsg);

    if (isQuota) {
      yield {
        text: getUiExtras(language).errors.quota429,
        terminalLogs: [{ message: '[API_ERROR] 429 Quota Exceeded', type: 'error' }]
      };
      return;
    }

    if (is503) {
      yield {
        text: getUiExtras(language).errors.overload503,
        terminalLogs: [{ message: '[API_ERROR] 503 Service Unavailable', type: 'error' }]
      };
      return;
    }

    throw new Error(normalizeUserFacingError(error?.message || error, undefined, undefined, language));
  }
}

/**
 * Sends a message stream to the AI and processes memory updates.
 * 
 * @example
 * // Basic Chat
 * for await (const chunk of sendMessageStream("Hello", [], AIMode.CHAT, Language.VIETNAMESE)) {
 *   console.log(chunk.text);
 * }
 * 
 * @example
 * // Research mode with English output
 * for await (const chunk of sendMessageStream("Analyze this", [], AIMode.RESEARCH, Language.ENGLISH)) {
 *   if (chunk.sources) console.log(chunk.sources);
 * }
 * 
 * @example 
 * // Programming aid
 * for await (const chunk of sendMessageStream("Write a python script", [], AIMode.CODE, Language.ENGLISH)) {
 *   // Response will contain syntax-highlighted code blocks
 * }
 */
export async function translateMessage(content: string, targetLanguage: Language): Promise<string> {
  const systemInstruction = [
    "TheMaster Deep Translation Core — specialist in standard languages, regional dialects, slang, Sino-Vietnamese (Hán-Việt / Chữ Hán / Chữ Nôm), classical/ancient languages (Classical Chinese, Latin, Ancient Greek, Sanskrit, Pali, Old Norse, Old English), and rare/minority languages.",
    "Preserve formatting, code blocks, and nuance. When translating dialects, Sino-Vietnamese, or ancient/rare scripts, provide accurate natural translation plus brief gloss/phonetics or Hán-Việt reading when helpful."
  ].join(' ');
  const contents = [{
    role: 'user',
    parts: [{
      text: `Translate the following content accurately to ${targetLanguage}. Recognize regional idioms/dialects, Hán-Việt / Chữ Nôm nuances, or classical/ancient terms faithfully while maintaining technical formatting:\n\n${content}`
    }]
  }];

  try {
    const response = await client.generateResponse(contents, { systemInstruction }, AIMode.FAST);
    return response.text || content;
  } catch {
    return content;
  }
}
