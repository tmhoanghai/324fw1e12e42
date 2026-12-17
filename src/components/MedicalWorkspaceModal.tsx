import React, { useMemo, useState } from 'react';
import {
  X,
  ShieldCheck,
  Activity,
  Pill,
  Calculator,
  Send,
  FileDown,
  AlertTriangle,
  ClipboardList,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  analyzeClinicalText,
  buildClinicalHandoverDocument,
  ClinicalPersonaMode,
  computeClearanceDosageComparison,
  computeClinicalMetrics,
  crossCheckDosagesAndAllergies,
  HepaticImpairmentStage,
  maskMedicalPii,
  simulateHealthWhatIf,
  summarizeElectronicMedicalRecord,
} from '../lib/medicalEngine';
import { downloadDocx, downloadPdf } from '../lib/fileGenerator';

export interface MedicalWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  persona: ClinicalPersonaMode;
  onChangePersona: (next: ClinicalPersonaMode) => void;
  onSendClinicalPrompt: (promptText: string) => void;
}

type MedicalTab = 'rx_graph' | 'calculators' | 'what_if';
type ChartScaleMode = 'mg' | 'pct';

const SAMPLE_CASES: Array<{ label: string; allergy: string; text: string }> = [
  {
    label: 'EMR Tim mạch & Dạ dày',
    allergy: 'Penicillin',
    text: 'Bệnh nhân: Nguyễn Văn Minh | 62 tuổi | Nam | CCCD: 079203019283 | SĐT: 0912345678 | BHYT: GD4791234567890\nChẩn đoán: Tăng huyết áp, bệnh mạch vành sau đặt stent, viêm loét dạ dày.\nChỉ số: Huyết áp 148/92 mmHg | eGFR: 54 mL/phút.\nThuốc đang dùng: Clopidogrel 75mg, Omeprazole 20mg, Warfarin 2mg, Ibuprofen 400mg x 3 lần/ngày, Cefuroxime 500mg x 2.',
  },
  {
    label: 'EMR Sốt xuất huyết',
    allergy: 'Aspirin',
    text: 'Bệnh nhân: Trần Thị Lan | 29 tuổi | Nữ | Sốt cao ngày thứ 3 nghi sốt xuất huyết, tiểu cầu: 78 G/L.\nĐơn dự kiến: Aspirin 81mg, Efferalgan 500mg x 4 + Panadol 500mg x 4.',
  },
  {
    label: 'EMR Thận – Gan – ĐTĐ',
    allergy: '',
    text: 'Bệnh nhân nam 68 tuổi, đái tháo đường type 2 (HbA1c: 8.6%), suy thận mạn (eGFR: 26) kèm xơ gan Child-Pugh B.\nThuốc hiện có: Metformin 850mg x 2, Paracetamol 1000mg x 3, Diclofenac 50mg x 2.',
  },
];

