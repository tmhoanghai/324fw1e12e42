import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeClinicalText,
  buildMedicalContextPrompt,
  computeClinicalMetrics,
  detectMedicalIntent,
  extractClinicalEntities,
  maskMedicalPii,
  MEDICATION_NODES,
  simulateHealthWhatIf,
  unmaskMedicalPii,
} from '../src/lib/medicalEngine';
import { AIMode, Language } from '../src/types';
import { UI_TRANSLATIONS } from '../src/constants';
import { getSystemPrompt } from '../src/lib/neuralBridge';

const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('Healthcare Clinical Engine & Minimalist Integration (30 Tests)', () => {
  // 1-6: Local Privacy Proxy (PII Masking & Unmasking)
  it('1. Masks Vietnamese CCCD/CMND numbers locally', () => {
    const res = maskMedicalPii('Bệnh nhân CCCD: 079203019283 cần kiểm tra đơn thuốc.');
    expect(res.maskedText).not.toContain('079203019283');
    expect(res.maskedText).toContain('[CCCD_1]');
    expect(res.maskedCount).toBe(1);
    expect(res.detectedTypes).toContain('CCCD/CMND');
  });

  it('2. Masks BHYT health insurance codes locally', () => {
    const res = maskMedicalPii('Mã thẻ BHYT: GD4791234567890, khám ngoại trú.');
    expect(res.maskedText).not.toContain('GD4791234567890');
    expect(res.maskedText).toContain('[BHYT_1]');
    expect(res.detectedTypes).toContain('BHYT');
  });

  it('3. Masks Vietnamese mobile numbers (+84 and 0x) and email addresses', () => {
    const res = maskMedicalPii('Liên hệ SĐT 0912345678 hoặc +84987654321, email: patient.care@example.com');
    expect(res.maskedText).not.toContain('0912345678');
    expect(res.maskedText).not.toContain('+84987654321');
    expect(res.maskedText).not.toContain('patient.care@example.com');
    expect(res.maskedText).toContain('[SDT_1]');
    expect(res.maskedText).toContain('[SDT_2]');
    expect(res.maskedText).toContain('[EMAIL_1]');
  });

  it('4. Masks patient names, medical record IDs, and street addresses', () => {
    const raw = 'Bệnh nhân: Nguyễn Văn Minh | Mã BA: BA-2026-009 | Địa chỉ: 123 Nguyễn Trãi, Q.5, TP.HCM';
    const res = maskMedicalPii(raw);
    expect(res.maskedText).not.toContain('Nguyễn Văn Minh');
    expect(res.maskedText).not.toContain('BA-2026-009');
    expect(res.maskedText).not.toContain('123 Nguyễn Trãi');
    expect(res.maskedText).toContain('[BENH_NHAN_1]');
    expect(res.maskedText).toContain('[MA_HO_SO_1]');
    expect(res.maskedText).toContain('[DIA_CHI_1]');
  });

  it('5. Deduplicates identical repeated PII values to the same token', () => {
    const raw = 'SĐT: 0912345678. Nhắc lại SĐT 0912345678 khi cấp thuốc.';
    const res = maskMedicalPii(raw);
    expect(res.maskedCount).toBe(1);
    expect(res.maskedText.match(/\[SDT_1\]/g)?.length).toBe(2);
  });

  it('6. Round-trips masked text cleanly with unmaskMedicalPii', () => {
    const raw = 'Bệnh nhân: Trần Thị Lan | CCCD: 079199001122 | Email: lan@clinic.vn';
    const res = maskMedicalPii(raw);
    expect(unmaskMedicalPii(res.maskedText, res.tokenMap)).toBe(raw);
  });

  // 7-17: Multi-Hop GraphRAG Drug Interactions, Duplicates & Contraindications
  it('7. Ships 25 canonical clinical nodes in the medication knowledge graph', () => {
    expect(MEDICATION_NODES.length).toBe(25);
  });

  it('8. Detects critical Nitroglycerin + Sildenafil interaction with multi-hop path and citation', () => {
    const res = analyzeClinicalText('Đang ngậm Nitroglycerin khi đau ngực, hỏi dùng thêm Sildenafil 50mg.');
    expect(res.highestSeverity).toBe('critical');
    const finding = res.interactions.find((i) => i.id === 'nitro-pde5');
    expect(finding).toBeDefined();
    expect(finding?.multiHopPath).toContain('cGMP');
    expect(finding?.citation).toContain('FDA');
  });

  it('9. Detects critical Warfarin + Ibuprofen bleeding interaction', () => {
    const res = analyzeClinicalText('Bệnh nhân uống Warfarin 2mg hằng ngày, tự mua Brufen 400mg.');
    expect(res.highestSeverity).toBe('critical');
    expect(res.interactions.some((i) => i.id === 'warfarin-nsaid-aspirin')).toBe(true);
  });

  it('10. Detects critical Clarithromycin + Simvastatin/Atorvastatin CYP3A4 interaction', () => {
    const res = analyzeClinicalText('Đơn có Klacid 500mg và Lipitor 20mg.');
    expect(res.interactions.some((i) => i.id === 'clarithro-statin')).toBe(true);
  });

  it('11. Detects major Clopidogrel + Omeprazole CYP2C19 inhibition interaction', () => {
    const res = analyzeClinicalText('Uống Plavix 75mg kèm Nexium 20mg mỗi sáng.');
    const finding = res.interactions.find((i) => i.id === 'clopidogrel-omeprazole');
    expect(finding?.severity).toBe('major');
    expect(finding?.multiHopPath).toContain('CYP2C19');
  });

  it('12. Detects major SSRI (Sertraline) + Tramadol serotonin syndrome risk', () => {
    const res = analyzeClinicalText('Dùng Zoloft 50mg và Tramadol 50mg giảm đau.');
    expect(res.interactions.some((i) => i.id === 'ssri-tramadol')).toBe(true);
  });

  it('13. Detects Paracetamol + Alcohol hepatotoxicity risk and duplicate Paracetamol aliases', () => {
    const res = analyzeClinicalText('Sốt uống Panadol Extra kèm Efferalgan 500mg sau khi uống bia.');
    expect(res.interactions.some((i) => i.id === 'paracetamol-alcohol')).toBe(true);
    expect(res.duplicateTherapies.some((d) => d.id === 'dup-paracetamol')).toBe(true);
  });

  it('14. Detects duplicate NSAID therapy across distinct generics (Ibuprofen + Diclofenac)', () => {
    const res = analyzeClinicalText('Đau khớp uống Ibuprofen 400mg và Cataflam 50mg.');
    expect(res.duplicateTherapies.some((d) => d.id === 'dup-nsaid')).toBe(true);
  });

  it('15. Triggers critical Dengue + Aspirin/NSAID contraindication alert', () => {
    const res = analyzeClinicalText('Sốt xuất huyết ngày 3, giảm tiểu cầu, uống Aspirin 81mg.');
    expect(res.highestSeverity).toBe('critical');
    const dengueAlert = res.contraindications.find((c) => c.id === 'dengue-aspirin');
    expect(dengueAlert).toBeDefined();
    expect(dengueAlert?.citation).toContain('Bộ Y tế');
  });

  it('16. Triggers critical CKD (eGFR < 30) + Metformin alert via text or eGFR override', () => {
    const resByEgfr = analyzeClinicalText('Đơn đang dùng Metformin 850mg.', 24);
    expect(resByEgfr.contraindications.some((c) => c.id === 'ckd-metformin' && c.severity === 'critical')).toBe(true);
  });

  it('17. Triggers Asthma + Propranolol and Pregnancy + Losartan critical alerts', () => {
    const asthmaRes = analyzeClinicalText('Bệnh nhân hen phế quản dùng Propranolol 40mg.');
    expect(asthmaRes.contraindications.some((c) => c.id === 'asthma-propranolol' && c.severity === 'critical')).toBe(true);

    const pregRes = analyzeClinicalText('Phụ nữ mang thai đang dùng Cozaar 50mg.');
    expect(pregRes.contraindications.some((c) => c.id === 'preg-losartan' && c.severity === 'critical')).toBe(true);
  });

  // 18-22: Deterministic Clinical Calculators
  it('18. Computes Asia-Pacific & WHO BMI classification deterministically', () => {
    const m = computeClinicalMetrics({ weightKg: 68, heightCm: 170 });
    expect(m.bmi).toBe(23.5);
    expect(m.bmiAsiaClass).toContain('Thừa cân');
    expect(m.bmiWhoClass).toContain('Normal');
  });

  it('19. Computes MAP and ESC/MOH BP crisis staging accurately', () => {
    const m = computeClinicalMetrics({ sbpMmHg: 184, dbpMmHg: 122 });
    expect(m.mapMmHg).toBe(142.7);
    expect(m.bpStage).toContain('Cơn tăng huyết áp');
  });

  it('20. Computes race-free CKD-EPI 2021 eGFR and Cockcroft-Gault CrCl for male & female', () => {
    const male = computeClinicalMetrics({ ageYears: 60, sex: 'male', weightKg: 70, creatinineMgDl: 1.2 });
    const female = computeClinicalMetrics({ ageYears: 60, sex: 'female', weightKg: 55, creatinineMgDl: 1.2 });
    expect(male.egfrCkdEpi2021).toBeGreaterThan(60);
    expect(female.egfrCkdEpi2021).toBeLessThan(male.egfrCkdEpi2021!);
    expect(male.crclCockcroftGault).toBeGreaterThan(female.crclCockcroftGault!);
    expect(male.ckdStage).toContain('G2');
  });

  it('21. Flags renal dose alert when CKD-EPI 2021 eGFR drops below 30', () => {
    const severe = computeClinicalMetrics({ ageYears: 72, sex: 'female', weightKg: 52, creatinineMgDl: 2.6 });
    expect(severe.egfrCkdEpi2021!).toBeLessThan(30);
    expect(severe.renalDoseAlert).toContain('eGFR < 30');
  });

  it('22. Bounds weight-based Paracetamol safe single (<=1000mg) and daily (<=4000mg) dose', () => {
    const child = computeClinicalMetrics({ weightKg: 18 });
    expect(child.paracetamolSingleMg).toEqual([180, 270]);
    expect(child.paracetamolMaxDailyMg).toBe(1080);

    const adult = computeClinicalMetrics({ weightKg: 85 });
    expect(adult.paracetamolSingleMg).toEqual([850, 1000]);
    expect(adult.paracetamolMaxDailyMg).toBe(4000);
  });

  // 23-25: Longitudinal 14-Day What-If Simulator
  it('23. Generates exact 14-day vital trajectory with SBP spike on missed doses and cold delta', () => {
    const sim = simulateHealthWhatIf({
      baselineSbp: 156,
      baselineDbp: 94,
      baselineGlucoseMmol: 8.2,
      missedDoseDays: 3,
      ambientTempDeltaC: -6,
      sodiumLevel: 'high',
      hydrationLevel: 'low',
      days: 14,
    });
    expect(sim.series).toHaveLength(14);
    expect(sim.peakSbp).toBeGreaterThanOrEqual(180);
    expect(sim.riskLevel).toBe('critical');
    expect(sim.patientSummary).toContain('Dự báo 14 ngày');
    expect(sim.clinicianSummary).toContain('RiskIndex=');
  });

  it('24. Detects hypoglycemia threshold risk cleanly in simulation', () => {
    const sim = simulateHealthWhatIf({
      baselineSbp: 118,
      baselineDbp: 74,
      baselineGlucoseMmol: 3.4,
      missedDoseDays: 0,
      ambientTempDeltaC: 0,
      sodiumLevel: 'normal',
      hydrationLevel: 'adequate',
      days: 14,
    });
    expect(sim.minGlucoseMmol).toBeLessThan(3.9);
    expect(sim.alerts.some((a) => a.includes('hạ đường huyết'))).toBe(true);
  });

  // 25-27: Intent Detection & Context Prompt Construction
  it('25. Detects medical intent accurately for medications and non-medical queries', () => {
    expect(detectMedicalIntent('Cho hỏi Clopidogrel có uống cùng Omeprazole được không?')).toBe(true);
    expect(detectMedicalIntent('Huyết áp 160/100 có nguy hiểm không?')).toBe(true);
    expect(detectMedicalIntent('Viết hàm sort mảng TypeScript')).toBe(false);
    expect(extractClinicalEntities('Uống Ultracet giảm đau').medications[0]?.id).toBe('paracetamol');
  });

  it('26. Builds distinct patient vs clinician GraphRAG context prompts with PII proxy summary', () => {
    const raw = 'Bệnh nhân: Lê Văn A | SĐT: 0909123456 | Warfarin + Aspirin';
    const masked = maskMedicalPii(raw);
    const patientCtx = buildMedicalContextPrompt(masked.maskedText, masked, 'patient');
    const clinicianCtx = buildMedicalContextPrompt(masked.maskedText, masked, 'clinician');

    expect(patientCtx).toContain('CHẾ ĐỘ Y TẾ LÂM SÀNG');
    expect(patientCtx).toContain('Lá chắn ẩn danh cục bộ');
    expect(patientCtx).toContain('Chế độ Người bệnh');
    expect(clinicianCtx).toContain('Chế độ Chuyên gia / Bác sĩ');
    expect(clinicianCtx).toContain('Warfarin');
    expect(clinicianCtx).toContain('ICD-10');
  });

  // 27-30: Minimalist UI & Full App Pipeline Integration Verification
  it('27. Registers AIMode.MEDICAL across types and all 7 UI locales', () => {
    expect(AIMode.MEDICAL).toBe('Medical');
    for (const lang of Object.values(Language)) {
      expect(UI_TRANSLATIONS[lang].modes[AIMode.MEDICAL]).toBeTruthy();
    }
  });

  it('28. Includes dedicated Medical clinical guideline in neuralBridge getSystemPrompt', () => {
    const prompt = getSystemPrompt(AIMode.MEDICAL, Language.VIETNAMESE, '', '', false);
    expect(prompt).toContain('Clinical Copilot');
    expect(prompt).toContain('eGFR/CrCl');
  });

  it('29. Wires PII masking, GraphRAG injection, and clinicalPersona into masterBrainService', () => {
    const brainSrc = readSrc('src/masterBrainService.ts');
    expect(brainSrc).toContain('maskMedicalPii');
    expect(brainSrc).toContain('buildMedicalContextPrompt');
    expect(brainSrc).toContain('clinicalPersona: ClinicalPersonaMode');
    expect(brainSrc).toContain('mode === AIMode.MEDICAL || detectMedicalIntent');
  });

  it('30. Keeps App.tsx and MedicalWorkspaceModal minimalist without header clutter outside Medical mode', () => {
    const appSrc = readSrc('src/App.tsx');
    const modalSrc = readSrc('src/components/MedicalWorkspaceModal.tsx');

    expect(appSrc).toContain("defaultAIMode === AIMode.MEDICAL &&");
    expect(appSrc).toContain('MedicalWorkspaceModal');
    expect(appSrc).toContain('handleSend(promptText, AIMode.MEDICAL)');
    // Confirm minimalist styling: no heavy backdrop-blur or removed Graph Lab / LiveClock regressions
    expect(appSrc).not.toContain('LiveClock');
    expect(appSrc).not.toContain('GraphVisualizerModal');
    expect(modalSrc).not.toContain('backdrop-blur');
  });
});
