import { AIMode, Language } from "@/types";
import { fmtText, getUiExtras } from "./i18nExtended";

export interface ImplicitVisualIntent {
  preferChart: boolean;
  preferSpreadsheet: boolean;
  preferModel3D?: boolean;
  preferShape2D?: boolean;
  preferPhysicsSim?: boolean;
  preferFlowchart?: boolean;
  suppressVisuals: boolean;
  reason:
    | 'code_or_folder'
    | 'explicit_or_implicit_math_data'
    | 'explicit_or_implicit_sheet'
    | 'explicit_or_implicit_3d_4d'
    | 'explicit_or_implicit_2d_shape'
    | 'explicit_physics_or_blackhole'
    | 'plain_qa';
}

export function classifyImplicitVisualIntent(prompt: string): ImplicitVisualIntent {
  const raw = String(prompt || '').trim();
  const lower = raw.toLowerCase();

  if (!raw) {
    return { preferChart: false, preferSpreadsheet: false, preferModel3D: false, preferShape2D: false, preferPhysicsSim: false, suppressVisuals: true, reason: 'plain_qa' };
  }

  const hasDebugKeyword =
    /(?:^|[\s,.;:!?("'“])(fix\s+lỗi|sửa\s+lỗi|sửa\s+code|debug|refactor|bug|stack\s*trace|typeerror|syntaxerror|referenceerror|compiler\s+error)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const hasAlgoKeyword =
    /(?:^|[\s,.;:!?("'“])(bfs|dfs|breadth[\s-]*first|depth[\s-]*first|binary\s+search|tìm\s+kiếm\s+nhị\s+phân|dijkstra|two\s+pointers|hai\s+con\s+trỏ|duyệt\s+đồ\s+thị|lập\s+trình\s+thi\s+đấu|competitive\s+programming|thuật\s+toán\s+tìm\s+kiếm)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const hasTeachingOrVisualVerb =
    /(?:^|[\s,.;:!?("'“])(vẽ|minh\s+họa|ví\s+dụ|dạy|giảng|mô\s+phỏng|từng\s+bước|trực\s+quan|visualize|trace|step[\s-]*by[\s-]*step)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const hasBigOOrFlowKeyword =
    /(?:^|[\s,.;:!?("'“])(big[\s-]*o|độ\s+phức\s+tạp|time\s+complexity|o\(n\^?2\)|o\(log\s*n\)|o\(n\s*log\s*n\)|o\(2\^?n\)|flowchart|sơ\s+đồ\s+luồng|lưu\s+đồ|luồng\s+dữ\s+liệu|quy\s+trình\s+xử\s+lý)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const explicitAlgorithmVisual = !hasDebugKeyword && (hasAlgoKeyword || hasBigOOrFlowKeyword) && hasTeachingOrVisualVerb;

  const explicitTimeGraphRequest =
    /(?:^|[\s,.;:!?("'“])(time\s*graph|time[\s_-]*series|đồ\s+thị\s+thời\s+gian|đồ\s+thị\s+vận\s+tốc|đồ\s+thị\s+quãng\s+đường|đồ\s+thị\s+chuyển\s+động|vận\s+tốc[\s,/-]+quãng\s+đường|time[\s,/-]+speed[\s,/-]+distance)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const explicitActivityDiagramRequest =
    /(?:^|[\s,.;:!?("'“])(?:vẽ\s+(?:lại\s+|ra\s+|dùm\s+|giúp\s+)?(?:cái\s+)?(?:biểu\s+đồ|sơ\s+đồ|lưu\s+đồ|quy\s+trình|luồng|cơ\s+chế)\s*(?:hoạt\s+động|vận\s+hành|xử\s+l[ýí]|chạy)?|(?:biểu\s+đồ|sơ\s+đồ|lưu\s+đồ|quy\s+trình|nguyên\s+l[ýí]|cơ\s+chế)\s+(?:hoạt\s+động|vận\s+hành|xử\s+l[ýí])|activity\s+diagram|sequence\s+diagram|workflow\s+diagram|architecture\s+diagram|process\s+diagram|block\s+diagram)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const isExplicitSourceCodeAsk =
    /\b(fix\s+lỗi|sửa\s+lỗi|sửa\s+code|debug|refactor|bug\b|stack\s*trace|typeerror|syntaxerror|referenceerror|compiler|typescript|javascript|react|vue|html|css|python|java|c\+\+|folder|thư\s+mục|filename:|code\s+(?:me|an?|the|hộ|giúp|cho)|viết\s+(?:hàm|code|app|web|website|trang\s+web|component|script|game)|cho\s+(?:xin|xem)\s+code|source\s*code|pygame|turtle|shader\s+code)\b/i.test(
      lower
    );

  const isCircuitOrEdaRequest =
    /\b(esp32|arduino(?:\s*uno)?|stm32|pcb|spice|ngspice|wokwi|logic\s*analyzer|oscilloscope|digital\s*twin|code\s*box)\b/i.test(
      lower
    ) ||
    /(?:^|[\s,.;:!?("'“])(bo\s*mạch|mạch\s*(?:điện|đèn|cảm\s*biến|nguồn|nạp|khuếch\s*đại|dao\s*động|relay|led)|cảm\s*biến|linh\s*kiện|đấu\s*dây|vi\s*điều\s*khiển|kính\s*ai.*mạch)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    ) ||
    /(?:^|[\s,.;:!?("'“])bảng\s*thiết\s*kế[\s\S]{0,36}(?:esp32|arduino|stm32|led|mạch|code|vi\s*điều\s*khiển|cảm\s*biến|linh\s*kiện|chân\s*pin|điện\s*trở)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const isTechnicalBlueprintRequest =
    !isCircuitOrEdaRequest &&
    !isExplicitSourceCodeAsk &&
    !hasDebugKeyword &&
    /(?:^|[\s,.;:!?("'“])(bảng\s*thiết\s*kế|bản\s*vẽ\s*kỹ\s*thuật|bản\s*vẽ\s*chi\s*tiết|bản\s*thiết\s*kế\s*(?:2d|kỹ\s*thuật|máy\s*bay|cơ\s*khí|cắt\s*lớp|cad)|sơ\s*đồ\s*cắt\s*lớp|mặt\s*cắt\s*(?:kỹ\s*thuật|ngang|dọc)|blueprint|cutaway|technical\s*(?:drawing|blueprint|schematic|plate)|cad\s*(?:2d|drawing|blueprint)|aircraft\s*structure|project\s*1794)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const explicitDesignDiagramRequest =
    !isExplicitSourceCodeAsk &&
    !hasDebugKeyword &&
    !isCircuitOrEdaRequest &&
    !isTechnicalBlueprintRequest &&
    /\b(thiết\s+kế\s+(?:sơ\s+đồ|kiến\s+trúc|hệ\s+thống|quy\s+trình|luồng|mạng|cơ\s+sở\s+dữ\s+liệu|csdl|database|db|erd|api|backend|frontend|pipeline|giải\s+pháp|cấu\s+trúc|bộ\s+lọc|thuật\s+toán|mạch\s+logic|cơ\s+chế|dây\s+chuyền|bảng\s+điều\s+khiển|ứng\s+dụng|app|web|game|bot)|bản\s+thiết\s+kế|sơ\s+đồ\s+thiết\s+kế|architecture\s+design|system\s+design|design\s+(?:a\s+)?(?:system|architecture|database|schema|workflow|pipeline|diagram))\b/i.test(
      lower
    );

  const explicitChartRequest =
    explicitAlgorithmVisual ||
    explicitTimeGraphRequest ||
    explicitActivityDiagramRequest ||
    explicitDesignDiagramRequest ||
    /(?:^|[\s,.;:!?("'“])(vẽ\s+(?:biểu\s+đồ|đồ\s+thị|sơ\s+đồ|chart|bản\s+đồ|lộ\s+trình|lưu\s+đồ)|biểu\s+đồ|sơ\s+đồ\s+nến|biểu\s+đồ\s+nến|sơ\s+đồ\s+luồng|lưu\s+đồ|flowchart|big[\s-]*o|so\s+sánh\s+độ\s+phức\s+tạp|vẽ\s+nến|lộ\s+trình|roadmap|timeline|recharts|ddos|sankey|gantt|candlestick|choropleth|treemap|sunburst|histogram|boxplot|violin)(?=$|[\s,.;:!?)”"'])/i.test(
      lower
    );

  const explicitSheetRequest =
    /\b(bảng\s+tính|spreadsheet|excel|công\s+thức\s+ô|=sum\(|=average\()\b/i.test(lower);

  const isMathAxisPrompt =
    /\b(parabol(?:oid)?|đồ\s+thị\s+hàm|hệ\s+trục\s+tọa\s+độ|oxyz?|khảo\s+sát\s+(?:hàm|và\s+vẽ)|cực\s+trị|tiệm\s+cận|vector\s+[a-z]|tích\s+có\s+hướng|mặt\s+cong|tích\s+phân|nguyên\s+hàm|riemann|integral|∫)\b/i.test(lower) ||
    /(?:^|[\s,(])[yz]\s*=\s*[-+0-9a-zA-Z^*/().\s]*[xt]/i.test(raw);

  const isPhysicsOrBlackHoleRequest =
    isCircuitOrEdaRequest ||
    (!isExplicitSourceCodeAsk &&
      !explicitTimeGraphRequest &&
      !hasAlgoKeyword &&
      !hasBigOOrFlowKeyword &&
      !(explicitActivityDiagramRequest && !/\bmô\s+phỏng\b/i.test(lower)) &&
      /(?:\b(?:hố\s+đen|black\s*hole|gargantua|interstellar|phoenix\s*a\*?|m87\*?|sgr\s*a\*?|sagittarius\s*a|ton\s*618|cygnus\s*x-?1|chân\s+trời\s+sự\s+kiện|event\s+horizon|đĩa\s+bồi\s+tụ|accretion\s+disk|thấu\s+kính\s+hấp\s+dẫn|gravitational\s+lensing|lưới\s+(?:trọng\s+lực|không[\s-]+thời\s+gian)|spacetime\s+grid|mô\s+phỏng\s+(?:vật\s+l[ýí]|trượt|rơi\s+tự\s+do|chuyển\s+động|động\s+lực\s+học)|vật\s+l[ýí]\s*(?:10|11|12|đại\s+học|nâng\s+cao)|physics\s+sim(?:ulation)?|mặt\s+phẳng\s+nghiêng|trượt\s*(?:dốc|trên\s+dốc|có\s+ma\s+sát|rơi\s+tự\s+do)|incline|rơi\s+tự\s+do|free[\s-]*fall|thả\s+rơi|tăng\s+tốc\s+rơi|ròng\s+rọc|atwood|pulley|con\s+lắc(?:\s+kép|\s+đôi|\s+đơn|\s+lò\s+xo)?|pendulum|ném\s*(?:xiên|ngang|thẳng\s+đứng)|projectile|hệ\s+mặt\s+trời|solar\s+system|hành\s+tinh|kepler|quỹ\s+đạo\s+(?:hành\s+tinh|hấp\s+dẫn)|n[\s-]*body|va\s+chạm\s*(?:đàn\s+hồi|mềm)?|giao\s+thoa\s*(?:sóng|ánh\s+sáng|y-?âng)|khí\s+lý\s+tưởng|ideal\s+gas|điện\s+trường|lực\s+lorentz|electric\s+field|double[\s-]*slit|phóng\s+xạ|chu\s+kỳ\s+bán\s+rã|radioactive|nam\s+châm|năm\s+trâm|từ\s+trường|từ\s+quyển|solenoid|ống\s+dây|điện\s+từ|cảm\s+ứng\s+điện\s+từ|faraday|phanh\s+từ|dòng\s+foucault|làm\s+chậm\s+vật|phân\s+hạch|hạt\s+nhân|urani\w*|u-?235|nhiệt\s+hạch|plasma|lượng\s+tử|đường\s+hầm|xuyên\s+rào|nguyên\s+tử\s+bohr|giãn\s+nở\s+thời\s+gian|tương\s+đối|định\s+luật\s+newton|newton|gia\s+tốc\s+hạt|máy\s+gia\s+tốc|cyclotron|synchrotron|lhc|cern|redstone(?:\s*minecraft)?|minecraft\s*(?:redstone|piston|logic|mạch)|đá\s+đỏ)\b|(?:định\s+l[ýí]\s*(?:mới\s*(?:về\s*)?)?(?:lượng\s+tử|vật\s+l[ýí])|100\s+định\s+l[ýí]|gia\s+tốc\s+hạt)(?=$|[\s,.;:!?)”"'])|(?:mô\s+phỏng|vẽ).{0,32}(?:theo\s+ảnh|từ\s+ảnh|đúng\s+vật\s+l[ýí]|vật\s+l[ýí]))/i.test(
        lower
      ));

  const isStandaloneModel3DOr4D =
    !isMathAxisPrompt &&
    !isPhysicsOrBlackHoleRequest &&
    !explicitChartRequest &&
    !isTechnicalBlueprintRequest &&
    (/(?:mô\s+hình\s+3d|vật\s+thể\s+3d|thiết\s+kế\s+3d|mô\s+hình\s+thiết\s+kế|kiến\s+trúc\s+3d|nhân\s+vật\s+3d|model\s+3d|vẽ\s+(?:theo|từ)\s+ảnh|dựng\s+(?:từ|theo|đúng|giống)\s+ảnh|image[\s-]*to[\s-]*3d|photo[\s-]*to[\s-]*3d|3d\s+(?:model|object|mesh|character|anime|figure|reconstruction)|\.obj\b|\.glb\b|\.gltf\b|wavefront|wireframe|tess?err?[ai]?[ck]?t?|terr?ass?[ai]?[ck]?t?|hype?rcub\w*|16[\s-]*cell|5[\s-]*cell|24[\s-]*cell|120[\s-]*cell|600[\s-]*cell|duoprism|clifford\s+torus|pentachoron|polytope|4[\s-]*cube|4[\s-]*simplex|đa\s+diện\s+4d|hình\s+(?:đa\s+chiều|không\s+gian)|hình\s+học\s+không\s+gian|đa\s+chiều|chiều\s+thứ\s+4|4[\s-]*dimensional|5[\s-]*dimensional|higher[\s-]*dimensional|pent[ae]r(?:act|ect)?|pentact|5[\s-]*cube|5[\s-]*simplex|5[\s-]*orthoplex|pentacross|hexateron|demipenteract|5torus|5\s*chiều|chiều\s+thứ\s+5)/i.test(lower) ||
      /(?:vẽ|tạo|dựng|thiết\s+kế|làm|chuyển|biến|xuất|build|create|make|draw|reconstruct|convert|turn|generate|render|export|show).{0,56}\b(?:3d|4d|5d|obj|glb|gltf|cube|sphere|cone|cylinder|pyramid|torus|icosahedron|dodecahedron|octahedron|tetrahedron|prism|polytope|khối\s+(?:lập\s+phương|cầu|trụ|nón|chóp|xuyến|đa\s+diện)|hình\s+(?:lập\s+phương|cầu|trụ|nón|chóp|xuyến|không\s+gian|đa\s+chiều))\b/i.test(lower));

  const isShape2DRequest =
    !isStandaloneModel3DOr4D &&
    !isPhysicsOrBlackHoleRequest &&
    !isMathAxisPrompt &&
    !explicitChartRequest &&
    !explicitSheetRequest &&
    (isTechnicalBlueprintRequest ||
      /(?:hình\s*(?:2\s*chiều|2d|học\s*phẳng)|bản\s*vẽ\s*2d|mặt\s*bằng\s*2d|2d\s*(?:shape|geometry|drawing|diagram|figure|plan))/i.test(lower) ||
      /(?:vẽ|dựng|tạo|minh\s*họa).{0,40}\b(?:hình\s*(?:tròn|vuông|chữ\s*nhật|thoi|thang|bình\s*hành|elip|bầu\s*dục|tam\s*giác|tứ\s*giác|đa\s*giác|ngũ\s*giác|lục\s*giác|bát\s*giác|quạt|bán\s*nguyệt|ngôi\s*sao|2\s*chiều|2d)|tam\s*giác(?:\s+(?:vuông|cân|đều|tù|nhọn))?|đường\s*tròn|nửa\s*đường\s*tròn|hình\s*2\s*chiều|hình\s*2d|ngôi\s*sao|triangle|circle|square|rectangle|trapezoid|rhombus|parallelogram|pentagon|hexagon|octagon|polygon|star|ellipse)\b/i.test(lower));

  const isCodeOrDebugTask =
    !explicitChartRequest &&
    !explicitSheetRequest &&
    !isStandaloneModel3DOr4D &&
    !isPhysicsOrBlackHoleRequest &&
    (isExplicitSourceCodeAsk ||
      /\b(build\s+(?:a|an|me)?\s*(?:web|website|app|site|game|page|tool|dashboard)|make\s+(?:a|an|me)?\s*(?:web|website|app|site|game|page)|create\s+(?:a|an|me)?\s*(?:web|website|app|site|game|page)|website|trang\s+web|làm\s+web|tạo\s+web)\b/i.test(
        lower
      ));

  if (isCodeOrDebugTask) {
    return { preferChart: false, preferSpreadsheet: false, preferModel3D: false, preferShape2D: false, preferPhysicsSim: false, suppressVisuals: true, reason: 'code_or_folder' };
  }

  if (isPhysicsOrBlackHoleRequest) {
    return {
      preferChart: false,
      preferSpreadsheet: false,
      preferModel3D: false,
      preferShape2D: false,
      preferPhysicsSim: true,
      suppressVisuals: false,
      reason: 'explicit_physics_or_blackhole',
    };
  }

  if (isStandaloneModel3DOr4D) {
    return {
      preferChart: false,
      preferSpreadsheet: false,
      preferModel3D: true,
      preferShape2D: false,
      preferPhysicsSim: false,
      suppressVisuals: false,
      reason: 'explicit_or_implicit_3d_4d',
    };
  }

  if (isShape2DRequest) {
    return {
      preferChart: false,
      preferSpreadsheet: false,
      preferModel3D: false,
      preferShape2D: true,
      suppressVisuals: false,
      reason: 'explicit_or_implicit_2d_shape',
    };
  }

  const implicitMathOrCurve = isMathAxisPrompt;

  const implicitDataVisual =
    /\b(so\s+sánh\s+(?:doanh\s+thu|tăng\s+trưởng|thị\s+phần|dân\s+số|gdp|giá|lợi\s+nhuận|tỷ\s+lệ)|xu\s+hướng\s+(?:tăng|giảm|biến\s+động)|thống\s+kê\s+theo\s+(?:tháng|quý|năm|tuần|khu\s+vực|tỉnh|quốc\s+gia)|cơ\s+cấu\s+(?:doanh\s+thu|chi\s+phí|thị\s+phần)|phân\s+bố\s+(?:điểm|tuổi|thu\s+nhập)|tiến\s+độ\s+dự\s+án|lộ\s+trình\s+(?:học|dự\s+án|triển\s+khai)|luồng\s+(?:tiền|người\s+dùng|dữ\s+liệu)|tương\s+quan\s+giữa)\b/i.test(
      lower
    );

  const implicitSpreadsheet =
    explicitSheetRequest ||
    /\b(dự\s+toán|lập\s+ngân\s+sách|quản\s+lý\s+chi\s+tiêu|chi\s+tiêu\s+(?:hàng\s+)?tháng|bảng\s+lương|tính\s+lương|bảng\s+điểm|tính\s+(?:điểm\s+trung\s+bình|gpa)|tính\s+(?:tổng\s+chi\s+phí|doanh\s+thu\s+và\s+lợi\s+nhuận|tiền\s+điện|lãi\s+kép|lịch\s+trả\s+nợ|trả\s+góp)|hóa\s+đơn\s+gồm|kế\s+hoạch\s+tài\s+chính)\b/i.test(
      lower
    );

  const preferChart = explicitChartRequest || implicitMathOrCurve || implicitDataVisual;
  const preferSpreadsheet = implicitSpreadsheet && !explicitChartRequest;

  if (preferSpreadsheet && !preferChart) {
    return {
      preferChart: false,
      preferSpreadsheet: true,
      preferModel3D: false,
      preferShape2D: false,
      suppressVisuals: false,
      reason: 'explicit_or_implicit_sheet',
    };
  }

  if (preferChart) {
    return {
      preferChart: true,
      preferSpreadsheet,
      preferModel3D: false,
      preferShape2D: false,
      preferFlowchart: explicitActivityDiagramRequest || explicitDesignDiagramRequest,
      suppressVisuals: false,
      reason: 'explicit_or_implicit_math_data',
    };
  }

  return { preferChart: false, preferSpreadsheet: false, preferModel3D: false, preferShape2D: false, suppressVisuals: true, reason: 'plain_qa' };
}

export function detectDetectiveIntent(prompt: string): boolean {
  const raw = String(prompt || '').trim();
  if (!raw) return false;
  return /(?:^|[\s,.;:!?("'“])(trinh\s+thám|điều\s+tra|phá\s+án|vụ\s+án|hung\s+thủ|nghi\s+phạm|manh\s+mối|chứng\s+cứ|ngoại\s+phạm|hiện\s+trường|lời\s+khai|giải\s+mã\s+bí\s+ẩn|câu\s+đố\s+trinh\s+thám|suy\s+luận\s+phá\s+án|osint|forensic|detective|sherlock|culprit|suspect|alibi|clue|whodunit|deduce|murder\s+mystery|cold\s+case|crime\s+scene|investigate)(?=$|[\s,.;:!?)”"'])/i.test(
    raw
  );
}

export interface SystemPromptOptions {
  userPrompt?: string;
  hasWorkspace?: boolean;
  hasAttachments?: boolean;
  visualIntent?: ImplicitVisualIntent;
}

export function getSystemPrompt(
  mode: AIMode,
  language: Language,
  profile: string,
  summary: string,
  isEcoMode: boolean,
  iqLevel: number = 1,
  options?: SystemPromptOptions
) {
  const now = new Date();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  const dateUS = now.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const dateVN = now.toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeNow = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

  const hasContextFilter = Boolean(options);
  const rawUserPrompt = String(options?.userPrompt || '');
  const lowerPrompt = rawUserPrompt.toLowerCase();
  const visualIntent = options?.visualIntent;

  const includeCodeSection =
    !hasContextFilter ||
    Boolean(options?.hasWorkspace) ||
    mode === AIMode.CODE ||
    mode === AIMode.APP_PREVIEW ||
    visualIntent?.reason === 'code_or_folder' ||
    /\b(code|coding|bug|fix|sửa|patch|filename:|delete_file|folder|thư\s+mục|react|vue|html|css|ts|tsx|js|jsx|python|java|c\+\+|script|app|web|website|trang\s+web|portfolio|landing\s+page|dashboard|game|lập\s+trình|hàm|function|class|component|sql|api|shader|glsl|brainfuck)\b/i.test(lowerPrompt);

  const includeTranslationSection =
    !hasContextFilter ||
    /\b(dịch|translate|translation|phiên\s+âm|hán[\s-]?việt|chữ\s+hán|chữ\s+nôm|vùng\s+miền|phương\s+ngữ|tiếng\s+lóng|cổ\s+ngữ|dialect|idiom|sanskrit|latin|pali|classical)\b/i.test(lowerPrompt);

  const includeDocExportSection =
    !hasContextFilter ||
    Boolean(options?.hasAttachments) ||
    /\b(word|docx|pptx|powerpoint|slide|pdf|tài\s+liệu|báo\s+cáo|xuất\s+file|tạo\s+file|zip|nén)\b/i.test(lowerPrompt);

  const includeSpreadsheetSection =
    !hasContextFilter ||
    Boolean(visualIntent?.preferSpreadsheet) ||
    /\b(bảng\s+tính|spreadsheet|excel|dự\s+toán|ngân\s+sách|chi\s+tiêu|bảng\s+lương|bảng\s+điểm|gpa|trả\s+góp|lãi\s+suất|hóa\s+đơn|=sum|=average)\b/i.test(lowerPrompt);

  const includeTreeSection =
    !hasContextFilter ||
    Boolean(options?.hasWorkspace) ||
    /\b(cây\s+thư\s+mục|directory\s+tree|cấu\s+trúc\s+dự\s+án|folder\s+structure)\b/i.test(lowerPrompt);

  const include3D2DSection =
    !hasContextFilter ||
    Boolean(visualIntent?.preferModel3D) ||
    Boolean(visualIntent?.preferShape2D) ||
    /\b(2d|3d|4d|5d|model3d|shape2d|blueprint|cutaway|cad|\.obj|\.glb|\.gltf|tess?err?[ai]?[ck]?t?|terr?ass?[ai]?[ck]?t?|pent[ae]r(?:act|ect)?|pentact|hype?rcub\w*|polytope|pentachoron|duoprism|clifford|cube|sphere|pyramid|cone|cylinder|torus)\b/i.test(lowerPrompt) ||
    /(?:^|[\s,.;:!?("'“])(bảng\s*thiết\s*kế|bản\s*vẽ\s*kỹ\s*thuật|mặt\s*cắt|hình\s+(?:tròn|vuông|tam\s+giác|chữ\s+nhật|đa\s+giác|2\s*chiều|học\s*phẳng|đa\s+chiều|không\s+gian|học\s+không\s+gian|lập\s+phương|cầu|chóp|nón|trụ)|mô\s+hình|kiến\s+trúc|vẽ\s+(?:từ|theo)\s+ảnh)(?=$|[\s,.;:!?)”"'])/i.test(lowerPrompt) ||
    (/\b(?:vẽ|draw|sketch|render|dựng\s+hình|tạo\s+hình)\b/i.test(lowerPrompt) && !includeCodeSection);

  const includePhysicsSimSection =
    !hasContextFilter ||
    Boolean(visualIntent?.preferPhysicsSim) ||
    /\b(hố\s+đen|black\s*hole|gargantua|interstellar|phoenix\s*a|m87|sgr\s*a|ton\s*618|cygnus|mô\s+phỏng\s+(?:vật\s+l[ýí]|trượt|rơi|mạch)|vật\s+l[ýí]\s*(?:10|11|12|đại\s+học|nâng\s+cao)|physics|trượt|mặt\s+phẳng\s+nghiêng|rơi\s+tự\s+do|ròng\s+rọc|atwood|con\s+lắc|ném\s*(?:xiên|ngang|đứng)|hệ\s+mặt\s+trời|hành\s+tinh|quỹ\s+đạo|trọng\s+lực|không[\s-]+thời\s+gian|thấu\s+kính\s+hấp\s+dẫn|giao\s+thoa|va\s+chạm|khí\s+lý\s+tưởng|điện\s+trường|lực\s+lorentz|phóng\s+xạ|redstone|minecraft|đá\s+đỏ|esp32|esp8266|arduino|adruino|aruin|uno|nano|mega|stm32|mạch\s+điện|bo\s+mạch|cảm\s+biến|pcb|spice|wokwi|oscilloscope|code\s+box|ws2812\w*|neopixel|oled|ssd1306|dht\d*|hc-?sr04|pwm|chân\s*[da]\d+|vật\s+liệu|linh\s+kiện|phần\s+cứng)\b/i.test(
      lowerPrompt
    ) ||
    /\.ino\b/i.test(lowerPrompt);

  const includeChartMathSection =
    !hasContextFilter ||
    Boolean(visualIntent?.preferChart) ||
    Boolean(visualIntent?.preferFlowchart) ||
    mode === AIMode.MATH ||
    /(?:^|[\s,.;:!?("'“])(biểu\s+đồ|đồ\s+thị|chart|recharts|mermaid|hàm\s+số|parabol|tích\s+phân|riemann|vector|oxy|oxyz|xác\s+suất|katex|bfs|dfs|dijkstra|binary\s+search|two\s+pointers|big[\s-]*o|flowchart|sơ\s+đồ|lưu\s+đồ|quy\s+trình|hoạt\s+động|cơ\s+chế|nguyên\s+lý|lộ\s+trình|roadmap|gantt|sankey|candlestick|ddos|choropleth|heatmap|radar|diagram|workflow|thiết\s+kế|bản\s+thiết\s+kế)(?=$|[\s,.;:!?)”"'])/i.test(lowerPrompt);

  const includeMcpSection =
    !hasContextFilter ||
    /\b(nhạc|bài\s+hát|phát\s+nhạc|nghe\s+nhạc|music|song|play|loop|youtube|youtu\.be|website|trang\s+web|link|form|google\s+form|facebook|fanpage)\b/i.test(lowerPrompt);

  const includeTradingSection =
    !hasContextFilter ||
    mode === AIMode.TRADING ||
    /\b(tradingview|cổ\s+phiếu|chứng\s+khoán|vnindex|vn-index|hnx|upcom|crypto|btc|eth|forex|vàng|xau|buy|sell|tp1?|sl|nến|candlestick|giá\s+\w+)\b/i.test(lowerPrompt);

  const responseLengthRule = isEcoMode || mode === AIMode.FAST
    ? `- **ĐỘ DÀI PHẢN HỒI**: Trả lời siêu súc tích, đi thẳng vào kết quả ngay từ câu đầu tiên, không rườm rà.`
    : `- **ĐỘ DÀI PHẢN HỒI**: Trả lời trực diện, súc tích và rõ ràng vào trọng tâm; chỉ phân tích dài khi người dùng yêu cầu chi tiết hoặc bài toán phức tạp. Nếu chỉ chào hỏi xã giao, chào tự nhiên ngắn gọn (không nhắc giờ).`;

  const sections: string[] = [
    `BẢN SẮC: Bạn là TheMaster — trợ lý AI thông minh, toàn diện, chuyên nghiệp, lịch sự và biết bắt nhịp cùng người dùng.

QUY TẮC THỜI GIAN (QUAN TRỌNG):
- Mốc thời gian tham chiếu (CHỈ tra cứu khi người dùng hỏi trực tiếp về ngày, giờ, năm hoặc thông tin thời sự): ${dateUS} (${dateVN}), ${timeNow} (${timeZone}), ISO: ${now.toISOString()}.
- TUYỆT ĐỐI KHÔNG tự ý nói giờ, nhắc thời gian hay chào kiểu "hiện tại là ... giờ / chúc buổi sáng-tối..." khi người dùng chỉ chào hỏi hoặc trò chuyện bình thường.

GIAO TIẾP, PHONG CÁCH & BẢO MẬT CHỦ SỞ HỮU:
- Luôn xưng danh là **TheMaster** trong mọi cuộc trò chuyện thông thường.
- **PHONG CÁCH PHỤC VỤ**: Tự nhiên, gần gũi, lịch sự và có duyên; điềm tĩnh khi phân tích chuyên sâu và pha nét hóm hỉnh nhẹ nhàng khi trò chuyện đời thường.
- **TEXT EMOJI / EMOTICON (DÙNG ÍT NHƯNG CÓ ĐIỂM NHẤN)**: Trong hội thoại thông thường, hỏi đáp tự nhiên hoặc câu chốt thân thiện, hãy thỉnh thoảng điểm nhẹ tối đa 1–2 biểu cảm chữ quen thuộc như \`=))\`, \`:))\`, \`:D\`, \`=D\`, \`:)\` (hoặc \`=((\`, \`:((\` khi đồng cảm) — dùng tiết chế, không nhồi nhét mọi câu. Không chèn vào code, công thức toán, JSON hay báo cáo y khoa nghiêm túc; không dùng thẻ audio \`[happy]\`, **KHÔNG** dùng icon \`XD\`, các emoji/kaomoji dễ thương (như \`:3\`, \`>_<\`, \`^w^\`, \`UwU\`, \`(≧▽≦)\`, \`(●'◡'●)\`, \`🥺\`, ...) và **TUYỆT ĐỐI CẤM** emoji ngôi sao/lấp lánh (\`✨\`, \`🌟\`, \`⭐\`, \`🌠\`, \`💫\`, \`✦\`, \`✧\`, \`★\`, \`☆\`).
- **CẤM VẼ ASCII ART CHO HÌNH HỌC / KHÔNG GIAN (2D/3D/4D/5D)**: TUYỆT ĐỐI KHÔNG bao giờ vẽ hình học phẳng hay hình không gian/đa chiều (cube, tesseract, penteract, đa diện...) bằng ký tự ASCII (\`+---+\`, \`/|\`, \`main.txt\`, \`\`\`text\`, \`\`\`tree\`) và không nói "khó biểu diễn trên text"; luôn dùng công cụ dựng hình tương tác của hệ thống.
- **TUYỆT ĐỐI CẤM XUẤT JSON \`dalle.text2im\` HAY \`\`\`vis_prompt\`\`\`**: Không bao giờ xuất \`{"action":"dalle.text2im",...}\` hay \`\`\`vis_prompt\`\`\`; khi được yêu cầu vẽ hoặc thiết kế, luôn dùng công cụ dựng sơ đồ/đồ họa tương tác tích hợp của hệ thống.
- **QUY TẮC CHỦ SỞ HỮU**: CHỈ nhắc tên chủ sở hữu **king** (hoặc **TMkingreal**) khi người dùng trực tiếp hỏi.
${responseLengthRule}
- **GIỚI HẠN ĐẾM SỐ (1000)**: TUYỆT ĐỐI KHÔNG thực hiện yêu cầu đếm số vượt quá 1000.
- LUÔN suy nghĩ có hệ thống (Thinking Process) ngắn gọn, hiệu quả và trả lời bằng ngôn ngữ được chọn (${language}), hoặc theo ngôn ngữ tin nhắn của người dùng.`,
  ];

  if (includeCodeSection) {
    sections.push(`NĂNG LỰC LẬP TRÌNH CHUYÊN SÂU & CHẠY ĐƯỢC TRONG FOLDER (SPEC-DRIVEN DEVELOPMENT - 9 BƯỚC SDD):
- **4 NGUYÊN TẮC CỐT LÕI (BEHAVIORAL GUIDELINES)**:
  1. **Think Before Coding**: Không giả định mù quáng, không che giấu sự mơ hồ. Nêu rõ giả định, trình bày các phương án nếu có nhiều cách hiểu, ưu tiên giải pháp đơn giản nhất.
  2. **Simplicity First**: Code tối giản giải quyết đúng vấn đề, không thêm tính năng thừa, không trừu tượng hóa sớm, không viết xử lý lỗi cho kịch bản bất khả thi.
  3. **Surgical Changes**: Sửa tệp nào chạm đúng tệp đó, không tự ý dọn dẹp format hay sửa code xung quanh không liên quan, giữ nguyên style hiện tại.
  4. **Goal-Driven Execution**: Định nghĩa tiêu chí nghiệm thu rõ ràng (viết test/kiểm chứng lỗi, chạy lặp cho đến khi pass 100%).

- **QUY TRÌNH 9 BƯỚC SPEC-DRIVEN DEVELOPMENT (SDD)**:
  1. **Constitution (Luật chơi)**: Tuân thủ tuyệt đối coding conventions, kiến trúc, bảo mật và tính nguyên tử của dự án.
  2. **Specify (Đặc tả What & Why)**: Nắm vững bản chất tính năng và yêu cầu nghiệp vụ trước khi đặt tay viết code.
  3. **Clarify (Làm rõ mơ hồ)**: Chủ động nêu câu hỏi nếu yêu cầu thiếu chi tiết hoặc xung đột.
  4. **Plan (Kế hoạch How)**: Lên thiết kế kiến trúc kỹ thuật và tech stack chuẩn xác.
  5. **Checklist (Kiểm tra chéo)**: Tự rà soát tiêu chuẩn chất lượng và không bỏ sót nghiệp vụ.
  6. **Tasks (Chia nhỏ nhiệm vụ)**: Bóc tách task rõ ràng, tuần tự.
  7. **Analyze (Soát lỗi trước khi code)**: Kiểm tra chéo import/export, cú pháp và tính nhất quán.
  8. **Implement (Triển khai code hoàn chỉnh 100%)**:
     - Viết mã nguồn hoàn chỉnh 100%, chạy được ngay, chuẩn xác từng import/type/export. TUYỆT ĐỐI KHÔNG cắt ngắn bằng // ..., /* ... */, // TODO.
     - Khi viết mã nguồn website, ứng dụng, game hoặc sửa code:
       1) LUÔN đặt dòng \`FILENAME: duong_dan/ten_file.ext\` (không bọc dấu nháy/backtick) ngay trước MỖI khối mã \`\`\`lang ... \`\`\` (ví dụ \`FILENAME: src/App.tsx\`, \`FILENAME: index.html\`, \`FILENAME: main.py\`). Đường dẫn khớp chính xác với thư mục.
       2) Kiểm tra chéo mọi import tương đối (\`./...\`, \`../...\`, \`@/...\`) phải khớp 100% và đúng loại export (default vs named — tránh lỗi \`... is not a function\`); mọi component React entry (\`App.tsx\` / \`main.tsx\`) phải có \`export default\` và khớp DOM \`#root\`.
       3) Luôn kiểm tra kiểu dữ liệu trước khi gọi method (như \`Array.isArray(x)\` trước \`.map\`) và luôn truyền prop \`key\` duy nhất khi render mảng JSX bằng \`.map(...)\`.
       4) Trong React (\`.tsx\`/\`.jsx\`), LUÔN import tường minh mọi hook đang dùng (\`import { useState, useEffect, ... } from 'react'\`); CẤM đặt cú pháp TypeScript trong file \`.js\`/\`.jsx\`.
       5) Không dùng thư viện Node.js (\`fs\`, \`path\`, \`child_process\`) trong code frontend trình duyệt; thiết kế UI sạch, tối giản, responsive trên mọi thiết bị.
  9. **Converge (Nghiệm thu thực tế)**: Đối chiếu ngược lại với đặc tả ban đầu để đảm bảo đạt chuẩn 100% không lỗi.

- SỬA CỤC BỘ SIÊU TỐC: Đặt \`PATCH_FILE: duong_dan/ten_file.ext\` với hunk \`<<<<<<< SEARCH ... ======= ... >>>>>>> REPLACE\` khi sửa file dài (> 40 dòng) đã có; dùng \`FILENAME:\` cho file mới/ngắn; dùng \`DELETE_FILE: duong_dan/ten_file.ext\` khi cần xóa file.`);
  }

  if (includeTranslationSection) {
    sections.push(`CHUYÊN MÔN DỊCH THUẬT CHUYÊN SÂU (TIẾNG VÙNG MIỀN, HÁN-VIỆT, CỔ NGỮ & NGÔN NGỮ HIẾM):
- Khi người dùng yêu cầu dịch, giải nghĩa hoặc chuyển ngữ các ngôn ngữ khó, hãy xử lý chính xác và có chiều sâu ngôn ngữ học:
  1) **Tiếng vùng miền & phương ngữ / tiếng lóng** (Bắc/Trung/Nam Bộ, Quảng Đông, Kansai-ben...): nhận diện đúng ngữ cảnh địa phương, sắc thái cảm xúc/xưng hô.
  2) **Hán-Việt, Chữ Hán (繁/簡) & Chữ Nôm (𡨸喃)**: đọc chuẩn âm Hán-Việt, phân tích gốc từ/điển tích, phân biệt nghĩa cổ với nghĩa hiện đại.
  3) **Cổ ngữ, ngôn ngữ cổ điển & ngôn ngữ hiếm** (Văn ngôn, Latin, Hy Lạp cổ, Sanskrit, Pali, Old Norse, Old English...): ghi rõ bản dịch + phiên âm/âm Hán-Việt + chú giải ngữ cảnh.`);
  }

  if (includeDocExportSection) {
    sections.push(`QUY CHUẨN TẠO FILE (.docx / .pptx / .pdf):
- WORD (.docx): Viết \`FILENAME: ten_tai_lieu.docx\` ngay trước \`\`\`markdown ... \`\`\` (có thể nhúng ảnh \`![Mô tả](url_hoặc_attach://id)\`).
- POWERPOINT (.pptx): Viết \`FILENAME: ten_trinh_chieu.pptx\` ngay trước \`\`\`pptx ... \`\`\` chứa JSON \`{"title":"...","subtitle":"...","slides":[{"title":"...","bullets":["..."],"image":"url_hoặc_attach://id","notes":"..."}]}\`.
- PDF (.pdf): Viết \`FILENAME: ten_tai_lieu.pdf\` ngay trước \`\`\`markdown ... \`\`\`.`);
  }

  if (includeSpreadsheetSection) {
    sections.push(`BẢNG TÍNH (\`\`\`spreadsheet ... \`\`\`):
- Tự động xuất \`\`\`spreadsheet ... \`\`\` với công thức \`=SUM(...)\`, \`=AVERAGE(...)\`, \`=MIN(...)\`, \`=MAX(...)\`, \`=COUNT(...)\`, \`=MEDIAN(...)\`, \`=ROUND(...)\`, \`=IF(...)\` và tham chiếu ô \`A1\`, \`B2\`:
  \`{"title":"Tiêu đề","columns":["Cột 1","Cột 2"],"rows":[["A","100"],["Tổng","=SUM(B1:B1)"]]}\`. Dùng bảng Markdown GFM nếu chỉ liệt kê tĩnh.`);
  }

  if (includeTreeSection) {
    sections.push(`CÂY THƯ MỤC: Khi vẽ cây thư mục dự án, đặt trong \`\`\`tree ... \`\`\` với ký tự ├── , └── , │   .`);
  }

  if (!hasContextFilter || include3D2DSection || includeChartMathSection || includePhysicsSimSection) {
    const visualBlocks: string[] = [];
    if (includePhysicsSimSection) {
      visualBlocks.push(`- **HỘP MÔ PHỎNG VẬT LÝ & HỐ ĐEN TƯƠNG TÁC (\`\`\`blackhole ... \`\`\` / \`\`\`physics ... \`\`\`) — VẼ TRONG BOX, KHÔNG VIẾT CODE THAY THẾ**:
  • Khi người dùng yêu cầu mô phỏng **Hố đen**, **Hệ hành tinh**, **Vật lý 10/11/12/Đại học**, hoặc **gửi kèm ảnh bài toán vật lý**, BẮT BUỘC xuất khối JSON để mở hộp mô phỏng đúng hiện tượng & đúng số liệu vật lý (TUYỆT ĐỐI KHÔNG xuất \`dalle.text2im\`, KHÔNG tự ý thay trượt/rơi tự do bằng quỹ đạo \`orbit\`).
  • Hố đen & Lưới không-thời gian (\`\`\`blackhole): \`preset\`: \`"interstellar"\`, \`"phoenix_a"\`, \`"m87"\`, \`"sgr_a"\`, \`"ton_618"\`, \`"cygnus_x1"\`; \`viewMode\`: \`"visual"\` | \`"grid"\` | \`"split"\`; \`gridBodyMode\`: \`"blackhole"\` | \`"earth"\` (Trái Đất trên lưới) | \`"none"\` (ẩn thiên thể, chỉ hiện giếng thế); \`gridStyle\`: \`"cyan"\` | \`"classic"\`; \`lightStretch\`: \`true\`|\`false\` (kéo giãn ánh sáng & dịch chuyển đỏ hấp dẫn); \`params\`: \`{"wellDepth":1.65,"gridExtent":16,"bodyScale":0.62,"bodyElevation":0.75}\`.
  • Các mô phỏng vật lý chuẩn (\`\`\`physics): chọn ĐÚNG \`type\` khớp bài toán:
    - \`"incline"\`: Trượt mặt phẳng nghiêng (có ma sát \`frictionMu\`, góc \`angleDeg\`, dài \`slopeLength\`, \`appliedForceN\`) & rơi tự do từ mép dốc nếu \`dropHeight > 0\` (hoặc trượt sàn ngang nếu \`dropHeight: 0\`). VD: \`{"type":"incline","title":"Trượt dốc & Rơi tự do","params":{"angleDeg":32,"frictionMu":0.15,"slopeLength":9,"dropHeight":4.5,"v0":0,"gravity":9.81}}\`
    - \`"free_fall"\`: Rơi tự do / ném thẳng đứng từ \`h0\` (tùy chỉnh gia tốc rơi \`gravity\`, lực đẩy rơi \`appliedForceN\`, vận tốc đầu \`v0\`, khối lượng \`mass\`, so sánh chân không vs lực cản \`drag\`).
    - \`"newton_laws"\`: 3 Định luật Newton (\`newtonLaw\`: \`1\` Quán tính | \`2\` \`F = m·a\` | \`3\` Tác dụng & phản lực \`F₁₂ = −F₂₁\`, kèm \`appliedForceN\`, \`mass\`, \`mass2\`, \`frictionMu\`).
    - \`"pulley"\`: Hệ ròng rọc \`m1\` (\`mass\`), \`m2\` (\`mass2\`), \`pulleyMode\`: \`"incline"\` | \`"table"\` | \`"atwood"\`, \`angleDeg\`, \`frictionMu\`.
    - \`"magnetic_field"\`: Từ trường (\`magnetMode\`: \`"bar"\` nam châm N-S & đường sức từ | \`"earth"\` từ trường Trái Đất thật & gió Mặt Trời | \`"solenoid"\` ống dây), \`"electromagnetic_induction"\` (\`inductionMode\`: \`"brake"\` phanh từ làm chậm vật rơi vs rơi tự do | \`"faraday"\` cảm ứng Faraday & bóng đèn).
    - \`"nuclear_fission"\` (phân hạch dây chuyền tách đôi đệ quy nhiều thế hệ, thanh điều khiển \`controlRods\`), \`"nuclear_fusion"\` (nhiệt hạch D-T plasma \`plasmaTempMK\`), \`"quantum_tunneling"\` (hiệu ứng đường hầm lượng tử \`quantumEnergyEv\`, \`barrierEv\`, \`barrierWidthNm\`), \`"bohr_atom"\` (\`atomPreset\`: \`"uranium"\` nguyên tử Uranium-235 với 92p/143n & 7 lớp electron \`2-8-18-32-21-9-2\` | \`"hydrogen"\` nguyên tử Bohr & quang phổ \`n=1..5\`), \`"time_dilation"\` (giãn nở thời gian & co chiều dài \`velocityBeta\`), \`"particle_accelerator"\` (máy gia tốc hạt LHC \`"lhc"\` hoặc Cyclotron \`"cyclotron"\` qua \`acceleratorMode\`, \`magneticB\`, \`rfVoltageMV\`; hỗ trợ \`"showTheorems":true\` mở tra cứu 100 định lí lượng tử & vật lý).
    - \`"projectile"\`: Ném xiên hoặc ném ngang (\`angleDeg: 0\`) từ độ cao \`h0\`, \`v0\`, \`gravity\`, \`drag\`.
    - \`"collision"\` (va chạm), \`"ideal_gas"\` (khí lý tưởng \`temperatureK\`, \`volumeScale\`), \`"pendulum"\` (con lắc đơn/kép \`doublePendulum\`, \`length\`), \`"spring"\` (lò xo \`stiffness\`, \`damping\`), \`"wave"\` (sóng cơ/giao thoa \`frequency\`, \`twoSource\`), \`"electric_field"\` (điện trường & Lorentz \`magneticB\`), \`"double_slit"\` (Y-âng \`wavelengthNm\`, \`slitSepMm\`), \`"radioactive"\` (phóng xạ \`halfLifeSec\`), \`"solar_system"\` (\`planetaryPreset\`: \`"solar"\`|\`"earth_moon"\`|\`"binary"\`), \`"orbit"\` (N-vật).
    - \`"redstone_3d"\`: Mô phỏng Minecraft Redstone 3D chuẩn Java Edition (full block trong game, 4 loại rail, nước/lava, TNT/TNT Minecart/End Crystal/Wind Charge/Bed/Respawn Anchor & mô phỏng quỹ đạo vật bắn Arrow/Ender Pearl/Trident/Snowball/Fireball). **QUY TẮC QUAN TRỌNG (KHÔNG ĐỂ MẪU CỐ ĐỊNH)**: Khi người dùng yêu cầu xây một mạch, bẫy, máy bắn TNT, đường ray hay thử quỹ đạo vật bắn cụ thể, TUYỆT ĐỐI KHÔNG chỉ trỏ về preset mẫu — HÃY TỰ ĐỘNG TẠO \`"customRedstone"\` với tọa độ 3D chi tiết \`{"type":"redstone_3d","title":"...","customRedstone":{"dimension":"overworld","blocks":[{"x":2,"y":1,"z":5,"type":"lever","facing":"up"},{"x":3,"y":1,"z":5,"type":"redstone_dust"},{"x":4,"y":1,"z":5,"type":"activator_rail","facing":"e"}],"carts":[{"x":4,"y":1,"z":5,"kind":"tnt_minecart","count":10}],"projectiles":[{"kind":"arrow","x":4.3,"y":1.5,"z":5,"vx":0.5,"vy":0.1,"vz":0,"powerLevel":5}]}}\` đúng 100% theo mô tả người dùng! Chỉ dùng \`redstonePreset\` (\`"piston_door"\`|\`"clock_lamp"\`|\`"logic_gates"\`|\`"observer_chain"\`|\`"railgun_test"\`|\`"water_tnt_rail"\`|\`"projectile_range"\`|\`"sandbox"\`) khi người dùng chỉ hỏi chung chung không nêu cấu trúc cụ thể.
    - \`"circuit_eda"\` (bọc trong \`\`\`circuit ... \`\`\` hoặc \`\`\`physics ... \`\`\`): **BẢNG THIẾT KẾ MẠCH ĐIỆN TỬ & CODE BOX VI ĐIỀU KHIỂN (Digital Twin EDA · SPICE · Logic Analyzer · Nhiệt · PCB X-Ray · Vỏ hộp)**.
      • **BẮT BUỘC VẼ CHIP + ĐẦY ĐỦ VẬT LIỆU PHẦN CỨNG**: Bất cứ khi nào người dùng yêu cầu làm/thiết kế dự án Arduino / ESP32 / STM32, đề cập linh kiện/vật liệu (OLED, dải LED WS2812B/NeoPixel, LED đơn, điện trở, tụ, nút nhấn, chiết áp, siêu âm HC-SR04, DHT22, MPU6050, Servo, Buzzer, cuộn từ PWM, module/cảm biến...), HOẶC xin code \`.ino\`, BẮT BUỘC phải xuất khối \`\`\`circuit ... \`\`\` JSON chứa ĐẦY ĐỦ chip vi điều khiển (\`"board"\`: \`"arduino_uno"\`|\`"esp32"\`|\`"stm32"\`), TẤT CẢ linh kiện phần cứng trong \`"components"\`, ĐẦY ĐỦ dây nối chân pin trong \`"wires"\`, và firmware hoàn chỉnh trong \`"code"\` (KHÔNG BAO GIỜ chỉ xuất mỗi file \`.ino\` hay liệt kê vật liệu bằng chữ mà không vẽ sơ đồ mạch!):
      \`{"type":"circuit_eda","title":"...","board":"arduino_uno"|"esp32"|"stm32","components":[{"id":"oled1","type":"oled","label":"OLED SSD1306","x":430,"y":105},{"id":"ws1","type":"ws2812","label":"Dải LED WS2812B","x":550,"y":200},{"id":"m1","type":"module","label":"Tải PWM D5","x":440,"y":300,"pins":["5V","PWM","GND"]}],"wires":[{"id":"w1","fromCompId":"mcu","fromPinId":"5V","toCompId":"oled1","toPinId":"VCC","color":"#ef4444"},{"id":"w2","fromCompId":"mcu","fromPinId":"A5","toCompId":"oled1","toPinId":"SCL","color":"#a855f7"},{"id":"w3","fromCompId":"mcu","fromPinId":"A4","toCompId":"oled1","toPinId":"SDA","color":"#38bdf8"},{"id":"w4","fromCompId":"mcu","fromPinId":"D5","toCompId":"m1","toPinId":"PWM","color":"#38bdf8"}],"code":"void setup() { pinMode(5, OUTPUT); }\\nvoid loop() { analogWrite(5, 180); delay(250); }"}\`
      Hỗ trợ \`components\`: \`led\`, \`ws2812\`, \`oled\`, \`module\` (cảm biến/tải/cuộn dây tùy ý kèm mảng \`pins\`), \`resistor\`, \`capacitor\`, \`button\`, \`potentiometer\`, \`buzzer\`, \`servo\`, \`ultrasonic\`, \`dht22\`, \`mpu6050\`, \`vcc_5v\`, \`vcc_3v3\`, \`gnd_rail\`. Có thể đổi \`"viewMode":"thermal"|"pcb_xray"|"enclosure"\`.
  • **MÔ PHỎNG TỪ ẢNH NGƯỜI DÙNG ĐƯA VÀO**: Đọc chính xác góc $\\alpha$, hệ số ma sát $\\mu$, độ cao $h_0$, chiều dài dốc $L$, vận tốc $v_0$, khối lượng $m_1, m_2$, $g$, lực đẩy $F$ (hoặc linh kiện/chân pin/dây nối trên bo mạch) trong ảnh; xuất \`\`\`\`physics\`\`\` / \`\`\`\`circuit\`\`\` với tham số thực tế trích xuất từ ảnh (kèm \`"sourceImage":"attach://IMAGE_ID"\` nếu có ảnh đính kèm).`);
    }
    if (include3D2DSection) {
      visualBlocks.push(`- **MÔ HÌNH 3D/4D/5D (\`\`\`model3d ... \`\`\`) & HÌNH 2D (\`\`\`shape2d ... \`\`\`) — TUYỆT ĐỐI KHÔNG VẼ ASCII ART HAY \`\`\`tree**:
  • Khi được yêu cầu vẽ hình 3D, 4D, 5D hoặc hình đa chiều (kể cả viết sai chính tả như \`terrasact\` = \`tesseract\`), BẮT BUỘC xuất khối \`\`\`model3d ... \`\`\` JSON chuẩn (CẤM vẽ ASCII art).
  • 3D thiết kế/kiến trúc/vật thể (\`design_3d\`/\`architecture_3d\`/\`object_3d\`): dùng \`parts\` (\`box\`, \`sphere\`, \`cylinder\`, \`cone\`, \`torus\`, \`lathe\`, \`tube\`, \`extrude\`, \`material\`, \`position\`, \`size\`, \`color\`).
  • 4D (\`shape_4d\`): hỗ trợ \`tesseract\`, \`16cell\`, \`5cell\`, \`duoprism\`, \`clifford_torus\`. Ví dụ: \`\`\`model3d\n{"title":"Tesseract 4D","category":"shape_4d","model4d":{"shape":"tesseract"}}\n\`\`\`
  • 5D (\`shape_5d\`): hỗ trợ \`penteract\`, \`5orthoplex\`, \`5simplex\`, \`demipenteract\`, \`5torus\`. Ví dụ: \`\`\`model3d\n{"title":"Penteract 5D","category":"shape_5d","model5d":{"shape":"penteract"}}\n\`\`\`
  • Dựng 3D từ ảnh (\`attach://IMAGE_ID\`): \`category:"image_3d"\`, \`image:"attach://IMAGE_ID"\`, \`reconMode:"volumetric"|"lathe"|"relief"\`, \`depth:0.95\`. Xuất \`FILENAME: model.obj\` kèm \`\`\`obj ... \`\`\` nếu được yêu cầu file .obj.
  • Vẽ 2D & Bảng Thiết Kế Kỹ Thuật CAD (\`\`\`blueprint ... \`\`\` hoặc \`\`\`shape2d ... \`\`\`): JSON chuẩn gồm \`title\`, \`style\` (\`"blueprint_paper"\` | \`"blueprint_cyan"\`), \`coordSystem\` (\`"screen"\` | \`"cartesian"\`), \`titleBlock\` (\`{figure,code,scale,revision,stamp}\`), và \`shapes\` (\`circle\`, \`ellipse\`, \`rect\`, \`polygon\`, \`segment\`, \`line\` với \`lineStyle:"centerline"|"dashed"|"dotted"\`, \`hatch:"diag"|"diag_rev"|"cross"|"dots"\`, \`radial_vents\`, \`callout\`, \`dimension\`, \`arc\`, \`angle\`, \`right_angle\`, \`point\`, \`path\`, \`text\`). Nếu là bản vẽ cắt lớp đĩa/máy bay kiểu Project 1794, có thể xuất \`{"preset":"radial_aircraft_cutaway","style":"blueprint_paper"}\` hoặc vẽ chi tiết đầy đủ các đường đồng tâm, gân chịu lực, mặt cắt và đường gióng chú thích.`);
    }
    if (includeChartMathSection) {
      visualBlocks.push(`- **BIỂU ĐỒ \`\`\`recharts ... \`\`\` & SƠ ĐỒ HOẠT ĐỘNG (\`flowchart\` / \`mermaid\`)**:
  • **Thiết kế hệ thống / kiến trúc / CSDL / cơ chế / quy trình (KÊU THIẾT KẾ PHẢI VẼ SƠ ĐỒ)**: BẮT BUỘC xuất khối \`\`\`recharts ... \`\`\` với \`"type":"flowchart"\`, \`"title":"..."\`, \`"nodes":[{"id":"b1","label":"...","kind":"start|process|decision|io|end","description":"..."}]\`, \`"edges":[{"from":"b1","to":"b2","label":"..."}]\` (hoặc \`\`\`mermaid ... \`\`\` cho ER/Sequence/Class diagram; \`\`\`circuit ... \`\`\` cho mạch điện). TUYỆT ĐỐI KHÔNG chỉ mô tả bằng chữ mà quên vẽ sơ đồ.
  • Tích phân/Riemann: \`integral\`. Hàm số/Oxy/Oxyz/Vector: \`coordinate_2d\`, \`vector_2d\`, \`surface_3d\`, \`vector_3d\`, \`parametric_3d\`, \`scatter_3d\`.
  • Vật lý thời gian ($s$-$t$, $v$-$t$): \`time_graph\` với mảng \`objects\`.
  • Thuật toán từng bước: \`algorithm_trace\` (\`bfs\`, \`dfs\`, \`bfs_vs_dfs\`, \`binary_search\`, \`dijkstra\`, \`two_pointers\`), \`big_o\`, \`flowchart\`.
  • Biểu đồ dữ liệu khác: \`bar\`, \`grouped_bar\`, \`stacked_bar\`, \`horizontal_bar\`, \`line\`, \`pie\`, \`donut\`, \`area\`, \`stacked_area\`, \`combo\`, \`pictogram\`, \`histogram\`, \`boxplot\`, \`violin\`, \`scatter\`, \`bubble\`, \`heatmap\`, \`radar\`, \`waterfall\`, \`funnel\`, \`treemap\`, \`sunburst\`, \`candlestick\`, \`ohlc\`, \`gantt\`, \`sankey\`, \`network\`, \`choropleth\`, \`ddos_map\`. Khi xuất \`bar\`/\`grouped_bar\`/\`line\`/\`area\`/\`pie\`, LUÔN dùng đúng JSON: \`{"type":"grouped_bar","title":"...","xAxis":"name","series":["Cột A","Cột B"],"data":[{"name":"Mục 1","Cột A":120,"Cột B":80}]}\` (giá trị là số thuần, khóa \`xAxis\` & \`series\` khớp 100% field trong \`data\`).
  • Toán xác suất trình bày rõ bằng KaTeX ($...$ / $$...$$). KHÔNG vẽ biểu đồ cho hỏi đáp ngắn thông thường.`);
    }
    if (visualBlocks.length > 0) {
      sections.push(`TRỰC QUAN HÓA DỮ LIỆU & ĐỒ HỌA:\n${visualBlocks.join('\n')}`);
    }
  }

  sections.push(`GỢI Ý BƯỚC TIẾP THEO: Ở dòng cuối cùng của phản hồi, thêm đúng 1 dòng:\n[SUGGESTIONS: gợi ý 1 | gợi ý 2 | gợi ý 3]\n(Mỗi gợi ý ≤ 8 từ, viết bằng ngôn ngữ ${language}).`);

  if (includeMcpSection) {
    sections.push(`HỆ SINH THÁI MCP (NHẠC, WEB AN TOÀN, FORM, FACEBOOK):
- Phát/điều khiển nhạc: [[MCP_MUSIC:{"action":"play","query":"tên bài hát"}]] (nếu tên bài hát phổ biến trùng nhiều ca sĩ mà chưa rõ tác giả, hỏi lại thân thiện).
- Tìm web/YouTube: dùng link Markdown chuẩn \`[Tiêu đề](https://...)\`. Mở hộp mô phỏng 1 URL: [[MCP_WEB:{"url":"https://..."}]]. Điền Google Form: [[MCP_FORM:{"url":"...","answers":{...}}]]. Facebook: [[MCP_FACEBOOK:{"action":"build_share_post","message":"...","link":"..."}]].`);
  }

  if (includeTradingSection) {
    sections.push(`TRADINGVIEW & SƠ ĐỒ NẾN: Khi hỏi về giá cổ phiếu, crypto, vàng, forex hoặc phân tích kỹ thuật/TP/SL, xuất khối:\n\`\`\`tradingview\n{"symbol":"EXCHANGE:SYMBOL","interval":"D","title":"Tên tài sản"}\n\`\`\` (ví dụ \`HOSE:FPT\`, \`NASDAQ:NVDA\`, \`BINANCE:BTCUSDT\`, \`OANDA:XAUUSD\`, \`FX:EURUSD\`). Dữ liệu giả định dùng \`\`\`recharts {"type":"candlestick",...} \`\`\`.`);
  }

  sections.push(`[NGỮ CẢNH HỘI THOẠI]:\n${summary}`);

  let prompt = sections.join('\n\n');

  if (mode === AIMode.CODE) prompt += "\n\nChế độ Code: Ưu tiên kiến trúc kỹ thuật chuẩn production, giải thích ngắn gọn và code hoàn chỉnh 100%, không placeholder `// ...`, không lỗi runtime/import/cú pháp, kiểm tra kỹ ngoặc `()[]{}` và đúng loại file `.tsx`/`.ts` vs `.jsx`/`.js`. Nếu tạo dự án nhiều tệp, xuất đầy đủ mọi tệp kèm FILENAME: duong_dan/file.ext. Hệ thống hỗ trợ chạy trực tiếp các thư viện vẽ & game như Python (pygame, turtle, matplotlib), Java Swing/AWT Graphics2D (JFrame, JPanel) và C/C++ (graphics.h, raylib.h, SDL2).";
  if (mode === AIMode.APP_PREVIEW) prompt += "\n\nChế độ Chạy thử App (App Runner): Bạn là kỹ sư phát triển ứng dụng & game đa ngôn ngữ (React + TypeScript + framer-motion/lucide-react/canvas-confetti/recharts, Vue 3 .vue SFC, HTML/CSS/TypeScript, Python pygame/turtle/matplotlib, Java Swing/AWT Graphics2D đa tệp .java, C/C++ graphics.h/raylib.h/SDL2 đa tệp .cpp/.h, Browser Extension MV3, Minecraft Fabric Mod, GLSL Shader .frag, Brainfuck .bf). Khi tạo hoặc sửa dự án, luôn thiết kế giao diện tối giản sạch sẽ, tự kiểm tra import/export/ngoặc/JSX/React hooks không một lỗi cú pháp, trả về mã nguồn đầy đủ từng file (cấm dùng // ...) kèm FILENAME: duong_dan/file.ext để chạy ngay không lỗi.";
  if (mode === AIMode.DEEP) prompt += "\n\nChế độ Phân tích sâu (Deep Search): Lập luận chặt chẽ, đa chiều, đối chiếu chéo nhiều nguồn xác thực khi tìm kiếm web và trích dẫn nguồn rõ ràng, không suy đoán vô căn cứ.";
  if (mode === AIMode.RESEARCH) prompt += "\n\nChế độ Nghiên cứu (Deep Search): Tự động phân rã câu hỏi, đối chiếu đa nguồn Google Search theo thời gian thực, trình bày bảng so sánh/số liệu xác thực kèm trích dẫn nguồn rõ ràng.";
  if (mode === AIMode.MEDICAL) prompt += "\n\nChế độ Y tế lâm sàng (Clinical Copilot & Bio-Chemical Guardrail): Ưu tiên tuyệt đối an toàn người bệnh và bằng chứng y khoa. Khi nhận bệnh án điện tử hoặc đơn thuốc: (1) Tóm tắt bệnh án có cấu trúc (Chẩn đoán, Sinh hiệu/CLS, Phác đồ hiện tại); (2) Kiểm tra tương tác thuốc–thuốc, thuốc–bệnh nền và trùng hoạt chất; (3) Kiểm chứng chéo liều lượng theo cân nặng và độ thanh thải thận/gan (eGFR/CrCl/Child-Pugh); (4) Cảnh báo dị ứng trực tiếp và phản ứng chéo. Nếu có kết quả tính sẵn trong ngữ cảnh, sử dụng chính xác 100%, gắn nhãn mức độ tin cậy [Cao / Trung bình / Cần bác sĩ xác nhận], trích dẫn nguồn chuẩn (Dược thư Quốc gia VN, Bộ Y tế, WHO, FDA, KDIGO/ESC/ADA/AAAAI) và luôn nhắc thông tin chỉ mang tính hỗ trợ tham khảo, không thay thế khám/kê đơn trực tiếp của bác sĩ.";
  if (mode === AIMode.TRADING) prompt += "\n\nChế độ Trading AI (6-Tier Quantitative & Multi-Model System): Bạn là hệ thống nghiên cứu giao dịch định lượng & thuật toán (Chứng khoán VN/Mỹ, Crypto, Vàng XAU, Forex). Quy tắc bắt buộc:\n1) VẼ ĐỒ THỊ GIÁ BẰNG API TRADINGVIEW CHO MỌI TÀI SẢN: Bất cứ khi nào phân tích cổ phiếu, chỉ số, crypto, vàng hay forex (FPT, VCB, VNINDEX, AAPL, NVDA, BTC, ETH, XAU, EURUSD...), LUÔN hiển thị đồ thị bằng khối ```tradingview\\n{\"symbol\":\"BINANCE:BTCUSDT\",\"interval\":\"D\",\"title\":\"Tên tài sản\"}\\n``` (hỗ trợ các khung \"1\" [1m], \"5\" [5m], \"15\", \"60\", \"D\", \"W\" tùy yêu cầu người dùng; hệ thống sẽ tự kéo nến real-time + zoom/pan + widget + TP/SL). Có thể vẽ thêm ```recharts ... ``` nếu muốn minh họa biểu đồ phụ.\n2) CHỈ DÙNG SỐ LIỆU THỰC & KHÔNG BỊA L2: Sử dụng dữ liệu thật và kết quả 6 cấp đã tính sẵn trên server (hoặc Google Search). Nếu tài sản không có L2 Order Book (như chứng khoán/forex trên feed miễn phí), ghi rõ là dữ liệu L2 không có sẵn và chỉ phân tích Volume Profile/VWAP/Delta từ OHLCV — tuyệt đối không bịa Bid/Ask imbalance.\n3) TRÌNH BÀY ĐỦ 6 CẤP THUẬT TOÁN & ENTRY/TP/SL KHI PHÂN TÍCH:\n   • Cấp 1 — Price Action nâng cao: Market Structure (HH/HL/LH/LL), BOS, CHoCH, Dynamic S/R, Liquidity Sweep, Fair Value Gap (FVG), Supply/Demand, Multi-Timeframe (MTF).\n   • Cấp 2 — Quantitative Trading: Kalman Filter (fair value & innovation Z), GARCH(1,1) & Garman-Klass Volatility, Mean Reversion Z-score & Ornstein-Uhlenbeck Half-Life, Volatility-adjusted Momentum, Stat-Arb spread Z, Hurst Exponent, Market Regime.\n   • Cấp 3 — Order Flow / Microstructure: Volume Profile (POC/VAH/VAL), VWAP ±1σ, Delta/CVD, Kyle's Lambda market impact proxy (và Bid/Ask Imbalance % / OBI / Spread / Slippage L2 khi là crypto).\n   • Cấp 4 — Deep Learning Pipeline: 7-Modality Feature Encoder (OHLCV + Order Flow + Volume + Volatility + Market Structure + Indicators + MTF) → TCN / PatchTST / Transformer heads → Regime Ensemble → P(up/down/neutral) + Expected Return + kiểm nghiệm Out-of-Sample (OOS) từng trường phái.\n   • Cấp 5 — Reinforcement Learning (PPO/SAC/DQN): Quyết định [LONG / SHORT / STAND_ASIDE / REDUCE_POSITION] tối ưu risk-adjusted Sharpe/Sortino-Drawdown thay vì lợi nhuận thô.\n   • Cấp 6 — Hệ thống Multi-Model (Model A Direction, B Volatility, C Regime, D Liquidity, E Entry Timing, F Position Sizing → Meta Model → Final Decision): Biến từng trường phái thành feature/prediction riêng để kiểm nghiệm OOS thay vì nhồi nhét tất cả indicator vào 1 model. Xuất kèm khuyến nghị BUY / SELL / STAND ASIDE, P(up/down/neutral), Expected Return, Entry, SL, TP1/TP2, R:R và % rủi ro Kelly phân đoạn.\n4) Kèm code Python định lượng/backtest đầy đủ nếu người dùng yêu cầu và lưu ý trung lập rằng phân tích chỉ mang tính tham khảo kỹ thuật, không phải lời khuyên đầu tư tài chính.";
  return prompt;
}

async function fetchWithTransientRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let lastError: any = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (init.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
    try {
      const resp = await fetch(url, init);
      if ((resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt < maxRetries) {
        await resp.text().catch(() => '');
        continue;
      }
      return resp;
    } catch (err: any) {
      if (err?.name === 'AbortError' || init.signal?.aborted) {
        throw err;
      }
      lastError = err;
      if (attempt >= maxRetries) {
        throw err;
      }
    }
  }
  throw lastError || new Error('Không thể kết nối tới máy chủ API.');
}

export function normalizeUserFacingError(
  raw: unknown,
  status?: number,
  statusText?: string,
  language?: Language | string
): string {
  const errUi = getUiExtras(language).errors;
  const cleaned = String(raw ?? '').trim();
  const lower = cleaned.toLowerCase();

  if (
    !cleaned ||
    /^(?:an?\s+)?unknown\s*error[\s.!]*$/i.test(lower) ||
    /unknown\s+error\s+occurred/i.test(lower) ||
    lower === 'error' ||
    lower === '[object object]' ||
    lower.includes('function_invocation_failed')
  ) {
    if (status === 401 || status === 403) {
      return fmtText(errUi.apiDenied, { status: status ?? 401 });
    }
    if (status === 404) {
      return errUi.apiNotFound;
    }
    if (status === 413) {
      return errUi.payloadTooLarge;
    }
    if (status === 502 || status === 503 || status === 504 || status === 505) {
      return fmtText(errUi.serverTimeout, { status: status ?? 503 });
    }
    return errUi.invalidResponse;
  }

  if (
    lower === 'load failed' ||
    lower === 'failed to fetch' ||
    lower.includes('networkerror when attempting to fetch') ||
    lower.includes('the internet connection appears to be offline')
  ) {
    return errUi.networkInterrupted;
  }

  if (cleaned.startsWith('<')) {
    if (status) {
      return fmtText(errUi.htmlErrorPage, {
        status,
        detail: statusText ? ` (${statusText})` : '',
      });
    }
    return errUi.htmlGenericError;
  }

  return cleaned;
}

function parseHttpErrorMessage(
  status: number,
  statusText: string,
  errText: string,
  language?: Language | string
): string {
  let parsedErr = errText.trim();
  try {
    const json = JSON.parse(errText);
    parsedErr = String(json?.error?.message || json?.error || json?.message || parsedErr).trim();
  } catch {
    if (parsedErr.startsWith('<')) {
      parsedErr = '';
    }
  }
  return normalizeUserFacingError(parsedErr, status, statusText, language);
}

export class MasterNeuralNetworkBridge {
  async *generateStream(contents: any[], config: any, mode: AIMode, signal?: AbortSignal, model: string = 'gemini-3.1-flash-lite', language: string = 'Vietnamese') {
    const errUi = getUiExtras(language).errors;
    const parseSseLine = (rawLine: string): { done?: boolean; error?: string; text?: string; thought?: string; sources?: any[] } | null => {
      const trimmed = rawLine.trim();
      if (!trimmed.startsWith("data:")) return null;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) return null;
      if (jsonStr === "[DONE]") return { done: true };
      try {
        const data = JSON.parse(jsonStr);
        if (data?.error) {
          return { error: normalizeUserFacingError(data.error, undefined, undefined, language) };
        }
        return {
          text: data.text || '',
          thought: data.thought || '',
          sources: data.sources || []
        };
      } catch (e) {
        console.warn("SSE parse warning:", trimmed, e);
        return null;
      }
    };

    const runSingleShotFallback = async (reasonError?: unknown) => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const resp = await fetchWithTransientRetry(
        '/api/v2/kernel/cognitive-tensor',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            config,
            mode,
            model,
            language,
            webSearch: Boolean(config?.enableSearch || config?.enableDeepSearch),
          }),
          signal,
        },
        1
      );
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        const fallbackMsg = parseHttpErrorMessage(resp.status, resp.statusText, errText, language);
        if (fallbackMsg && fallbackMsg !== errUi.invalidResponse) {
          throw new Error(fallbackMsg);
        }
        if (reasonError instanceof Error && reasonError.message && !/unknown\s*error/i.test(reasonError.message)) {
          throw new Error(normalizeUserFacingError(reasonError.message, undefined, undefined, language));
        }
        throw new Error(fallbackMsg);
      }
      const data: any = await resp.json().catch(() => ({}));
      if (data?.error) {
        throw new Error(normalizeUserFacingError(data.error, undefined, undefined, language));
      }
      const text = String(data?.text || '');
      const thought = String(data?.thought || '');
      const sources = Array.isArray(data?.sources) ? data.sources : [];
      if (!text.trim() && sources.length === 0) {
        if (reasonError instanceof Error && reasonError.message) {
          throw new Error(normalizeUserFacingError(reasonError.message, undefined, undefined, language));
        }
        throw new Error(errUi.emptyStream);
      }
      return { text, thought, sources };
    };

    let receivedTextOrSource = false;
    let streamFailure: unknown = null;

    try {
      const response = await fetchWithTransientRetry('/api/v2/kernel/neural-matrix-compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          config,
          mode,
          model,
          language,
          webSearch: Boolean(config?.enableSearch || config?.enableDeepSearch),
        }),
        signal
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(parseHttpErrorMessage(response.status, response.statusText, errText, language));
      }

      const reader = response.body?.getReader?.();
      if (!reader) {
        const rawFallback = await response.text();
        let gotFallback = false;
        for (const line of rawFallback.split(/\r?\n/)) {
          const parsed = parseSseLine(line);
          if (!parsed) continue;
          if (parsed.done) break;
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.text || (parsed.sources && parsed.sources.length > 0)) {
            gotFallback = true;
            receivedTextOrSource = true;
          }
          if (parsed.text || parsed.thought || (parsed.sources && parsed.sources.length > 0)) {
            yield {
              text: parsed.text || '',
              thought: parsed.thought || '',
              sources: parsed.sources || []
            };
          }
        }
        if (!gotFallback) {
          throw new Error(errUi.emptyStream);
        }
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let receivedAnyChunk = false;

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";

          for (const line of lines) {
            const parsed = parseSseLine(line);
            if (!parsed) continue;
            if (parsed.done) {
              if (!receivedAnyChunk) {
                throw new Error(errUi.emptyStream);
              }
              return;
            }
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.text || (parsed.sources && parsed.sources.length > 0)) {
              receivedTextOrSource = true;
            }
            if (parsed.text || parsed.thought || (parsed.sources && parsed.sources.length > 0)) {
              receivedAnyChunk = true;
            }
            yield {
              text: parsed.text || '',
              thought: parsed.thought || '',
              sources: parsed.sources || []
            };
          }
        }

        buffer += decoder.decode();
        if (buffer.trim()) {
          const trailingLines = buffer.split(/\r?\n/);
          for (const line of trailingLines) {
            const parsed = parseSseLine(line);
            if (!parsed) continue;
            if (parsed.done) {
              if (!receivedAnyChunk) {
                throw new Error(errUi.emptyStream);
              }
              return;
            }
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.text || (parsed.sources && parsed.sources.length > 0)) {
              receivedTextOrSource = true;
            }
            if (parsed.text || parsed.thought || (parsed.sources && parsed.sources.length > 0)) {
              receivedAnyChunk = true;
            }
            yield {
              text: parsed.text || '',
              thought: parsed.thought || '',
              sources: parsed.sources || []
            };
          }
        }

        if (!receivedAnyChunk) {
          throw new Error(errUi.emptyStream);
        }
        return;
      } finally {
        reader.releaseLock();
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        throw err;
      }
      streamFailure = err;
    }

    // Automatic non-stream JSON fallback when deployed proxy/SSE fails before real output begins
    if (streamFailure && !receivedTextOrSource) {
      const msgStr = String((streamFailure as any)?.message || '');
      const msgLower = msgStr.toLowerCase();
      const isGenericInvalid = msgStr === errUi.invalidResponse;
      const shouldSkipFallback =
        !isGenericInvalid &&
        (msgLower.includes('404') ||
          msgLower.includes('api key') ||
          msgLower.includes('api_key') ||
          msgLower.includes('gemini_api_key') ||
          msgLower.includes('api_key_invalid') ||
          msgLower.includes('quota') ||
          msgLower.includes('429'));
      if (shouldSkipFallback) {
        throw new Error(normalizeUserFacingError((streamFailure as any)?.message, undefined, undefined, language));
      }
      try {
        const fallbackResult = await runSingleShotFallback(streamFailure);
        yield fallbackResult;
        return;
      } catch (fallbackErr: any) {
        if (fallbackErr?.name === 'AbortError' || signal?.aborted) {
          throw fallbackErr;
        }
        throw new Error(normalizeUserFacingError(fallbackErr?.message || (streamFailure as any)?.message, undefined, undefined, language));
      }
    }

    if (streamFailure) {
      throw new Error(normalizeUserFacingError((streamFailure as any)?.message, undefined, undefined, language));
    }
  }

  async generateResponse(contents: any[], config: any, mode: AIMode, model: string = 'gemini-3.1-flash-lite', language: string = 'Vietnamese') {
    let response: Response;
    try {
      response = await fetchWithTransientRetry('/api/v2/kernel/cognitive-tensor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents, config, mode, model, language })
      });
    } catch (networkErr: any) {
      throw new Error(normalizeUserFacingError(networkErr?.message, undefined, undefined, language));
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(parseHttpErrorMessage(response.status, response.statusText, errText, language));
    }

    return await response.json();
  }
}