export const MedicalWorkspaceModal: React.FC<MedicalWorkspaceModalProps> = ({
  isOpen,
  onClose,
  isLight,
  persona,
  onChangePersona,
  onSendClinicalPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<MedicalTab>('rx_graph');
  const [rxText, setRxText] = useState<string>(SAMPLE_CASES[0].text);
  const [allergyInput, setAllergyInput] = useState<string>(SAMPLE_CASES[0].allergy);
  const [maskPiiEnabled, setMaskPiiEnabled] = useState<boolean>(true);
  const [chartScale, setChartScale] = useState<ChartScaleMode>('mg');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Patient clearance & calculator state
  const [ageYears, setAgeYears] = useState<number>(62);
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [weightKg, setWeightKg] = useState<number>(64);
  const [heightCm, setHeightCm] = useState<number>(168);
  const [creatinineMgDl, setCreatinineMgDl] = useState<number>(1.3);
  const [hepaticStatus, setHepaticStatus] = useState<HepaticImpairmentStage>('normal');
  const [sbpMmHg, setSbpMmHg] = useState<number>(142);
  const [dbpMmHg, setDbpMmHg] = useState<number>(88);

  // 14-day What-If state
  const [baselineGlucose, setBaselineGlucose] = useState<number>(6.8);
  const [missedDoseDays, setMissedDoseDays] = useState<number>(2);
  const [ambientTempDeltaC, setAmbientTempDeltaC] = useState<number>(-4);
  const [sodiumLevel, setSodiumLevel] = useState<'low' | 'normal' | 'high'>('normal');
  const [hydrationLevel, setHydrationLevel] = useState<'adequate' | 'low'>('adequate');

  const maskedPreview = useMemo(() => maskMedicalPii(rxText), [rxText]);

  const metrics = useMemo(
    () =>
      computeClinicalMetrics({
        ageYears,
        sex,
        weightKg,
        heightCm,
        creatinineMgDl,
        sbpMmHg,
        dbpMmHg,
      }),
    [ageYears, sex, weightKg, heightCm, creatinineMgDl, sbpMmHg, dbpMmHg]
  );

  const rxAnalysis = useMemo(
    () => analyzeClinicalText(rxText, metrics.egfrCkdEpi2021),
    [rxText, metrics.egfrCkdEpi2021]
  );

  const allergyList = useMemo(
    () =>
      allergyInput
        .split(/[,;|]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [allergyInput]
  );

  const crossCheck = useMemo(
    () =>
      crossCheckDosagesAndAllergies(rxText, {
        allergies: allergyList,
        egfr: metrics.egfrCkdEpi2021,
        hepaticStatus,
        weightKg,
      }),
    [rxText, allergyList, metrics.egfrCkdEpi2021, hepaticStatus, weightKg]
  );

  const emrSummary = useMemo(
    () =>
      summarizeElectronicMedicalRecord(rxText, {
        metrics,
        hepaticStatus,
        allergies: allergyList,
      }),
    [rxText, metrics, hepaticStatus, allergyList]
  );

  const clearanceComparison = useMemo(
    () =>
      computeClearanceDosageComparison({
        rawText: rxText,
        egfr: metrics.egfrCkdEpi2021,
        hepaticStatus,
        weightKg,
      }),
    [rxText, metrics.egfrCkdEpi2021, hepaticStatus, weightKg]
  );

  const whatIf = useMemo(
    () =>
      simulateHealthWhatIf({
        baselineSbp: sbpMmHg,
        baselineDbp: dbpMmHg,
        baselineGlucoseMmol: baselineGlucose,
        missedDoseDays,
        ambientTempDeltaC,
        sodiumLevel,
        hydrationLevel,
        days: 14,
      }),
    [sbpMmHg, dbpMmHg, baselineGlucose, missedDoseDays, ambientTempDeltaC, sodiumLevel, hydrationLevel]
  );

  if (!isOpen) return null;

  const surfaceCls = isLight
    ? 'bg-white border-gray-200 text-gray-900'
    : 'bg-zinc-950 border-zinc-800 text-zinc-100';
  const subCardCls = isLight
    ? 'bg-gray-50 border-gray-200 text-gray-800'
    : 'bg-zinc-900/70 border-zinc-800 text-zinc-200';
  const inputCls = isLight
    ? 'bg-white border-gray-300 text-gray-900 focus:border-blue-500'
    : 'bg-zinc-900 border-zinc-700 text-zinc-100 focus:border-blue-500';
  const mutedTextCls = isLight ? 'text-gray-500' : 'text-zinc-400';

  const severityBadge = (sev: 'critical' | 'major' | 'moderate') => {
    if (sev === 'critical') {
      return isLight
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-red-950/60 text-red-300 border-red-800/60';
    }
    if (sev === 'major') {
      return isLight
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-amber-950/50 text-amber-300 border-amber-800/50';
    }
    return isLight
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : 'bg-blue-950/50 text-blue-300 border-blue-800/50';
  };

  const handleExportHandover = async (format: 'pdf' | 'docx') => {
    if (isExporting) return;
    setIsExporting(true);
    setExportStatus(null);
    try {
      const doc = buildClinicalHandoverDocument({
        rawText: rxText,
        allergies: allergyList,
        persona,
        metrics,
        hepaticStatus,
        analysis: rxAnalysis,
        allergyAlerts: crossCheck.allergyAlerts,
        dosageChecks: crossCheck.dosageChecks,
        clearanceComparison,
        emrSummary,
        maskedPii: maskedPreview,
      });
      if (format === 'docx') {
        await downloadDocx(`${doc.filenameBase}.docx`, doc.markdown);
        setExportStatus(`Đã xuất ${doc.filenameBase}.docx`);
      } else {
        await downloadPdf(`${doc.filenameBase}.pdf`, doc.markdown);
        setExportStatus(`Đã xuất ${doc.filenameBase}.pdf`);
      }
    } catch (err: any) {
      setExportStatus(`Lỗi xuất file: ${err?.message || 'Không xác định'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Minimal SVG polyline path helper for 14-day What-If
  const buildPolyline = (values: number[], minVal: number, maxVal: number, width: number, height: number) => {
    if (values.length === 0) return '';
    const span = Math.max(0.01, maxVal - minVal);
    return values
      .map((val, idx) => {
        const x = values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
        const y = height - ((val - minVal) / span) * (height - 12) - 6;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const sbpSeries = whatIf.series.map((p) => p.sbp);
  const gluSeries = whatIf.series.map((p) => p.glucoseMmol);
  const sbpMin = Math.min(90, ...sbpSeries) - 5;
  const sbpMax = Math.max(160, ...sbpSeries) + 5;
  const gluMin = Math.min(3.5, ...gluSeries) - 0.5;
  const gluMax = Math.max(11, ...gluSeries) + 0.5;

  const chartData = clearanceComparison.map((row) => ({
    drug: row.drug,
    standard: chartScale === 'mg' ? row.standardLimitMg : row.standardPct,
    adjusted: chartScale === 'mg' ? row.adjustedLimitMg : row.adjustedPct,
    prescribed: chartScale === 'mg' ? row.prescribedMg ?? null : row.prescribedPct ?? null,
    standardLimitMg: row.standardLimitMg,
    adjustedLimitMg: row.adjustedLimitMg,
    prescribedMg: row.prescribedMg,
    clearanceNote: row.clearanceNote,
  }));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full max-w-4xl rounded-xl border shadow-xl max-h-[90vh] flex flex-col overflow-hidden ${surfaceCls}`}>
        {/* Clean Header */}
        <div className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b ${isLight ? 'border-gray-200' : 'border-zinc-800'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <Pill size={16} className="text-rose-500 shrink-0" />
            <h2 className="text-sm font-semibold truncate">Hồ sơ Y tế &amp; An toàn thuốc</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className={`inline-flex rounded-lg border p-0.5 text-[11px] font-medium ${isLight ? 'border-gray-200 bg-gray-100' : 'border-zinc-800 bg-zinc-900'}`}>
              <button
                type="button"
                onClick={() => onChangePersona('patient')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  persona === 'patient'
                    ? isLight
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'bg-zinc-800 text-white'
                    : mutedTextCls
                }`}
              >
                Người bệnh
              </button>
              <button
                type="button"
                onClick={() => onChangePersona('clinician')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  persona === 'clinician'
                    ? isLight
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'bg-zinc-800 text-white'
                    : mutedTextCls
                }`}
              >
                Bác sĩ
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className={`p-1.5 rounded-lg border transition-colors ${isLight ? 'border-gray-200 text-gray-500 hover:text-gray-900' : 'border-zinc-800 text-zinc-400 hover:text-white'}`}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Quiet 3-Tab Switcher */}
        <div className={`flex items-center gap-1 px-4 sm:px-5 pt-2.5 border-b text-xs font-medium overflow-x-auto no-scrollbar ${isLight ? 'border-gray-200' : 'border-zinc-800'}`}>
          <button
            type="button"
            onClick={() => setActiveTab('rx_graph')}
            className={`px-3 py-2 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'rx_graph'
                ? 'border-rose-500 text-rose-500'
                : `border-transparent ${mutedTextCls}`
            }`}
          >
            <ShieldCheck size={13} />
            Bệnh án &amp; An toàn thuốc
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('calculators')}
            className={`px-3 py-2 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'calculators'
                ? 'border-rose-500 text-rose-500'
                : `border-transparent ${mutedTextCls}`
            }`}
          >
            <Calculator size={13} />
            Chỉ số &amp; Liều thận/gan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('what_if')}
            className={`px-3 py-2 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'what_if'
                ? 'border-rose-500 text-rose-500'
                : `border-transparent ${mutedTextCls}`
            }`}
          >
            <Activity size={13} />
            Mô phỏng 14 ngày
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {activeTab === 'rx_graph' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_CASES.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        setRxText(s.text);
                        setAllergyInput(s.allergy);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${subCardCls}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px]">
                  <input
                    type="checkbox"
                    checked={maskPiiEnabled}
                    onChange={(e) => setMaskPiiEnabled(e.target.checked)}
                    className="rounded border-gray-400"
                  />
                  <span>Ẩn thông tin cá nhân cục bộ</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <textarea
                    rows={4}
                    value={rxText}
                    onChange={(e) => setRxText(e.target.value)}
                    placeholder="Dán tóm tắt bệnh án điện tử, kết quả xét nghiệm, bệnh nền và danh mục thuốc đang dùng..."
                    className={`w-full rounded-lg border px-3 py-2.5 text-xs outline-none resize-y ${inputCls}`}
                  />
                </div>
                <div className="space-y-1">
                  <label className={`block text-[11px] font-medium ${mutedTextCls}`}>
                    Tiền sử dị ứng thuốc (cách nhau bởi dấu phẩy)
                  </label>
                  <textarea
                    rows={3}
                    value={allergyInput}
                    onChange={(e) => setAllergyInput(e.target.value)}
                    placeholder="VD: Penicillin, Aspirin, Sulfa..."
                    className={`w-full rounded-lg border px-2.5 py-2 text-xs outline-none resize-none ${inputCls}`}
                  />
                </div>
              </div>

              {maskPiiEnabled && maskedPreview.maskedCount > 0 && (
                <div className={`rounded-lg border px-3 py-2 space-y-1 ${subCardCls}`}>
                  <div className="font-medium flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-emerald-500 shrink-0" />
                    <span>
                      Đã ẩn cục bộ {maskedPreview.maskedCount} trường ({maskedPreview.detectedTypes.join(', ')}):
                    </span>
                  </div>
                  <p className={`font-mono text-[11px] whitespace-pre-wrap ${mutedTextCls}`}>
                    {maskedPreview.maskedText}
                  </p>
                </div>
              )}

              {/* Electronic Medical Record (EMR) Summary */}
              <div className={`rounded-lg border p-3 space-y-2 ${subCardCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ClipboardList size={14} className="text-blue-500 shrink-0" />
                    <span>Tóm tắt Bệnh án Điện tử (EMR)</span>
                  </div>
                  <span className={`text-[11px] ${mutedTextCls}`}>{emrSummary.patientContext}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className={mutedTextCls}>Bệnh lý nhận diện: </span>
                    <span className="font-medium">
                      {emrSummary.chiefDiagnoses.length > 0
                        ? emrSummary.chiefDiagnoses.join(', ')
                        : 'Chưa ghi nhận bệnh nền đặc hiệu'}
                    </span>
                  </div>
                  <div>
                    <span className={mutedTextCls}>Chỉ số trích xuất: </span>
                    <span className="font-medium">
                      {emrSummary.extractedLabs.length > 0
                        ? emrSummary.extractedLabs.map((l) => `${l.label}: ${l.value}${l.unit ? ` ${l.unit}` : ''}`).join(' · ')
                        : 'Chưa có chỉ số CLS trong văn bản'}
                    </span>
                  </div>
                </div>

                {emrSummary.medicationRegimen.length > 0 && (
                  <div className="text-[11px] space-y-1 pt-1 border-t border-black/5 dark:border-white/5">
                    <div className={mutedTextCls}>Phác đồ thuốc trích xuất ({emrSummary.medicationRegimen.length}):</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {emrSummary.medicationRegimen.map((m) => (
                        <div key={m.medicationId} className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{m.medication}</span>
                          <span className={`text-[10px] shrink-0 ${mutedTextCls}`}>{m.doseSummary}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Allergy & Dosage Cross-Verification Filter */}
              {(crossCheck.allergyAlerts.length > 0 || crossCheck.dosageChecks.length > 0) && (
                <div className="space-y-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle size={14} className="text-amber-500 shrink-0" />
                    <span>Màng lọc Dị ứng &amp; Kiểm chứng chéo Liều lượng</span>
                  </div>

                  {crossCheck.allergyAlerts.map((alert) => (
                    <div key={alert.id} className={`rounded-lg border p-3 space-y-1 ${severityBadge(alert.severity)}`}>
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>
                          {alert.matchType === 'direct' ? 'DỊ ỨNG TRỰC TIẾP' : 'PHẢN ỨNG CHÉO'}: {alert.matchedMedication} (từ "{alert.allergenInput}")
                        </span>
                        <span className="text-[10px] uppercase">{alert.severity}</span>
                      </div>
                      <p>{alert.mechanism}</p>
                      <p className="font-medium">{alert.recommendation}</p>
                      <p className="text-[10px] opacity-75">Nguồn: {alert.citation}</p>
                    </div>
                  ))}

                  {crossCheck.dosageChecks.map((d) => {
                    const cls =
                      d.status === 'pass'
                        ? subCardCls
                        : d.status === 'adjust_needed'
                        ? severityBadge('major')
                        : severityBadge('critical');
                    return (
                      <div key={d.id} className={`rounded-lg border p-3 space-y-1 ${cls}`}>
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>Kiểm chứng liều: {d.medication}</span>
                          <span className="text-[10px] uppercase">
                            {d.status === 'pass'
                              ? 'Đạt chuẩn'
                              : d.status === 'adjust_needed'
                              ? 'Cần giảm liều'
                              : d.status === 'contraindicated'
                              ? 'Chống chỉ định thận/gan'
                              : 'Vượt trần tối đa'}
                          </span>
                        </div>
                        <p>
                          Liều kê: <strong>{d.prescribedDailyMg} mg/ngày</strong> | Trần chuẩn: {d.standardMaxDailyMg} mg/ngày | Trần theo thận/gan: <strong>{d.adjustedMaxDailyMg} mg/ngày</strong>
                        </p>
                        <p className="text-[11px]">{d.reason} {d.status !== 'pass' ? d.recommendation : ''}</p>
                        <p className="text-[10px] opacity-75">Nguồn: {d.citation}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* GraphRAG Drug Interaction & Contraindication Findings */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Kiểm tra tương tác thuốc &amp; chống chỉ định ({rxAnalysis.detectedMedications.length} thuốc, {rxAnalysis.graphEdgesCount} cảnh báo)
                  </span>
                </div>

                {rxAnalysis.interactions.length === 0 &&
                rxAnalysis.contraindications.length === 0 &&
                rxAnalysis.duplicateTherapies.length === 0 ? (
                  <div className={`rounded-lg border p-3 ${subCardCls}`}>
                    Chưa phát hiện tương tác hoặc chống chỉ định nghiêm trọng trong kho dược lý hiện có.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rxAnalysis.interactions.map((item) => (
                      <div key={item.id} className={`rounded-lg border p-3 space-y-1.5 ${severityBadge(item.severity)}`}>
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{item.pair.join(' + ')}</span>
                          <span className="text-[10px] uppercase">{item.severity}</span>
                        </div>
                        <p>{item.mechanism}</p>
                        <p className="text-[11px] opacity-85 font-mono">{item.multiHopPath}</p>
                        <p className="font-medium">{item.recommendation}</p>
                        <p className="text-[10px] opacity-75">Nguồn: {item.citation}</p>
                      </div>
                    ))}
                    {rxAnalysis.contraindications.map((item) => (
                      <div key={item.id} className={`rounded-lg border p-3 space-y-1.5 ${severityBadge(item.severity)}`}>
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{item.medication} ↔ {item.condition}</span>
                          <span className="text-[10px] uppercase">{item.severity}</span>
                        </div>
                        <p className="text-[11px] opacity-85 font-mono">{item.multiHopPath}</p>
                        <p className="font-medium">{item.recommendation}</p>
                        <p className="text-[10px] opacity-75">Nguồn: {item.citation}</p>
                      </div>
                    ))}
                    {rxAnalysis.duplicateTherapies.map((item) => (
                      <div key={item.id} className={`rounded-lg border p-3 space-y-1 ${severityBadge(item.severity)}`}>
                        <div className="font-semibold">{item.sharedEntity}: {item.medications.join(', ')}</div>
                        <p>{item.recommendation}</p>
                        <p className="text-[10px] opacity-75">Nguồn: {item.citation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'calculators' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className={mutedTextCls}>Tuổi (năm)</span>
                  <input type="number" min={1} max={120} value={ageYears} onChange={(e) => setAgeYears(Number(e.target.value) || 0)} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`} />
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Giới tính</span>
                  <select value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Cân nặng (kg)</span>
                  <input type="number" min={2} max={250} step="0.5" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value) || 0)} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`} />
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Chiều cao (cm)</span>
                  <input type="number" min={45} max={230} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value) || 0)} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`} />
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Creatinine (mg/dL)</span>
                  <input type="number" min={0.2} max={20} step="0.1" value={creatinineMgDl} onChange={(e) => setCreatinineMgDl(Number(e.target.value) || 0)} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`} />
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Chức năng gan (Child-Pugh)</span>
                  <select
                    value={hepaticStatus}
                    onChange={(e) => setHepaticStatus(e.target.value as HepaticImpairmentStage)}
                    className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
                  >
                    <option value="normal">Bình thường</option>
                    <option value="child_a">Child-Pugh A (Nhẹ)</option>
                    <option value="child_b">Child-Pugh B (Trung bình)</option>
                    <option value="child_c">Child-Pugh C (Nặng)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Huyết áp tâm thu</span>
                  <input type="number" min={50} max={260} value={sbpMmHg} onChange={(e) => setSbpMmHg(Number(e.target.value) || 0)} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`} />
                </label>
                <label className="space-y-1">
                  <span className={mutedTextCls}>Huyết áp tâm trương</span>
                  <input type="number" min={30} max={160} value={dbpMmHg} onChange={(e) => setDbpMmHg(Number(e.target.value) || 0)} className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`} />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={`rounded-lg border p-3 space-y-1 ${subCardCls}`}>
                  <div className="font-semibold">BMI &amp; Huyết áp</div>
                  {metrics.bmi !== undefined && (
                    <div>BMI: <strong>{metrics.bmi}</strong> — {metrics.bmiAsiaClass}</div>
                  )}
                  {metrics.mapMmHg !== undefined && (
                    <div>MAP: <strong>{metrics.mapMmHg} mmHg</strong> — {metrics.bpStage}</div>
                  )}
                </div>

                <div className={`rounded-lg border p-3 space-y-1 ${subCardCls}`}>
                  <div className="font-semibold">Chức năng thận &amp; Liều Paracetamol</div>
                  {metrics.egfrCkdEpi2021 !== undefined && (
                    <div>eGFR (CKD-EPI 2021): <strong>{metrics.egfrCkdEpi2021}</strong> — {metrics.ckdStage}</div>
                  )}
                  {metrics.crclCockcroftGault !== undefined && (
                    <div>CrCl (Cockcroft-Gault): <strong>{metrics.crclCockcroftGault} mL/phút</strong></div>
                  )}
                  {metrics.paracetamolSingleMg && (
                    <div>
                      Paracetamol an toàn: <strong>{metrics.paracetamolSingleMg[0]}–{metrics.paracetamolSingleMg[1]} mg/lần</strong> (tối đa {metrics.paracetamolMaxDailyMg} mg/ngày)
                    </div>
                  )}
                  {metrics.renalDoseAlert && (
                    <div className="text-red-500 font-medium pt-0.5">{metrics.renalDoseAlert}</div>
                  )}
                </div>
              </div>

              {/* Structured Recharts Visual Comparison: Standard vs Adjusted Dosage Limits */}
              <div className={`rounded-lg border p-3.5 space-y-3 ${subCardCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      So sánh giới hạn liều chuẩn và liều hiệu chỉnh theo thận/gan
                    </div>
                    <div className={`text-[11px] ${mutedTextCls}`}>
                      eGFR: {metrics.egfrCkdEpi2021 ?? 'N/A'} mL/phút/1.73m² · Gan: {hepaticStatus === 'normal' ? 'Bình thường' : hepaticStatus.toUpperCase().replace('_', '-')}
                    </div>
                  </div>
                  <div className={`inline-flex rounded-lg border p-0.5 text-[11px] ${isLight ? 'border-gray-200 bg-white' : 'border-zinc-800 bg-zinc-950'}`}>
                    <button
                      type="button"
                      onClick={() => setChartScale('mg')}
                      className={`px-2 py-0.5 rounded-md ${
                        chartScale === 'mg'
                          ? isLight
                            ? 'bg-gray-900 text-white'
                            : 'bg-zinc-800 text-white'
                          : mutedTextCls
                      }`}
                    >
                      mg/ngày
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartScale('pct')}
                      className={`px-2 py-0.5 rounded-md ${
                        chartScale === 'pct'
                          ? isLight
                            ? 'bg-gray-900 text-white'
                            : 'bg-zinc-800 text-white'
                          : mutedTextCls
                      }`}
                    >
                      % chuẩn
                    </button>
                  </div>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={isLight ? '#e5e7eb' : '#27272a'}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="drug"
                        tick={{ fontSize: 11, fill: isLight ? '#4b5563' : '#a1a1aa' }}
                        axisLine={{ stroke: isLight ? '#d1d5db' : '#3f3f46' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: isLight ? '#4b5563' : '#a1a1aa' }}
                        axisLine={false}
                        tickLine={false}
                        unit={chartScale === 'pct' ? '%' : ''}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isLight ? '#ffffff' : '#18181b',
                          borderColor: isLight ? '#e5e7eb' : '#27272a',
                          borderRadius: '8px',
                          fontSize: '11px',
                        }}
                        formatter={(value: any, name: any, props: any) => {
                          const row = props?.payload;
                          if (name === 'Trần chuẩn') return [`${row?.standardLimitMg ?? value} mg/ngày`, name];
                          if (name === 'Trần hiệu chỉnh thận/gan') return [`${row?.adjustedLimitMg ?? value} mg/ngày`, name];
                          return [value !== null && value !== undefined ? `${row?.prescribedMg ?? value} mg/ngày` : '—', name];
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="standard" name="Trần chuẩn" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="adjusted" name="Trần hiệu chỉnh thận/gan" fill="#10b981" radius={[4, 4, 0, 0]} />
                      {chartData.some((d) => d.prescribed !== null) && (
                        <Bar dataKey="prescribed" name="Liều đang kê" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] pt-1">
                  {clearanceComparison.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-black/5 dark:border-white/5">
                      <span className="font-medium truncate">{row.drug}</span>
                      <span className={mutedTextCls}>
                        Chuẩn {row.standardLimitMg} → Hiệu chỉnh <strong className={row.adjustedLimitMg === 0 ? 'text-red-500' : ''}>{row.adjustedLimitMg} mg</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'what_if' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={`rounded-lg border p-3 space-y-1.5 ${subCardCls}`}>
                  <div className="flex justify-between">
                    <span>Đường huyết nền (mmol/L)</span>
                    <strong>{baselineGlucose}</strong>
                  </div>
                  <input type="range" min={3.5} max={14} step={0.1} value={baselineGlucose} onChange={(e) => setBaselineGlucose(Number(e.target.value))} className="w-full" />
                </label>

                <label className={`rounded-lg border p-3 space-y-1.5 ${subCardCls}`}>
                  <div className="flex justify-between">
                    <span>Số ngày quên thuốc</span>
                    <strong>{missedDoseDays} ngày</strong>
                  </div>
                  <input type="range" min={0} max={5} step={1} value={missedDoseDays} onChange={(e) => setMissedDoseDays(Number(e.target.value))} className="w-full" />
                </label>

                <label className={`rounded-lg border p-3 space-y-1.5 ${subCardCls}`}>
                  <div className="flex justify-between">
                    <span>Thay đổi nhiệt độ môi trường</span>
                    <strong>{ambientTempDeltaC >= 0 ? `+${ambientTempDeltaC}` : ambientTempDeltaC}°C</strong>
                  </div>
                  <input type="range" min={-8} max={8} step={1} value={ambientTempDeltaC} onChange={(e) => setAmbientTempDeltaC(Number(e.target.value))} className="w-full" />
                </label>

                <div className={`rounded-lg border p-3 grid grid-cols-2 gap-2 ${subCardCls}`}>
                  <label className="space-y-1">
                    <span className={mutedTextCls}>Muối ăn</span>
                    <select value={sodiumLevel} onChange={(e) => setSodiumLevel(e.target.value as 'low' | 'normal' | 'high')} className={`w-full rounded border px-2 py-1 text-xs ${inputCls}`}>
                      <option value="low">Ít muối</option>
                      <option value="normal">Bình thường</option>
                      <option value="high">Ăn mặn</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className={mutedTextCls}>Bù nước</span>
                    <select value={hydrationLevel} onChange={(e) => setHydrationLevel(e.target.value as 'adequate' | 'low')} className={`w-full rounded border px-2 py-1 text-xs ${inputCls}`}>
                      <option value="adequate">Uống đủ</option>
                      <option value="low">Thiếu nước</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Clean SVG Chart */}
              <div className={`rounded-lg border p-3 space-y-2 ${subCardCls}`}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold">Quỹ đạo 14 ngày (Huyết áp SBP &amp; Đường huyết)</span>
                  <div className="flex items-center gap-3">
                    <span className="text-rose-500">● SBP đỉnh: {whatIf.peakSbp} mmHg</span>
                    <span className="text-blue-500">● Đường huyết đỉnh: {whatIf.peakGlucoseMmol} mmol/L</span>
                  </div>
                </div>
                <svg viewBox="0 0 560 120" className="w-full h-28 overflow-visible">
                  <line x1="0" y1="114" x2="560" y2="114" stroke={isLight ? '#e5e7eb' : '#27272a'} strokeWidth="1" />
                  <line x1="0" y1="60" x2="560" y2="60" stroke={isLight ? '#e5e7eb' : '#27272a'} strokeDasharray="3 3" strokeWidth="1" />
                  <polyline
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.2"
                    points={buildPolyline(sbpSeries, sbpMin, sbpMax, 560, 120)}
                  />
                  <polyline
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2.2"
                    points={buildPolyline(gluSeries, gluMin, gluMax, 560, 120)}
                  />
                </svg>
                <div className="space-y-1 text-[11px]">
                  <p className="font-medium">
                    {persona === 'patient' ? whatIf.patientSummary : whatIf.clinicianSummary}
                  </p>
                  {whatIf.alerts.map((a, idx) => (
                    <p key={idx} className={mutedTextCls}>• {a}</p>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Quiet Unified Footer: Export Clinical Handover (PDF / DOCX) + Send to Chat */}
        <div className={`flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t text-xs ${isLight ? 'border-gray-200 bg-gray-50/70' : 'border-zinc-800 bg-zinc-900/50'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleExportHandover('pdf')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors disabled:opacity-50 ${subCardCls}`}
            >
              <FileDown size={13} />
              Xuất bàn giao PDF
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleExportHandover('docx')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors disabled:opacity-50 ${subCardCls}`}
            >
              <FileDown size={13} />
              Xuất bàn giao DOCX
            </button>
            {exportStatus && <span className={`text-[11px] ${mutedTextCls}`}>{exportStatus}</span>}
          </div>

          <button
            type="button"
            onClick={() => {
              const modeLabel = persona === 'patient' ? 'Người bệnh' : 'Bác sĩ';
              if (activeTab === 'calculators') {
                onClose();
                onSendClinicalPrompt(
                  `Đánh giá các chỉ số lâm sàng và hiệu chỉnh liều thận/gan (chế độ ${modeLabel}): Tuổi ${ageYears}, ${sex === 'male' ? 'Nam' : 'Nữ'}, nặng ${weightKg} kg, cao ${heightCm} cm (BMI ${metrics.bmi}), Creatinine ${creatinineMgDl} mg/dL (eGFR ${metrics.egfrCkdEpi2021}, CrCl ${metrics.crclCockcroftGault}), Gan ${hepaticStatus}, Huyết áp ${sbpMmHg}/${dbpMmHg} mmHg (MAP ${metrics.mapMmHg}).`
                );
              } else if (activeTab === 'what_if') {
                onClose();
                onSendClinicalPrompt(
                  `Phân tích kịch bản mô phỏng 14 ngày (chế độ ${modeLabel}): Huyết áp nền ${sbpMmHg}/${dbpMmHg} mmHg, Đường huyết nền ${baselineGlucose} mmol/L, quên thuốc ${missedDoseDays} ngày, biến đổi nhiệt độ ${ambientTempDeltaC}°C, muối ${sodiumLevel}, bù nước ${hydrationLevel}. Kết quả dự báo đỉnh SBP ${whatIf.peakSbp} mmHg và đường huyết ${whatIf.peakGlucoseMmol} mmol/L.`
                );
              } else {
                const textToSend = maskPiiEnabled ? maskedPreview.maskedText : rxText;
                const allergyNote = allergyList.length > 0 ? `\nTiền sử dị ứng: ${allergyList.join(', ')}` : '';
                onClose();
                onSendClinicalPrompt(
                  `Tóm tắt bệnh án điện tử, kiểm chứng liều lượng, dị ứng và tương tác thuốc kèm trích dẫn y văn (chế độ ${modeLabel}):\n${textToSend}${allergyNote}`
                );
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium transition-colors"
          >
            <Send size={13} />
            Phân tích trong hội thoại
          </button>
        </div>
      </div>
    </div>
  );
};
