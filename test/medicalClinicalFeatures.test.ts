import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeClinicalText,
  buildClinicalHandoverDocument,
  buildMedicalContextPrompt,
  computeClearanceDosageComparison,
  computeClinicalMetrics,
  crossCheckDosagesAndAllergies,
  detectMedicalIntent,
  extractAllergiesFromText,
  extractPrescribedDosages,
  getAdjustedDailyLimitMg,
  maskMedicalPii,
  MEDICATION_NODES,
  summarizeElectronicMedicalRecord,
} from '../src/lib/medicalEngine';

const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('EMR Summary, Allergy/Dosage Cross-Check, Recharts Clearance & Handover Export (30 Tests)', () => {
  // 1-6: Allergy Extraction & Cross-Reactivity Filter
  it('1. Extracts explicit and inline Vietnamese/English allergies cleanly', () => {
    const res = extractAllergiesFromText('Tiền sử dị ứng: Penicillin, Aspirin. Khám nội.', ['Sulfa']);
    expect(res).toEqual(['Sulfa', 'Penicillin', 'Aspirin']);
  });

  it('2. Ignores negative allergy assertions such as Không or NKDA', () => {
    expect(extractAllergiesFromText('Tiền sử dị ứng: Không', ['NKDA', 'Chưa ghi nhận'])).toEqual([]);
  });

  it('3. Flags direct Penicillin allergy on Amoxicillin/Augmentin as critical', () => {
    const res = crossCheckDosagesAndAllergies('Đơn thuốc: Augmentin 1000mg x 2', {
      allergies: ['Penicillin'],
    });
    const alert = res.allergyAlerts.find((a) => a.matchedMedication.includes('Amoxicillin'));
    expect(alert?.matchType).toBe('direct');
    expect(alert?.severity).toBe('critical');
    expect(alert?.citation).toContain('AAAAI');
  });

  it('4. Flags Beta-lactam cross-reactivity on Cefuroxime when allergic to Penicillin', () => {
    const res = crossCheckDosagesAndAllergies('Bệnh nhân dị ứng: Penicillin. Kê Cefuroxime 500mg x 2.', {});
    const cross = res.allergyAlerts.find((a) => a.matchedMedication.includes('Cefuroxime'));
    expect(cross?.matchType).toBe('cross_reactive');
    expect(cross?.severity).toBe('major');
    expect(cross?.mechanism).toContain('Beta-lactam');
  });

  it('5. Flags NSAID class hypersensitivity across Aspirin, Ibuprofen, and Diclofenac', () => {
    const res = crossCheckDosagesAndAllergies('Dị ứng: Aspirin. Đang kê Ibuprofen 400mg và Diclofenac 50mg.', {});
    expect(res.allergyAlerts.length).toBeGreaterThanOrEqual(2);
    expect(res.allergyAlerts.every((a) => a.matchType === 'direct' && a.severity === 'critical')).toBe(true);
  });

  it('6. Distinguishes Sulfonamide antibiotic direct allergy vs Furosemide non-arylamine caution', () => {
    const res = crossCheckDosagesAndAllergies('Đơn: Bactrim 960mg và Furosemide 40mg', {
      allergies: ['Sulfonamide'],
    });
    const direct = res.allergyAlerts.find((a) => a.matchedMedication.includes('Cotrimoxazole'));
    const cross = res.allergyAlerts.find((a) => a.matchedMedication.includes('Furosemide'));
    expect(direct?.matchType).toBe('direct');
    expect(direct?.severity).toBe('critical');
    expect(cross?.matchType).toBe('cross_reactive');
    expect(cross?.severity).toBe('moderate');
  });

  // 7-14: Dosage Parsing & Cross-Verification Filter (Kidney & Liver Clearance)
  it('7. Parses single doses, g-to-mg conversion, and daily frequency multipliers accurately', () => {
    const doses = extractPrescribedDosages('Paracetamol 500mg x 4 lần/ngày, Amoxicillin 1g x 3, Metformin 850mg/ngày');
    expect(doses.get('paracetamol')?.dailyMg).toBe(2000);
    expect(doses.get('amoxicillin')?.dailyMg).toBe(3000);
    expect(doses.get('metformin')?.dailyMg).toBe(850);
  });

  it('8. Marks standard compliant doses as pass when kidney/liver function is normal', () => {
    const res = crossCheckDosagesAndAllergies('Paracetamol 500mg x 4 lần/ngày, Ibuprofen 400mg x 3', {
      egfr: 92,
      hepaticStatus: 'normal',
      weightKg: 70,
    });
    expect(res.dosageChecks.every((d) => d.status === 'pass')).toBe(true);
  });

  it('9. Flags exceeds_limit when Paracetamol exceeds 4000 mg/day standard ceiling', () => {
    const res = crossCheckDosagesAndAllergies('Paracetamol 1000mg x 5 lần/ngày', {
      egfr: 90,
      hepaticStatus: 'normal',
    });
    const check = res.dosageChecks.find((d) => d.id === 'dose-paracetamol');
    expect(check?.status).toBe('exceeds_limit');
    expect(check?.prescribedDailyMg).toBe(5000);
    expect(check?.standardMaxDailyMg).toBe(4000);
  });

  it('10. Flags adjust_needed when Paracetamol stays under 4000mg but exceeds Child-Pugh B ceiling (2000mg)', () => {
    const res = crossCheckDosagesAndAllergies('Paracetamol 1000mg x 3 lần/ngày', {
      egfr: 85,
      hepaticStatus: 'child_b',
    });
    const check = res.dosageChecks.find((d) => d.id === 'dose-paracetamol');
    expect(check?.status).toBe('adjust_needed');
    expect(check?.adjustedMaxDailyMg).toBe(2000);
  });

  it('11. Adjusts Paracetamol max daily limit proportionally for low body weight (< 67 kg)', () => {
    const para = MEDICATION_NODES.find((m) => m.id === 'paracetamol')!;
    expect(getAdjustedDailyLimitMg(para, 95, 'normal', 40)).toBe(2400);
  });

  it('12. Reduces Metformin ceiling at eGFR 30-59 and marks contraindicated (0 mg) at eGFR < 30', () => {
    const resMod = crossCheckDosagesAndAllergies('Metformin 850mg x 2', { egfr: 42 });
    const checkMod = resMod.dosageChecks.find((d) => d.id === 'dose-metformin');
    expect(checkMod?.adjustedMaxDailyMg).toBe(1000);
    expect(checkMod?.status).toBe('adjust_needed');

    const resSev = crossCheckDosagesAndAllergies('Metformin 850mg x 2', { egfr: 24 });
    const checkSev = resSev.dosageChecks.find((d) => d.id === 'dose-metformin');
    expect(checkSev?.adjustedMaxDailyMg).toBe(0);
    expect(checkSev?.status).toBe('contraindicated');
  });

  it('13. Marks Ibuprofen and Diclofenac contraindicated (0 mg) in Child-Pugh C or eGFR < 30', () => {
    const res = crossCheckDosagesAndAllergies('Ibuprofen 400mg x 2, Diclofenac 50mg x 2', {
      egfr: 75,
      hepaticStatus: 'child_c',
    });
    expect(res.dosageChecks).toHaveLength(2);
    expect(res.dosageChecks.every((d) => d.status === 'contraindicated' && d.adjustedMaxDailyMg === 0)).toBe(true);
  });

  it('14. Infers renal and hepatic impairment thresholds directly from EMR narrative text when omitted', () => {
    const res = crossCheckDosagesAndAllergies('Bệnh nhân xơ gan Child-Pugh B, suy thận eGFR: 45. Kê Ciprofloxacin 750mg x 2.');
    const cipro = res.dosageChecks.find((d) => d.id === 'dose-ciprofloxacin');
    expect(cipro?.adjustedMaxDailyMg).toBe(1000);
    expect(cipro?.status).toBe('adjust_needed');
  });

  // 15-19: Recharts Clearance Dosage Comparison Builder
  it('15. Builds structured Recharts clearance comparison rows with reference drugs when EMR text is empty', () => {
    const data = computeClearanceDosageComparison({ rawText: '', egfr: 90, hepaticStatus: 'normal' });
    expect(data.length).toBeGreaterThanOrEqual(5);
    expect(data[0].standardPct).toBe(100);
    expect(data[0].adjustedPct).toBeLessThanOrEqual(100);
  });

  it('16. Reflects renal impairment reductions visibly in adjustedLimitMg and adjustedPct', () => {
    const normal = computeClearanceDosageComparison({ egfr: 95, hepaticStatus: 'normal' });
    const impaired = computeClearanceDosageComparison({ egfr: 25, hepaticStatus: 'normal' });
    const metNorm = normal.find((d) => d.id === 'metformin')!;
    const metImp = impaired.find((d) => d.id === 'metformin')!;
    expect(metNorm.adjustedLimitMg).toBe(2550);
    expect(metImp.adjustedLimitMg).toBe(0);
    expect(metImp.adjustedPct).toBe(0);
  });

  it('17. Reflects hepatic Child-Pugh C reductions visibly in adjustedLimitMg', () => {
    const rows = computeClearanceDosageComparison({
      rawText: 'Paracetamol 1000mg x 3',
      egfr: 85,
      hepaticStatus: 'child_c',
    });
    const para = rows.find((d) => d.id === 'paracetamol')!;
    expect(para.standardLimitMg).toBe(4000);
    expect(para.adjustedLimitMg).toBe(1500);
    expect(para.prescribedMg).toBe(3000);
  });

  it('18. Preserves clearanceNote labels for chart tooltips', () => {
    const rows = computeClearanceDosageComparison({ egfr: 44, hepaticStatus: 'child_b' });
    expect(rows[0].clearanceNote).toContain('eGFR 30-59');
    expect(rows[0].clearanceNote).toContain('CHILD-B');
  });

  it('19. Ensures adjustedLimitMg never exceeds standardLimitMg across all database drugs', () => {
    const rows = computeClearanceDosageComparison({
      rawText: 'Amoxicillin 500mg, Ciprofloxacin 500mg, Ibuprofen 400mg, Metformin 500mg',
      egfr: 40,
      hepaticStatus: 'child_a',
    });
    for (const r of rows) {
      expect(r.adjustedLimitMg).toBeLessThanOrEqual(r.standardLimitMg);
      expect(r.adjustedLimitMg).toBeGreaterThanOrEqual(0);
    }
  });

  // 20-24: Electronic Medical Record (EMR) Summarization
  it('20. Summarizes patient diagnoses, vitals/labs, and medication regimen from EMR text', () => {
    const emr = summarizeElectronicMedicalRecord(
      'Bệnh nhân: Lê Minh | 65 tuổi | Nam | Đái tháo đường, Tăng huyết áp, suy thận. Huyết áp: 156/94 mmHg | HbA1c: 8.7% | eGFR: 42. Thuốc: Metformin 850mg x 2, Losartan 50mg.'
    );
    expect(emr.patientContext).toContain('65 tuổi');
    expect(emr.chiefDiagnoses).toContain('Đái tháo đường');
    expect(emr.chiefDiagnoses).toContain('Tăng huyết áp');
    expect(emr.extractedLabs.some((l) => l.label === 'Huyết áp' && l.flag === 'abnormal')).toBe(true);
    expect(emr.extractedLabs.some((l) => l.label === 'HbA1c' && l.value === '8.7%')).toBe(true);
    expect(emr.medicationRegimen.length).toBe(2);
  });

  it('21. Flags critical platelet count and high BP in extracted EMR labs', () => {
    const emr = summarizeElectronicMedicalRecord(
      'Sốt xuất huyết, tiểu cầu: 42 G/L, huyết áp: 185/122 mmHg.'
    );
    const plt = emr.extractedLabs.find((l) => l.label === 'Tiểu cầu');
    const bp = emr.extractedLabs.find((l) => l.label === 'Huyết áp');
    expect(plt?.flag).toBe('critical');
    expect(bp?.flag).toBe('critical');
  });

  it('22. Aggregates redFlags cleanly from interactions, allergies, contraindications, and overdose', () => {
    const emr = summarizeElectronicMedicalRecord(
      'Sốt xuất huyết, tiểu cầu 45. Dị ứng: Penicillin. Thuốc: Amoxicillin 1000mg x 2, Aspirin 81mg, Paracetamol 1000mg x 5.'
    );
    expect(emr.redFlags.some((r) => r.includes('Dị ứng'))).toBe(true);
    expect(emr.redFlags.some((r) => r.includes('Chống chỉ định'))).toBe(true);
    expect(emr.redFlags.some((r) => r.includes('Liều lượng'))).toBe(true);
  });

  it('23. Collects deduplicated standard clinical citations in EMR summary', () => {
    const emr = summarizeElectronicMedicalRecord('Clopidogrel 75mg, Omeprazole 20mg, Warfarin 2mg, Ibuprofen 400mg.');
    expect(emr.citations.length).toBeGreaterThanOrEqual(3);
    expect(new Set(emr.citations).size).toBe(emr.citations.length);
  });

  it('24. Strips/masks PII before exposing patient context inside EMR summary prompt', () => {
    const raw = 'Bệnh nhân: Phạm Văn Hùng | CCCD: 079201001122 | BHYT: DN4791234567890 | Metformin 850mg x 2';
    const masked = maskMedicalPii(raw);
    const prompt = buildMedicalContextPrompt(masked.maskedText, masked, 'clinician');
    expect(prompt).not.toContain('Phạm Văn Hùng');
    expect(prompt).not.toContain('079201001122');
    expect(prompt).toContain('Tóm tắt bệnh án điện tử (EMR)');
  });

  // 25-27: Structured Clinical Handover Document Export (PDF / DOCX)
  it('25. Generates complete Markdown clinical handover document with all 5 clinical sections', () => {
    const raw = 'Bệnh nhân: Trần An | 58 tuổi | Nam | Dị ứng: Penicillin. Thuốc: Cefuroxime 500mg x 2, Metformin 850mg x 2.';
    const metrics = computeClinicalMetrics({ ageYears: 58, sex: 'male', weightKg: 65, heightCm: 168, creatinineMgDl: 1.9, sbpMmHg: 146, dbpMmHg: 90 });
    const maskedPii = maskMedicalPii(raw);
    const analysis = analyzeClinicalText(maskedPii.maskedText, metrics.egfrCkdEpi2021);
    const cross = crossCheckDosagesAndAllergies(maskedPii.maskedText, { egfr: metrics.egfrCkdEpi2021, hepaticStatus: 'normal' });
    const emrSummary = summarizeElectronicMedicalRecord(raw, { metrics, hepaticStatus: 'normal' });
    const clearanceComparison = computeClearanceDosageComparison({ rawText: raw, egfr: metrics.egfrCkdEpi2021, hepaticStatus: 'normal' });

    const doc = buildClinicalHandoverDocument({
      rawText: raw,
      persona: 'clinician',
      metrics,
      hepaticStatus: 'normal',
      analysis,
      allergyAlerts: cross.allergyAlerts,
      dosageChecks: cross.dosageChecks,
      clearanceComparison,
      emrSummary,
      maskedPii,
    });

    expect(doc.filenameBase).toMatch(/^Clinical_Handover_\d{4}-\d{2}-\d{2}$/);
    expect(doc.markdown).toContain('## 1. Tóm tắt Bệnh án Điện tử (EMR Summary)');
    expect(doc.markdown).toContain('## 2. Màng lọc Dị ứng & Phản ứng chéo');
    expect(doc.markdown).toContain('## 3. Tương tác thuốc & Chống chỉ định');
    expect(doc.markdown).toContain('## 4. Kiểm chứng chéo Liều lượng theo Độ thanh thải Thận/Gan');
    expect(doc.markdown).toContain('## 5. Tài liệu tham khảo & Lưu ý bàn giao');
    expect(doc.markdown).not.toContain('Trần An');
  });

  it('26. Formats handover medication and clearance comparison Markdown tables properly for DOCX/PDF converters', () => {
    const raw = 'Metformin 1000mg x 2, Paracetamol 500mg x 4';
    const metrics = computeClinicalMetrics({ ageYears: 65, sex: 'female', creatinineMgDl: 1.4, weightKg: 54, heightCm: 158 });
    const maskedPii = maskMedicalPii(raw);
    const analysis = analyzeClinicalText(maskedPii.maskedText, metrics.egfrCkdEpi2021);
    const cross = crossCheckDosagesAndAllergies(maskedPii.maskedText, { egfr: metrics.egfrCkdEpi2021 });
    const emrSummary = summarizeElectronicMedicalRecord(raw, { metrics });
    const clearanceComparison = computeClearanceDosageComparison({ rawText: raw, egfr: metrics.egfrCkdEpi2021 });

    const doc = buildClinicalHandoverDocument({
      rawText: raw,
      persona: 'patient',
      metrics,
      hepaticStatus: 'normal',
      analysis,
      allergyAlerts: cross.allergyAlerts,
      dosageChecks: cross.dosageChecks,
      clearanceComparison,
      emrSummary,
      maskedPii,
    });

    expect(doc.markdown).toContain('| Thuốc | Liều kê (mg/ngày) | Trần chuẩn (mg/ngày) | Trần hiệu chỉnh (mg/ngày) | Trạng thái |');
    expect(doc.markdown).toContain('| Metformin | 2000 | 2550 |');
  });

  it('27. Detects clinical/EMR/allergy keywords in detectMedicalIntent', () => {
    expect(detectMedicalIntent('Tóm tắt bệnh án điện tử và kiểm tra dị ứng thuốc')).toBe(true);
    expect(detectMedicalIntent('Kiểm tra liều lượng cho bệnh nhân suy gan Child-Pugh B')).toBe(true);
    expect(detectMedicalIntent('Hồ sơ bàn giao lâm sàng')).toBe(true);
  });

  // 28-30: UI & Chat Pipeline Wiring Verification (Minimalist GUI checks)
  it('28. Renders structured Recharts BarChart and kidney/liver clearance controls in MedicalWorkspaceModal', () => {
    const modalSrc = readSrc('src/components/MedicalWorkspaceModal.tsx');
    expect(modalSrc).toContain("from 'recharts'");
    expect(modalSrc).toContain('<BarChart');
    expect(modalSrc).toContain('<ResponsiveContainer');
    expect(modalSrc).toContain('HepaticImpairmentStage');
    expect(modalSrc).toContain('child_b');
    expect(modalSrc).toContain('child_c');
  });

  it('29. Wires PDF and DOCX clinical handover export buttons cleanly without window.alert', () => {
    const modalSrc = readSrc('src/components/MedicalWorkspaceModal.tsx');
    expect(modalSrc).toContain('downloadPdf');
    expect(modalSrc).toContain('downloadDocx');
    expect(modalSrc).toContain('Xuất bàn giao PDF');
    expect(modalSrc).toContain('Xuất bàn giao DOCX');
    expect(modalSrc).not.toContain('window.alert');
    expect(modalSrc).not.toContain('window.open');
    expect(modalSrc).not.toContain('backdrop-blur');
  });

  it('30. Passes masked medical text into buildMedicalContextPrompt inside masterBrainService', () => {
    const brainSrc = readSrc('src/masterBrainService.ts');
    expect(brainSrc).toContain('buildMedicalContextPrompt(maskedMedical.maskedText, maskedMedical, clinicalPersona)');
  });
});
