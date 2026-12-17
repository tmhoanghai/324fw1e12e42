export type ClinicalPersonaMode = 'patient' | 'clinician';
export type InteractionSeverity = 'critical' | 'major' | 'moderate';
export type ConfidenceLabel = 'Cao' | 'Trung bình' | 'Cần bác sĩ xác nhận';
export type HepaticImpairmentStage = 'normal' | 'child_a' | 'child_b' | 'child_c';

export interface MaskedPiiResult {
  maskedText: string;
  tokenMap: Record<string, string>;
  maskedCount: number;
  detectedTypes: string[];
}

export interface MedicationNode {
  id: string;
  genericName: string;
  aliases: string[];
  pharmacologicClass: string;
  pathways: string[];
  maxDailyDoseMg?: number;
  renalCautionEgfr?: number;
  renalAdjustedLimit?: {
    mildModEgfr30_59: number;
    severeEgfrLt30: number;
  };
  hepaticAdjustedLimit?: {
    childA: number;
    childB: number;
    childC: number;
  };
  allergyClass?: string;
  citation: string;
}

export interface AllergyAlertFinding {
  id: string;
  allergenInput: string;
  matchedMedication: string;
  matchType: 'direct' | 'cross_reactive';
  severity: InteractionSeverity;
  mechanism: string;
  recommendation: string;
  citation: string;
}

export interface DosageCrossCheckFinding {
  id: string;
  medication: string;
  prescribedSingleMg?: number;
  frequencyPerDay?: number;
  prescribedDailyMg: number;
  standardMaxDailyMg: number;
  adjustedMaxDailyMg: number;
  status: 'pass' | 'adjust_needed' | 'exceeds_limit' | 'contraindicated';
  reason: string;
  recommendation: string;
  citation: string;
}

export interface DosageClearanceDatum {
  id: string;
  drug: string;
  standardLimitMg: number;
  adjustedLimitMg: number;
  prescribedMg?: number;
  standardPct: number;
  adjustedPct: number;
  prescribedPct?: number;
  clearanceNote: string;
  citation: string;
}

export interface EmrLabValue {
  label: string;
  value: string;
  unit?: string;
  flag: 'normal' | 'abnormal' | 'critical';
}

export interface EmrSummary {
  patientContext: string;
  chiefDiagnoses: string[];
  extractedLabs: EmrLabValue[];
  medicationRegimen: Array<{
    medicationId: string;
    medication: string;
    doseSummary: string;
    pharmacologicClass: string;
    citation: string;
  }>;
  redFlags: string[];
  citations: string[];
}

export interface ClinicalHandoverDocument {
  title: string;
  filenameBase: string;
  markdown: string;
}

export interface DrugInteractionFinding {
  id: string;
  pair: [string, string];
  severity: InteractionSeverity;
  mechanism: string;
  multiHopPath: string;
  recommendation: string;
  citation: string;
  confidence: ConfidenceLabel;
}

export interface ConditionContraindicationFinding {
  id: string;
  medication: string;
  condition: string;
  severity: InteractionSeverity;
  multiHopPath: string;
  recommendation: string;
  citation: string;
  confidence: ConfidenceLabel;
}

export interface DuplicateTherapyFinding {
  id: string;
  medications: string[];
  sharedEntity: string;
  severity: InteractionSeverity;
  recommendation: string;
  citation: string;
}

export interface ClinicalAnalysisResult {
  detectedMedications: MedicationNode[];
  detectedConditions: string[];
  interactions: DrugInteractionFinding[];
  contraindications: ConditionContraindicationFinding[];
  duplicateTherapies: DuplicateTherapyFinding[];
  highestSeverity: InteractionSeverity | 'none';
  graphNodesCount: number;
  graphEdgesCount: number;
}

export interface ClinicalMetricsInput {
  ageYears?: number;
  sex?: 'male' | 'female';
  weightKg?: number;
  heightCm?: number;
  creatinineMgDl?: number;
  sbpMmHg?: number;
  dbpMmHg?: number;
}

export interface ClinicalMetricsResult {
  bmi?: number;
  bmiAsiaClass?: string;
  bmiWhoClass?: string;
  mapMmHg?: number;
  bpStage?: string;
  egfrCkdEpi2021?: number;
  ckdStage?: string;
  crclCockcroftGault?: number;
  renalDoseAlert?: string;
  paracetamolSingleMg?: [number, number];
  paracetamolMaxDailyMg?: number;
}

export interface HealthWhatIfInput {
  baselineSbp: number;
  baselineDbp: number;
  baselineGlucoseMmol: number;
  missedDoseDays: number;
  ambientTempDeltaC: number;
  sodiumLevel: 'low' | 'normal' | 'high';
  hydrationLevel: 'adequate' | 'low';
  days?: number;
}

export interface HealthWhatIfDayPoint {
  day: number;
  sbp: number;
  dbp: number;
  glucoseMmol: number;
  riskScore: number;
}

export interface HealthWhatIfResult {
  series: HealthWhatIfDayPoint[];
  peakSbp: number;
  peakGlucoseMmol: number;
  minGlucoseMmol: number;
  riskLevel: 'low' | 'moderate' | 'high' | 'critical';
  alerts: string[];
  patientSummary: string;
  clinicianSummary: string;
}

// ---------------------------------------------------------------------------
// 1. Local Privacy Proxy (Universal PII & Medical Confidentiality Masking)
// ---------------------------------------------------------------------------

export function maskMedicalPii(rawText: string): MaskedPiiResult {
  const input = String(rawText || '');
  if (!input.trim()) {
    return { maskedText: input, tokenMap: {}, maskedCount: 0, detectedTypes: [] };
  }

  let masked = input;
  const tokenMap: Record<string, string> = {};
  const detectedTypes = new Set<string>();
  const counters: Record<string, number> = {};

  const assignToken = (prefix: string, original: string, typeLabel: string): string => {
    const cleanOrig = original.trim();
    if (!cleanOrig) return original;
    for (const [existingToken, existingValue] of Object.entries(tokenMap)) {
      if (existingValue === cleanOrig && existingToken.startsWith(`[${prefix}_`)) {
        detectedTypes.add(typeLabel);
        return existingToken;
      }
    }
    counters[prefix] = (counters[prefix] || 0) + 1;
    const token = `[${prefix}_${counters[prefix]}]`;
    tokenMap[token] = cleanOrig;
    detectedTypes.add(typeLabel);
    return token;
  };

  // Email addresses
  masked = masked.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, (m) =>
    assignToken('EMAIL', m, 'Email')
  );

  // Health Insurance ID (BHYT: 2 letters + 13 digits, or labeled 10-15 chars)
  masked = masked.replace(
    /((?:bảo\s*hiểm\s*y\s*tế|bhyt|mã\s*thẻ\s*bhyt|insurance\s*(?:id|no)?)\s*[:#-]?\s*)([A-Z]{2}\d{13}|\d{10,15})\b/gi,
    (_full, label: string, val: string) => `${label}${assignToken('BHYT', val, 'BHYT')}`
  );
  masked = masked.replace(/\b[A-Z]{2}\d{13}\b/g, (m) => assignToken('BHYT', m, 'BHYT'));

  // Vietnamese Citizen ID (CCCD / CMND: 9 or 12 digits when labeled or standalone 12-digit with 0 prefix)
  masked = masked.replace(
    /((?:cccd|cmnd|căn\s*cước(?:\s*công\s*dân)?|số\s*định\s*danh|national\s*id)\s*[:#-]?\s*)(\d{9}|\d{12})\b/gi,
    (_full, label: string, val: string) => `${label}${assignToken('CCCD', val, 'CCCD/CMND')}`
  );

  // Medical Record IDs (Mã BA / Hồ sơ / MRN)
  masked = masked.replace(
    /((?:mã\s*(?:bệnh\s*án|ba|hồ\s*sơ|bn)|mrn|patient\s*id)\s*[:#-]?\s*)([A-Z0-9-]{4,20})\b/gi,
    (_full, label: string, val: string) => `${label}${assignToken('MA_HO_SO', val, 'Mã hồ sơ')}`
  );

  // Vietnamese phone numbers & international +84 phones
  masked = masked.replace(/(?<!\d)(?:\+84|0)(?:3|5|7|8|9)\d{8}(?!\d)/g, (m) =>
    assignToken('SDT', m, 'Số điện thoại')
  );

  // Labeled Patient Full Name (Bệnh nhân / Họ tên / Patient / BN)
  masked = masked.replace(
    /((?:họ\s*(?:và\s*)?tên(?:\s*bệnh\s*nhân)?|bệnh\s*nhân|tên\s*bn|bn|patient(?:\s*name)?)\s*[:#-]\s*)([^\n,;()|]{2,48})/gi,
    (_full, label: string, val: string) => {
      const trailingMatch = val.match(/\s+$/);
      const trailing = trailingMatch ? trailingMatch[0] : '';
      const cleanedVal = val.trim();
      if (!cleanedVal || /^\[[A-Z_]+_\d+\]$/.test(cleanedVal)) return _full;
      return `${label}${assignToken('BENH_NHAN', cleanedVal, 'Họ tên bệnh nhân')}${trailing}`;
    }
  );

  // Labeled Street Address (Địa chỉ / Address)
  masked = masked.replace(
    /((?:địa\s*chỉ|nơi\s*(?:ở|cư\s*trú)|address)\s*[:#-]\s*)([^\n;|]{4,96})/gi,
    (_full, label: string, val: string) => {
      const trailingMatch = val.match(/\s+$/);
      const trailing = trailingMatch ? trailingMatch[0] : '';
      const cleanedVal = val.trim();
      if (!cleanedVal || /^\[[A-Z_]+_\d+\]$/.test(cleanedVal)) return _full;
      return `${label}${assignToken('DIA_CHI', cleanedVal, 'Địa chỉ')}${trailing}`;
    }
  );

  return {
    maskedText: masked,
    tokenMap,
    maskedCount: Object.keys(tokenMap).length,
    detectedTypes: Array.from(detectedTypes),
  };
}

export function unmaskMedicalPii(text: string, tokenMap: Record<string, string>): string {
  let out = String(text || '');
  if (!out || !tokenMap || Object.keys(tokenMap).length === 0) return out;
  for (const [token, original] of Object.entries(tokenMap)) {
    out = out.split(token).join(original);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Clinical Knowledge Graph (Multi-Hop Drug-Interaction & Contraindication)
// ---------------------------------------------------------------------------

export const MEDICATION_NODES: MedicationNode[] = [
  {
    id: 'paracetamol',
    genericName: 'Paracetamol (Acetaminophen)',
    aliases: ['paracetamol', 'acetaminophen', 'panadol', 'efferalgan', 'hapacol', 'tylenol', 'ultracet'],
    pharmacologicClass: 'Analgesic / Antipyretic',
    pathways: ['Hepatic UGT1A1', 'CYP2E1 (NAPQI)'],
    maxDailyDoseMg: 4000,
    renalAdjustedLimit: { mildModEgfr30_59: 4000, severeEgfrLt30: 3000 },
    hepaticAdjustedLimit: { childA: 3000, childB: 2000, childC: 1500 },
    allergyClass: 'paracetamol',
    citation: 'Dược thư Quốc gia Việt Nam (Ấn bản 3) & FDA Acetaminophen Monograph',
  },
  {
    id: 'ibuprofen',
    genericName: 'Ibuprofen',
    aliases: ['ibuprofen', 'brufen', 'advil', 'motrin', 'gofen'],
    pharmacologicClass: 'NSAID (Non-selective COX inhibitor)',
    pathways: ['COX-1', 'COX-2', 'Renal prostaglandin'],
    maxDailyDoseMg: 2400,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 1200, severeEgfrLt30: 0 },
    hepaticAdjustedLimit: { childA: 1800, childB: 800, childC: 0 },
    allergyClass: 'nsaid',
    citation: 'Dược thư Quốc gia Việt Nam & KDIGO NSAID Safety Guideline',
  },
  {
    id: 'diclofenac',
    genericName: 'Diclofenac',
    aliases: ['diclofenac', 'voltaren', 'cataflam'],
    pharmacologicClass: 'NSAID (Non-selective COX inhibitor)',
    pathways: ['COX-1', 'COX-2', 'CYP2C9', 'Renal prostaglandin'],
    maxDailyDoseMg: 150,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 75, severeEgfrLt30: 0 },
    hepaticAdjustedLimit: { childA: 100, childB: 50, childC: 0 },
    allergyClass: 'nsaid',
    citation: 'Dược thư Quốc gia Việt Nam & EMA Cardiovascular/GI Advisory',
  },
  {
    id: 'aspirin',
    genericName: 'Aspirin (Acid acetylsalicylic)',
    aliases: ['aspirin', 'acid acetylsalicylic', 'aspirin 81', 'cardiprin'],
    pharmacologicClass: 'NSAID / Irreversible Antiplatelet',
    pathways: ['COX-1 (irreversible platelet)', 'COX-2'],
    maxDailyDoseMg: 4000,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 325, severeEgfrLt30: 0 },
    hepaticAdjustedLimit: { childA: 325, childB: 100, childC: 0 },
    allergyClass: 'nsaid',
    citation: 'Bộ Y tế VN - Hướng dẫn xử trí Sốt xuất huyết & ACC/AHA Antiplatelet Guideline',
  },
  {
    id: 'warfarin',
    genericName: 'Warfarin',
    aliases: ['warfarin', 'coumadin', 'sintrom', 'acenocoumarol'],
    pharmacologicClass: 'Vitamin K Antagonist Anticoagulant',
    pathways: ['VKORC1', 'CYP2C9', 'CYP3A4'],
    maxDailyDoseMg: 10,
    renalAdjustedLimit: { mildModEgfr30_59: 10, severeEgfrLt30: 7.5 },
    hepaticAdjustedLimit: { childA: 7.5, childB: 5, childC: 0 },
    citation: 'Dược thư Quốc gia Việt Nam & CHEST Antithrombotic Guidelines',
  },
  {
    id: 'clopidogrel',
    genericName: 'Clopidogrel',
    aliases: ['clopidogrel', 'plavix'],
    pharmacologicClass: 'P2Y12 Antiplatelet Prodrug',
    pathways: ['CYP2C19 (bioactivation)', 'P2Y12 receptor'],
    maxDailyDoseMg: 75,
    renalAdjustedLimit: { mildModEgfr30_59: 75, severeEgfrLt30: 75 },
    hepaticAdjustedLimit: { childA: 75, childB: 75, childC: 0 },
    citation: 'FDA Clopidogrel Boxed Warning (CYP2C19) & ESC DAPT Guidelines',
  },
  {
    id: 'omeprazole',
    genericName: 'Omeprazole / Esomeprazole',
    aliases: ['omeprazole', 'omeprazol', 'losec', 'esomeprazole', 'nexium'],
    pharmacologicClass: 'Proton Pump Inhibitor (PPI)',
    pathways: ['H+/K+-ATPase', 'CYP2C19 inhibitor'],
    maxDailyDoseMg: 40,
    renalAdjustedLimit: { mildModEgfr30_59: 40, severeEgfrLt30: 40 },
    hepaticAdjustedLimit: { childA: 20, childB: 20, childC: 20 },
    citation: 'FDA Drug Safety Communication (Omeprazole-Clopidogrel) & Dược thư QGVN',
  },
  {
    id: 'metformin',
    genericName: 'Metformin',
    aliases: ['metformin', 'glucophage', 'glucomet', 'siofor'],
    pharmacologicClass: 'Biguanide Antidiabetic',
    pathways: ['Renal OCT2/MATE excretion', 'Mitochondrial Complex I'],
    maxDailyDoseMg: 2550,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 1000, severeEgfrLt30: 0 },
    hepaticAdjustedLimit: { childA: 2000, childB: 1000, childC: 0 },
    citation: 'Bộ Y tế VN (QĐ Đái tháo đường type 2) & ADA/KDIGO 2024 Standards of Care',
  },
  {
    id: 'clarithromycin',
    genericName: 'Clarithromycin',
    aliases: ['clarithromycin', 'klacid', 'clarithromycine'],
    pharmacologicClass: 'Macrolide Antibiotic',
    pathways: ['CYP3A4 strong inhibitor', 'P-glycoprotein inhibitor', 'QT interval'],
    maxDailyDoseMg: 1000,
    renalAdjustedLimit: { mildModEgfr30_59: 750, severeEgfrLt30: 500 },
    hepaticAdjustedLimit: { childA: 1000, childB: 750, childC: 500 },
    allergyClass: 'macrolide',
    citation: 'Dược thư Quốc gia Việt Nam & FDA Macrolide Interaction Table',
  },
  {
    id: 'simvastatin',
    genericName: 'Simvastatin / Atorvastatin',
    aliases: ['simvastatin', 'zocor', 'atorvastatin', 'lipitor'],
    pharmacologicClass: 'HMG-CoA Reductase Inhibitor (Statin)',
    pathways: ['CYP3A4 metabolism', 'OATP1B1'],
    maxDailyDoseMg: 40,
    renalAdjustedLimit: { mildModEgfr30_59: 40, severeEgfrLt30: 20 },
    hepaticAdjustedLimit: { childA: 20, childB: 0, childC: 0 },
    citation: 'FDA Statin-CYP3A4 Contraindication Label & ACC/AHA Lipid Guideline',
  },
  {
    id: 'nitroglycerin',
    genericName: 'Nitroglycerin / Isosorbide Nitrate',
    aliases: ['nitroglycerin', 'nitromint', 'isosorbide', 'imdur', 'natispray'],
    pharmacologicClass: 'Organic Nitrate Vasodilator',
    pathways: ['Nitric Oxide -> cGMP smooth muscle relaxation'],
    maxDailyDoseMg: 15,
    renalAdjustedLimit: { mildModEgfr30_59: 15, severeEgfrLt30: 15 },
    hepaticAdjustedLimit: { childA: 15, childB: 10, childC: 10 },
    citation: 'ESC Chronic Coronary Syndromes Guideline & FDA Nitrate Contraindications',
  },
  {
    id: 'sildenafil',
    genericName: 'Sildenafil / Tadalafil',
    aliases: ['sildenafil', 'viagra', 'tadalafil', 'cialis', 'vardenafil'],
    pharmacologicClass: 'PDE5 Inhibitor',
    pathways: ['PDE5 inhibition (amplifies cGMP)', 'CYP3A4'],
    maxDailyDoseMg: 100,
    renalAdjustedLimit: { mildModEgfr30_59: 100, severeEgfrLt30: 25 },
    hepaticAdjustedLimit: { childA: 50, childB: 25, childC: 25 },
    citation: 'FDA PDE5-Nitrate Contraindication & AHA Cardiovascular Advisory',
  },
  {
    id: 'tramadol',
    genericName: 'Tramadol',
    aliases: ['tramadol', 'ultram', 'zydol'],
    pharmacologicClass: 'Opioid Analgesic + SNRI activity',
    pathways: ['Mu-opioid', 'Serotonin/NE reuptake inhibition', 'CYP2D6'],
    maxDailyDoseMg: 400,
    renalAdjustedLimit: { mildModEgfr30_59: 200, severeEgfrLt30: 100 },
    hepaticAdjustedLimit: { childA: 200, childB: 100, childC: 50 },
    allergyClass: 'opioid',
    citation: 'FDA Serotonin Syndrome Warning & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'sertraline',
    genericName: 'Sertraline / Fluoxetine (SSRI)',
    aliases: ['sertraline', 'zoloft', 'fluoxetine', 'prozac', 'escitalopram', 'lexapro'],
    pharmacologicClass: 'Selective Serotonin Reuptake Inhibitor (SSRI)',
    pathways: ['SERT inhibition', 'CYP2D6 / CYP2C19'],
    maxDailyDoseMg: 200,
    renalAdjustedLimit: { mildModEgfr30_59: 200, severeEgfrLt30: 200 },
    hepaticAdjustedLimit: { childA: 100, childB: 50, childC: 50 },
    citation: 'WHO Mental Health Gap Guide & FDA SSRI Serotonin Alert',
  },
  {
    id: 'prednisolone',
    genericName: 'Prednisolone / Methylprednisolone',
    aliases: ['prednisolone', 'prednisone', 'methylprednisolone', 'medrol', 'solumedrol', 'dexamethasone'],
    pharmacologicClass: 'Systemic Corticosteroid',
    pathways: ['Glucocorticoid receptor', 'GI mucosa prostaglandin reduction', 'Hepatic gluconeogenesis'],
    maxDailyDoseMg: 60,
    renalAdjustedLimit: { mildModEgfr30_59: 60, severeEgfrLt30: 60 },
    hepaticAdjustedLimit: { childA: 60, childB: 40, childC: 40 },
    citation: 'Dược thư Quốc gia Việt Nam & ADA Inpatient/Outpatient Steroid Glycemia Guide',
  },
  {
    id: 'losartan',
    genericName: 'Losartan / Enalapril (ARB / ACEi)',
    aliases: ['losartan', 'cozaar', 'valsartan', 'enalapril', 'lisinopril', 'perindopril', 'coversyl', 'captopril'],
    pharmacologicClass: 'RAAS Blocker (ARB / ACE Inhibitor)',
    pathways: ['RAAS Angiotensin II / Aldosterone reduction', 'Efferent arteriole dilation', 'K+ retention'],
    maxDailyDoseMg: 100,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 100, severeEgfrLt30: 50 },
    hepaticAdjustedLimit: { childA: 50, childB: 25, childC: 25 },
    allergyClass: 'raas_angioedema',
    citation: 'Bộ Y tế VN - Phác đồ Tăng huyết áp & ESC/ESH Hypertension Guidelines',
  },
  {
    id: 'spironolactone',
    genericName: 'Spironolactone',
    aliases: ['spironolactone', 'aldactone', 'verospiron'],
    pharmacologicClass: 'Potassium-Sparing Diuretic (MRA)',
    pathways: ['Aldosterone receptor antagonism', 'Renal K+ retention'],
    maxDailyDoseMg: 100,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 50, severeEgfrLt30: 0 },
    hepaticAdjustedLimit: { childA: 100, childB: 100, childC: 50 },
    citation: 'ESC Heart Failure Guidelines & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'ciprofloxacin',
    genericName: 'Ciprofloxacin / Levofloxacin',
    aliases: ['ciprofloxacin', 'levofloxacin', 'cipro', 'tavanic'],
    pharmacologicClass: 'Fluoroquinolone Antibiotic',
    pathways: ['CYP1A2 inhibitor', 'Dysglycemia modulation', 'QT prolongation'],
    maxDailyDoseMg: 1500,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 1000, severeEgfrLt30: 500 },
    hepaticAdjustedLimit: { childA: 1500, childB: 1000, childC: 750 },
    allergyClass: 'fluoroquinolone',
    citation: 'FDA Fluoroquinolone Boxed Warning & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'propranolol',
    genericName: 'Propranolol (Non-selective Beta-Blocker)',
    aliases: ['propranolol', 'inderal'],
    pharmacologicClass: 'Non-selective Beta-1/Beta-2 Blocker',
    pathways: ['Beta-1 cardiac block', 'Beta-2 bronchial smooth muscle constriction'],
    maxDailyDoseMg: 320,
    renalAdjustedLimit: { mildModEgfr30_59: 320, severeEgfrLt30: 240 },
    hepaticAdjustedLimit: { childA: 160, childB: 80, childC: 40 },
    citation: 'GINA Asthma Guidelines & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'amoxicillin',
    genericName: 'Amoxicillin / Augmentin',
    aliases: ['amoxicillin', 'amoxicilin', 'augmentin', 'clavulanate', 'ampicillin', 'penicillin'],
    pharmacologicClass: 'Beta-Lactam Aminopenicillin Antibiotic',
    pathways: ['PBP cell wall inhibition', 'Renal tubular secretion'],
    maxDailyDoseMg: 3000,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 1500, severeEgfrLt30: 500 },
    hepaticAdjustedLimit: { childA: 3000, childB: 2000, childC: 1500 },
    allergyClass: 'penicillin',
    citation: 'Dược thư Quốc gia Việt Nam & Bộ Y tế - Hướng dẫn sử dụng Kháng sinh',
  },
  {
    id: 'cefuroxime',
    genericName: 'Cefuroxime / Ceftriaxone (Cephalosporin)',
    aliases: ['cefuroxime', 'zinnat', 'ceftriaxone', 'rocephin', 'cefixime', 'cephalexin'],
    pharmacologicClass: 'Beta-Lactam Cephalosporin Antibiotic',
    pathways: ['PBP cell wall inhibition', 'Renal excretion'],
    maxDailyDoseMg: 1500,
    renalAdjustedLimit: { mildModEgfr30_59: 1000, severeEgfrLt30: 500 },
    hepaticAdjustedLimit: { childA: 1500, childB: 1500, childC: 1500 },
    allergyClass: 'cephalosporin',
    citation: 'AAAAI Drug Allergy Practice Parameter & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'cotrimoxazole',
    genericName: 'Cotrimoxazole (TMP-SMX)',
    aliases: ['cotrimoxazole', 'bactrim', 'biseptol', 'sulfamethoxazole', 'trimethoprim'],
    pharmacologicClass: 'Sulfonamide / Folate Antagonist Antibiotic',
    pathways: ['DHPS/DHFR inhibition', 'Renal K+ retention', 'Hepatic acetylation'],
    maxDailyDoseMg: 1920,
    renalCautionEgfr: 30,
    renalAdjustedLimit: { mildModEgfr30_59: 960, severeEgfrLt30: 0 },
    hepaticAdjustedLimit: { childA: 1920, childB: 960, childC: 0 },
    allergyClass: 'sulfonamide',
    citation: 'FDA Bactrim Monograph & KDIGO Antimicrobial Renal Dosing Guide',
  },
  {
    id: 'furosemide',
    genericName: 'Furosemide',
    aliases: ['furosemide', 'lasix'],
    pharmacologicClass: 'Loop Diuretic',
    pathways: ['NKCC2 inhibition (Loop of Henle)', 'Non-arylamine sulfonamide'],
    maxDailyDoseMg: 600,
    renalAdjustedLimit: { mildModEgfr30_59: 400, severeEgfrLt30: 240 },
    hepaticAdjustedLimit: { childA: 160, childB: 80, childC: 40 },
    allergyClass: 'sulfonamide_non_arylamine',
    citation: 'ESC Heart Failure & EASL Ascites/Cirrhosis Guidelines',
  },
  {
    id: 'pantoprazole',
    genericName: 'Pantoprazole / Rabeprazole',
    aliases: ['pantoprazole', 'controloc', 'rabeprazole', 'pariet'],
    pharmacologicClass: 'Proton Pump Inhibitor (Low CYP2C19)',
    pathways: ['H+/K+-ATPase (minimal CYP2C19 inhibition)'],
    maxDailyDoseMg: 80,
    renalAdjustedLimit: { mildModEgfr30_59: 80, severeEgfrLt30: 80 },
    hepaticAdjustedLimit: { childA: 40, childB: 20, childC: 20 },
    citation: 'ESC DAPT & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'alcohol',
    genericName: 'Alcohol (Ethanol / Rượu bia)',
    aliases: ['rượu', 'bia', 'alcohol', 'ethanol'],
    pharmacologicClass: 'Lifestyle / Hepatic & CNS Modulator',
    pathways: ['CYP2E1 induction', 'Glutathione depletion', 'CNS depression'],
    citation: 'WHO Global Liver Safety & FDA Acetaminophen-Alcohol Advisory',
  },
];

interface InteractionRule {
  id: string;
  a: string[];
  b: string[];
  severity: InteractionSeverity;
  mechanism: string;
  multiHopPath: string;
  recommendation: string;
  citation: string;
}

const DRUG_INTERACTION_RULES: InteractionRule[] = [
  {
    id: 'nitro-pde5',
    a: ['nitroglycerin'],
    b: ['sildenafil'],
    severity: 'critical',
    mechanism: 'Hiệp đồng giãn mạch qua con đường NO–cGMP gây tụt huyết áp nặng đe dọa tính mạng.',
    multiHopPath: 'Nitroglycerin → giải phóng NO ↑ cGMP → + Sildenafil (ức chế phân hủy cGMP qua PDE5) → tụt huyết áp cấp / trụy mạch',
    recommendation: 'CHỐNG CHỈ ĐỊNH TUYỆT ĐỐI dùng chung trong vòng 24–48 giờ.',
    citation: 'FDA Nitrate-PDE5 Contraindication & AHA/ESC Cardiovascular Guidelines',
  },
  {
    id: 'warfarin-nsaid-aspirin',
    a: ['warfarin'],
    b: ['aspirin', 'ibuprofen', 'diclofenac'],
    severity: 'critical',
    mechanism: 'Phối hợp chống đông + ức chế kết tập tiểu cầu/COX-1 làm tăng mạnh nguy cơ xuất huyết tiêu hóa & xuất huyết nội.',
    multiHopPath: 'Warfarin (giảm yếu tố đông máu II,VII,IX,X) + NSAID/Aspirin (ức chế COX-1, loét niêm mạc) → tăng đột biến nguy cơ xuất huyết nặng',
    recommendation: 'Tránh tự ý phối hợp; nếu bắt buộc có chỉ định chuyên khoa tim mạch cần bảo vệ dạ dày bằng PPI và theo dõi sát INR.',
    citation: 'Dược thư Quốc gia Việt Nam & CHEST Antithrombotic Guidelines',
  },
  {
    id: 'clarithro-statin',
    a: ['clarithromycin'],
    b: ['simvastatin', 'atorvastatin'],
    severity: 'critical',
    mechanism: 'Clarithromycin ức chế mạnh CYP3A4 làm tăng nồng độ statin gấp nhiều lần trong máu.',
    multiHopPath: 'Clarithromycin → ức chế mạnh CYP3A4 → tích tụ Simvastatin/Atorvastatin → tổn thương cơ vân / tiêu cơ vân cấp (rhabdomyolysis)',
    recommendation: 'Ngưng tạm thời simvastatin/atorvastatin khi dùng clarithromycin hoặc đổi sang kháng sinh không ức chế CYP3A4 (vd. azithromycin theo bác sĩ).',
    citation: 'FDA Drug Safety Communication (Statin–CYP3A4 Inhibitors)',
  },
  {
    id: 'clopidogrel-omeprazole',
    a: ['clopidogrel'],
    b: ['omeprazole'],
    severity: 'major',
    mechanism: 'Omeprazole/Esomeprazole cạnh tranh ức chế CYP2C19 làm giảm chuyển hóa Clopidogrel thành dạng hoạt tính.',
    multiHopPath: 'Omeprazole → ức chế CYP2C19 → giảm hoạt hóa tiền thuốc Clopidogrel → giảm hiệu quả chống huyết khối stent/mạch vành',
    recommendation: 'Cân nhắc thay thế bằng Pantoprazole hoặc Rabeprazole (ít ảnh hưởng CYP2C19 hơn) theo chỉ định bác sĩ.',
    citation: 'FDA Clopidogrel–Omeprazole Boxed Warning & ESC DAPT Guidelines',
  },
  {
    id: 'ssri-tramadol',
    a: ['sertraline'],
    b: ['tramadol'],
    severity: 'major',
    mechanism: 'Hiệp đồng tăng serotonin tại khe synap + giảm ngưỡng co giật.',
    multiHopPath: 'SSRI (ức chế tái hấp thu SERT) + Tramadol (ức chế tái hấp thu 5-HT/NE) → quá tải Serotonin → hội chứng Serotonin (sốt, run, kích động)',
    recommendation: 'Tránh phối hợp nếu có thuốc giảm đau thay thế; theo dõi sát dấu hiệu tăng thân nhiệt, co giật cơ, kích động.',
    citation: 'FDA Serotonin Syndrome Advisory & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'paracetamol-alcohol',
    a: ['paracetamol'],
    b: ['alcohol'],
    severity: 'major',
    mechanism: 'Cảm ứng CYP2E1 làm tăng chất chuyển hóa độc NAPQI và cạn kiệt Glutathione gan.',
    multiHopPath: 'Rượu/Ethanol → cảm ứng CYP2E1 + giảm Glutathione → tăng tích lũy NAPQI từ Paracetamol → hoại tử tế bào gan cấp',
    recommendation: 'Tuyệt đối tránh rượu bia khi dùng Paracetamol; không vượt quá 2000–3000 mg/ngày ở người có tiền sử uống rượu.',
    citation: 'Dược thư Quốc gia Việt Nam & FDA Acetaminophen Hepatotoxicity Guide',
  },
  {
    id: 'raas-spironolactone',
    a: ['losartan'],
    b: ['spironolactone'],
    severity: 'major',
    mechanism: 'Cả hai đều làm giảm bài tiết kali qua ống thận.',
    multiHopPath: 'ARB/ACEi (giảm Aldosterone) + Spironolactone (đối kháng Aldosterone) → giữ K+ cộng gộp → nguy cơ tăng kali máu & rối loạn nhịp tim',
    recommendation: 'Chỉ phối hợp khi có chỉ định suy tim/tim mạch và phải xét nghiệm Kali máu + Creatinine định kỳ.',
    citation: 'ESC Heart Failure Guidelines & Bộ Y tế VN',
  },
  {
    id: 'nsaid-steroid',
    a: ['ibuprofen', 'diclofenac', 'aspirin'],
    b: ['prednisolone'],
    severity: 'major',
    mechanism: 'Hiệp đồng phá hủy hàng rào nhầy bảo vệ niêm mạc dạ dày–tá tràng.',
    multiHopPath: 'NSAID (ức chế prostaglandin bảo vệ) + Corticosteroid (ức chế tái tạo niêm mạc) → tăng gấp 4–12 lần nguy cơ loét/xuất huyết tiêu hóa',
    recommendation: 'Hạn chế phối hợp; nếu cần dùng kéo dài phải kèm thuốc bảo vệ dạ dày theo đơn bác sĩ.',
    citation: 'ACG GI Bleeding Guidelines & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'cipro-metformin',
    a: ['ciprofloxacin'],
    b: ['metformin'],
    severity: 'moderate',
    mechanism: 'Fluoroquinolone gây rối loạn điều hòa đường huyết (hạ hoặc tăng đường huyết).',
    multiHopPath: 'Fluoroquinolone + Metformin → ảnh hưởng kênh K-ATP tế bào beta tụy → dao động đường huyết bất thường',
    recommendation: 'Theo dõi đường huyết mao mạch thường xuyên hơn trong thời gian dùng kháng sinh.',
    citation: 'FDA Fluoroquinolone Dysglycemia Warning',
  },
];

const CONDITION_KEYWORDS: Array<{ id: string; label: string; patterns: RegExp }> = [
  { id: 'dengue', label: 'Sốt xuất huyết (Dengue)', patterns: /(?:^|[^\p{L}\p{N}])(?:sốt\s*xuất\s*huyết|dengue|giảm\s*tiểu\s*cầu)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'gi_ulcer', label: 'Viêm loét / Xuất huyết tiêu hóa', patterns: /(?:^|[^\p{L}\p{N}])(?:loét\s*dạ\s*dày|đau\s*dạ\s*dày|xuất\s*huyết\s*tiêu\s*hóa|trào\s*ngược\s*nặng|peptic\s*ulcer)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'ckd', label: 'Suy thận / Bệnh thận mạn', patterns: /(?:^|[^\p{L}\p{N}])(?:suy\s*thận|bệnh\s*thận\s*mạn|egfr\s*<?\s*30|lọc\s*máu|renal\s*impairment|ckd)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'hepatic', label: 'Suy gan / Xơ gan (Child-Pugh)', patterns: /(?:^|[^\p{L}\p{N}])(?:suy\s*gan|xơ\s*gan|viêm\s*gan\s*nặng|child[\s-]?pugh|men\s*gan\s*tăng|hepatic\s*impairment|cirrhosis)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'asthma', label: 'Hen phế quản', patterns: /(?:^|[^\p{L}\p{N}])(?:hen\s*phế\s*quản|hen\s*suyễn|asthma)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'diabetes', label: 'Đái tháo đường', patterns: /(?:^|[^\p{L}\p{N}])(?:đái\s*tháo\s*đường|tiểu\s*đường|diabetes)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'pregnancy', label: 'Phụ nữ mang thai', patterns: /(?:^|[^\p{L}\p{N}])(?:mang\s*thai|có\s*thai|bà\s*bầu|thai\s*kỳ|pregnant|pregnancy)(?=$|[^\p{L}\p{N}])/iu },
  { id: 'hypertension', label: 'Tăng huyết áp', patterns: /(?:^|[^\p{L}\p{N}])(?:tăng\s*huyết\s*áp|cao\s*huyết\s*áp|hypertension)(?=$|[^\p{L}\p{N}])/iu },
];

export function extractClinicalEntities(text: string): {
  medications: MedicationNode[];
  conditions: string[];
} {
  const lower = String(text || '').toLowerCase();
  const medications: MedicationNode[] = [];
  const seenMedIds = new Set<string>();

  for (const node of MEDICATION_NODES) {
    const matched = node.aliases.some((alias) => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(lower);
    });
    if (matched && !seenMedIds.has(node.id)) {
      seenMedIds.add(node.id);
      medications.push(node);
    }
  }

  const conditions: string[] = [];
  for (const cond of CONDITION_KEYWORDS) {
    if (cond.patterns.test(lower)) {
      conditions.push(cond.id);
    }
  }

  return { medications, conditions };
}

export function analyzeClinicalText(rawText: string, egfrOverride?: number): ClinicalAnalysisResult {
  const { medications, conditions } = extractClinicalEntities(rawText);
  const medIds = new Set(medications.map((m) => m.id));
  const condSet = new Set(conditions);

  const interactions: DrugInteractionFinding[] = [];
  for (const rule of DRUG_INTERACTION_RULES) {
    const matchedA = rule.a.filter((id) => medIds.has(id));
    const matchedB = rule.b.filter((id) => medIds.has(id));
    if (matchedA.length > 0 && matchedB.length > 0) {
      const nodeA = MEDICATION_NODES.find((m) => m.id === matchedA[0]);
      const nodeB = MEDICATION_NODES.find((m) => m.id === matchedB[0]);
      if (nodeA && nodeB && nodeA.id !== nodeB.id) {
        interactions.push({
          id: rule.id,
          pair: [nodeA.genericName, nodeB.genericName],
          severity: rule.severity,
          mechanism: rule.mechanism,
          multiHopPath: rule.multiHopPath,
          recommendation: rule.recommendation,
          citation: rule.citation,
          confidence: 'Cao',
        });
      }
    }
  }

  // Check duplicate NSAIDs or duplicate Paracetamol aliases in raw text
  const duplicateTherapies: DuplicateTherapyFinding[] = [];
  const nsaidIds = ['ibuprofen', 'diclofenac', 'aspirin'].filter((id) => medIds.has(id));
  if (nsaidIds.length >= 2) {
    const names = nsaidIds.map((id) => MEDICATION_NODES.find((m) => m.id === id)!.genericName);
    duplicateTherapies.push({
      id: 'dup-nsaid',
      medications: names,
      sharedEntity: 'Cùng nhóm NSAID (ức chế COX-1/COX-2)',
      severity: 'major',
      recommendation: 'Không dùng đồng thời ≥ 2 thuốc nhóm NSAID vì không tăng hiệu quả giảm đau nhưng tăng gấp nhiều lần nguy cơ loét dạ dày và tổn thương thận.',
      citation: 'Dược thư Quốc gia Việt Nam & WHO Pain Ladder Safety',
    });
  }

  const lowerText = String(rawText || '').toLowerCase();
  const paracetamolAliasesMatched = MEDICATION_NODES[0].aliases.filter((alias) =>
    new RegExp(`(?:^|[^\\p{L}\\p{N}])${alias}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(lowerText)
  );
  if (paracetamolAliasesMatched.length >= 2) {
    duplicateTherapies.push({
      id: 'dup-paracetamol',
      medications: paracetamolAliasesMatched,
      sharedEntity: 'Trùng hoạt chất Paracetamol (Acetaminophen)',
      severity: 'major',
      recommendation: 'Nhiều thuốc biệt dược khác nhau đều chứa Paracetamol — cộng dồn tổng liều tối đa ≤ 4000 mg/ngày để tránh ngộ độc gan cấp.',
      citation: 'FDA Acetaminophen Duplication Alert & Dược thư QGVN',
    });
  }

  // Condition contraindications (GraphRAG Condition -> Drug edges)
  const contraindications: ConditionContraindicationFinding[] = [];
  if (condSet.has('dengue')) {
    for (const id of ['aspirin', 'ibuprofen', 'diclofenac']) {
      if (medIds.has(id)) {
        const med = MEDICATION_NODES.find((m) => m.id === id)!;
        contraindications.push({
          id: `dengue-${id}`,
          medication: med.genericName,
          condition: 'Sốt xuất huyết (Dengue)',
          severity: 'critical',
          multiHopPath: `${med.genericName} → ức chế COX-1 tiểu cầu → + giảm tiểu cầu trong Sốt xuất huyết → xuất huyết nội / tiêu hóa đe dọa tính mạng`,
          recommendation: 'CHỐNG CHỈ ĐỊNH TUYỆT ĐỐI Aspirin/Ibuprofen/NSAID trong sốt xuất huyết; chỉ hạ sốt bằng Paracetamol đúng liều theo cân nặng.',
          citation: 'Bộ Y tế Việt Nam - Quyết định Hướng dẫn chẩn đoán & điều trị Sốt xuất huyết Dengue',
          confidence: 'Cao',
        });
      }
    }
  }

  if (condSet.has('gi_ulcer')) {
    for (const id of ['ibuprofen', 'diclofenac', 'aspirin', 'prednisolone']) {
      if (medIds.has(id)) {
        const med = MEDICATION_NODES.find((m) => m.id === id)!;
        contraindications.push({
          id: `ulcer-${id}`,
          medication: med.genericName,
          condition: 'Viêm loét / Xuất huyết tiêu hóa',
          severity: 'major',
          multiHopPath: `${med.genericName} → giảm Prostaglandin bảo vệ niêm mạc → tiến triển loét / thủng / xuất huyết tiêu hóa`,
          recommendation: 'Tránh tự dùng trên nền loét dạ dày; trao đổi với bác sĩ để đổi nhóm ít kích ứng hoặc phối hợp PPI.',
          citation: 'Dược thư Quốc gia Việt Nam & ACG Peptic Ulcer Safety',
          confidence: 'Cao',
        });
      }
    }
  }

  const hasSevereRenalImpairment = condSet.has('ckd') || (typeof egfrOverride === 'number' && egfrOverride < 30);
  if (hasSevereRenalImpairment) {
    for (const med of medications) {
      if (typeof med.renalCautionEgfr === 'number') {
        contraindications.push({
          id: `ckd-${med.id}`,
          medication: med.genericName,
          condition: typeof egfrOverride === 'number' ? `Suy giảm chức năng thận (eGFR ${egfrOverride})` : 'Suy thận / Bệnh thận mạn',
          severity: med.id === 'metformin' ? 'critical' : 'major',
          multiHopPath: `${med.genericName} → thải trừ/tác động huyết động cầu thận → nguy cơ nhiễm toan lactic hoặc tổn thương thận cấp (AKI) khi eGFR < 30`,
          recommendation:
            med.id === 'metformin'
              ? 'Chống chỉ định Metformin khi eGFR < 30 mL/phút/1.73m²; hiệu chỉnh liều khi eGFR 30–45.'
              : 'Hiệu chỉnh liều theo độ lọc cầu thận (eGFR/CrCl) hoặc tránh nhóm NSAID.',
          citation: 'KDIGO 2024 CKD Clinical Practice Guideline & Bộ Y tế VN',
          confidence: 'Cao',
        });
      }
    }
  }

  if (condSet.has('asthma') && medIds.has('propranolol')) {
    contraindications.push({
      id: 'asthma-propranolol',
      medication: 'Propranolol',
      condition: 'Hen phế quản',
      severity: 'critical',
      multiHopPath: 'Propranolol → phong bế thụ thể Beta-2 phế quản → kích phát co thắt phế quản cấp trên bệnh nhân hen',
      recommendation: 'Chống chỉ định chẹn beta không chọn lọc trên bệnh nhân hen phế quản.',
      citation: 'GINA Global Strategy for Asthma Management & Dược thư QGVN',
      confidence: 'Cao',
    });
  }

  if (condSet.has('diabetes') && medIds.has('prednisolone')) {
    contraindications.push({
      id: 'diabetes-steroid',
      medication: 'Prednisolone / Corticosteroid',
      condition: 'Đái tháo đường',
      severity: 'moderate',
      multiHopPath: 'Corticosteroid → tăng tân tạo đường ở gan & kháng insulin → tăng đường huyết sau ăn rõ rệt',
      recommendation: 'Theo dõi đường huyết sát (đặc biệt sau bữa trưa/tối) và báo bác sĩ chỉnh liều thuốc hạ đường huyết.',
      citation: 'ADA Standards of Care & Bộ Y tế VN',
      confidence: 'Cao',
    });
  }

  if (condSet.has('pregnancy')) {
    for (const id of ['ibuprofen', 'diclofenac', 'warfarin', 'losartan']) {
      if (medIds.has(id)) {
        const med = MEDICATION_NODES.find((m) => m.id === id)!;
        contraindications.push({
          id: `preg-${id}`,
          medication: med.genericName,
          condition: 'Phụ nữ mang thai',
          severity: id === 'losartan' || id === 'warfarin' ? 'critical' : 'major',
          multiHopPath: `${med.genericName} → qua nhau thai → nguy cơ ảnh hưởng phát triển thận/tim mạch thai nhi`,
          recommendation: 'Không tự ý sử dụng trong thai kỳ — cần bác sĩ sản/nội khoa chỉ định phác đồ an toàn thay thế.',
          citation: 'WHO Pregnancy Medication Safety & FDA Pregnancy Labeling',
          confidence: 'Cao',
        });
      }
    }
  }

  const allSeverities: InteractionSeverity[] = [
    ...interactions.map((i) => i.severity),
    ...contraindications.map((c) => c.severity),
    ...duplicateTherapies.map((d) => d.severity),
  ];
  const highestSeverity: InteractionSeverity | 'none' = allSeverities.includes('critical')
    ? 'critical'
    : allSeverities.includes('major')
    ? 'major'
    : allSeverities.includes('moderate')
    ? 'moderate'
    : 'none';

  return {
    detectedMedications: medications,
    detectedConditions: conditions.map(
      (cid) => CONDITION_KEYWORDS.find((k) => k.id === cid)?.label || cid
    ),
    interactions,
    contraindications,
    duplicateTherapies,
    highestSeverity,
    graphNodesCount: medications.length + conditions.length,
    graphEdgesCount: interactions.length + contraindications.length + duplicateTherapies.length,
  };
}

// ---------------------------------------------------------------------------
// 3. Deterministic Sandboxed Clinical Calculators (Zero LLM Math Errors)
// ---------------------------------------------------------------------------

export function computeClinicalMetrics(input: ClinicalMetricsInput): ClinicalMetricsResult {
  const out: ClinicalMetricsResult = {};

  const weight = Number(input.weightKg);
  const heightCm = Number(input.heightCm);
  const age = Number(input.ageYears);
  const cr = Number(input.creatinineMgDl);
  const sbp = Number(input.sbpMmHg);
  const dbp = Number(input.dbpMmHg);

  if (Number.isFinite(weight) && weight > 0 && Number.isFinite(heightCm) && heightCm > 40) {
    const heightM = heightCm / 100;
    const bmi = Number((weight / (heightM * heightM)).toFixed(1));
    out.bmi = bmi;
    out.bmiAsiaClass =
      bmi < 18.5
        ? 'Thiếu cân (< 18.5)'
        : bmi < 23
        ? 'Bình thường (Chuẩn châu Á: 18.5–22.9)'
        : bmi < 25
        ? 'Thừa cân (Chuẩn châu Á: 23.0–24.9)'
        : bmi < 30
        ? 'Béo phì độ I (Chuẩn châu Á: 25.0–29.9)'
        : 'Béo phì độ II (≥ 30.0)';
    out.bmiWhoClass =
      bmi < 18.5
        ? 'Underweight'
        : bmi < 25
        ? 'Normal (WHO)'
        : bmi < 30
        ? 'Overweight (WHO)'
        : 'Obese (WHO)';
  }

  if (Number.isFinite(weight) && weight > 0) {
    const minSingle = Math.round(weight * 10);
    const maxSingle = Math.min(1000, Math.round(weight * 15));
    const maxDaily = Math.min(4000, Math.round(weight * 60));
    out.paracetamolSingleMg = [minSingle, maxSingle];
    out.paracetamolMaxDailyMg = maxDaily;
  }

  if (Number.isFinite(sbp) && sbp > 40 && Number.isFinite(dbp) && dbp > 20) {
    out.mapMmHg = Number(((sbp + 2 * dbp) / 3).toFixed(1));
    if (sbp >= 180 || dbp >= 120) {
      out.bpStage = 'Cơn tăng huyết áp khẩn cấp/cấp cứu (≥ 180/120 mmHg) — Cần khám cấp cứu ngay';
    } else if (sbp >= 160 || dbp >= 100) {
      out.bpStage = 'Tăng huyết áp độ 2 (ESC/Bộ Y tế VN)';
    } else if (sbp >= 140 || dbp >= 90) {
      out.bpStage = 'Tăng huyết áp độ 1 (ESC/Bộ Y tế VN)';
    } else if (sbp >= 130 || dbp >= 85) {
      out.bpStage = 'Bình thường cao / Tiền tăng huyết áp';
    } else if (sbp < 90 || dbp < 60) {
      out.bpStage = 'Huyết áp thấp (< 90/60 mmHg)';
    } else {
      out.bpStage = 'Huyết áp tối ưu / Bình thường';
    }
  }

  // CKD-EPI 2021 (race-free) eGFR calculation
  if (Number.isFinite(cr) && cr > 0.1 && Number.isFinite(age) && age >= 18) {
    const isFemale = input.sex === 'female';
    const kappa = isFemale ? 0.7 : 0.9;
    const alpha = isFemale ? -0.241 : -0.302;
    const sexFactor = isFemale ? 1.012 : 1.0;
    const ratio = cr / kappa;
    const egfr =
      142 *
      Math.pow(Math.min(ratio, 1), alpha) *
      Math.pow(Math.max(ratio, 1), -1.2) *
      Math.pow(0.9938, age) *
      sexFactor;
    const roundedEgfr = Number(egfr.toFixed(1));
    out.egfrCkdEpi2021 = roundedEgfr;
    out.ckdStage =
      roundedEgfr >= 90
        ? 'G1 (Bình thường/Cao ≥ 90)'
        : roundedEgfr >= 60
        ? 'G2 (Giảm nhẹ 60–89)'
        : roundedEgfr >= 45
        ? 'G3a (Giảm nhẹ–TB 45–59)'
        : roundedEgfr >= 30
        ? 'G3b (Giảm TB–Nặng 30–44)'
        : roundedEgfr >= 15
        ? 'G4 (Giảm nặng 15–29)'
        : 'G5 (Suy thận giai đoạn cuối < 15)';

    if (roundedEgfr < 30) {
      out.renalDoseAlert = 'CẢNH BÁO THẬN: eGFR < 30 — Chống chỉ định Metformin & tránh NSAID.';
    } else if (roundedEgfr < 60) {
      out.renalDoseAlert = 'Lưu ý chức năng thận: Cần kiểm tra chỉnh liều thuốc thải qua thận.';
    }
  }

  // Cockcroft-Gault CrCl (mL/min)
  if (
    Number.isFinite(cr) &&
    cr > 0.1 &&
    Number.isFinite(age) &&
    age >= 18 &&
    Number.isFinite(weight) &&
    weight > 0
  ) {
    const rawCrcl = (((140 - age) * weight) / (72 * cr)) * (input.sex === 'female' ? 0.85 : 1.0);
    out.crclCockcroftGault = Number(rawCrcl.toFixed(1));
  }

  return out;
}

// ---------------------------------------------------------------------------
// 4. Longitudinal Time-Series & Generative "What-If" Health Simulator (14 Days)
// ---------------------------------------------------------------------------

export function simulateHealthWhatIf(input: HealthWhatIfInput): HealthWhatIfResult {
  const days = Math.max(7, Math.min(30, Math.round(input.days || 14)));
  const series: HealthWhatIfDayPoint[] = [];

  const sodiumPenalty = input.sodiumLevel === 'high' ? 6.5 : input.sodiumLevel === 'low' ? -4.0 : 0;
  const dehydrationPenalty = input.hydrationLevel === 'low' ? 3.5 : 0;
  // Extreme heat causes vasodilation or dehydration swings; sudden cold spikes BP (+1.2 mmHg per -1°C drop)
  const tempBpShift =
    input.ambientTempDeltaC < 0
      ? Math.abs(input.ambientTempDeltaC) * 1.6
      : input.ambientTempDeltaC > 2
      ? (input.ambientTempDeltaC - 2) * 0.8 + dehydrationPenalty
      : 0;

  let peakSbp = 0;
  let peakGlucose = 0;
  let minGlucose = 999;

  for (let d = 1; d <= days; d++) {
    const missedEffect =
      d <= input.missedDoseDays
        ? (d / Math.max(1, input.missedDoseDays)) * 16
        : Math.max(0, 16 * Math.exp(-(d - input.missedDoseDays) * 0.45));

    const ramp = Math.min(1, d / 5);
    const harmonic = Math.sin(d * 0.9) * 1.4;
    const sbp = Number((input.baselineSbp + missedEffect + (sodiumPenalty + tempBpShift) * ramp + harmonic).toFixed(1));
    const dbp = Number((input.baselineDbp + missedEffect * 0.5 + (sodiumPenalty * 0.45 + tempBpShift * 0.4) * ramp + harmonic * 0.5).toFixed(1));

    const glucoseMissedDrift =
      d <= input.missedDoseDays
        ? (d / Math.max(1, input.missedDoseDays)) * 2.6
        : Math.max(0, 2.6 * Math.exp(-(d - input.missedDoseDays) * 0.5));
    const glucoseHydrationDrift = input.hydrationLevel === 'low' ? 0.9 * ramp : 0;
    const glucoseMmol = Number(
      Math.max(2.8, input.baselineGlucoseMmol + glucoseMissedDrift + glucoseHydrationDrift + Math.cos(d * 0.8) * 0.25).toFixed(2)
    );

    const sbpExcess = Math.max(0, sbp - 135) * 1.1;
    const gluExcess = Math.max(0, glucoseMmol - 7.0) * 10 + Math.max(0, 3.9 - glucoseMmol) * 18;
    const riskScore = Math.min(100, Math.round(12 + sbpExcess + gluExcess));

    peakSbp = Math.max(peakSbp, sbp);
    peakGlucose = Math.max(peakGlucose, glucoseMmol);
    minGlucose = Math.min(minGlucose, glucoseMmol);

    series.push({ day: d, sbp, dbp, glucoseMmol, riskScore });
  }

  const alerts: string[] = [];
  if (peakSbp >= 180) {
    alerts.push(`Nguy cơ cơn tăng huyết áp cấp (đỉnh dự báo ${peakSbp} mmHg) nếu bỏ thuốc hoặc thời tiết lạnh đột ngột.`);
  } else if (peakSbp >= 150) {
    alerts.push(`Huyết áp có xu hướng tăng lên ${peakSbp} mmHg — cần tuân thủ thuốc đúng giờ và giảm muối.`);
  }
  if (peakGlucose >= 11.1) {
    alerts.push(`Đường huyết lúc đói có nguy cơ tăng cao (${peakGlucose} mmol/L) — cần theo dõi ceton/nước uống và tái khám.`);
  } else if (minGlucose < 3.9) {
    alerts.push(`Cảnh báo hạ đường huyết (${minGlucose} mmol/L).`);
  }
  if (input.hydrationLevel === 'low' && input.ambientTempDeltaC >= 3) {
    alerts.push('Nắng nóng + thiếu nước làm tăng cô đặc máu và biến động huyết áp.');
  }
  if (alerts.length === 0) {
    alerts.push('Quỹ đạo chỉ số sinh tồn 14 ngày ổn định trong ngưỡng kiểm soát.');
  }

  const maxRisk = Math.max(...series.map((s) => s.riskScore));
  const riskLevel: HealthWhatIfResult['riskLevel'] =
    peakSbp >= 180 || peakGlucose >= 13.9 || maxRisk >= 80
      ? 'critical'
      : peakSbp >= 155 || peakGlucose >= 10 || maxRisk >= 55
      ? 'high'
      : maxRisk >= 32
      ? 'moderate'
      : 'low';

  return {
    series,
    peakSbp,
    peakGlucoseMmol: peakGlucose,
    minGlucoseMmol: minGlucose,
    riskLevel,
    alerts,
    patientSummary: `Dự báo ${days} ngày: Huyết áp tâm thu cao nhất khoảng ${peakSbp} mmHg, đường huyết tối đa ${peakGlucose} mmol/L. ${alerts[0]}`,
    clinicianSummary: `Sim ${days}d (missed=${input.missedDoseDays}d, ΔT=${input.ambientTempDeltaC >= 0 ? '+' : ''}${input.ambientTempDeltaC}°C, Na=${input.sodiumLevel}): Peak SBP ${peakSbp} mmHg, Peak FPG ${peakGlucose} mmol/L, RiskIndex=${maxRisk}/100 (${riskLevel.toUpperCase()}).`,
  };
}

// ---------------------------------------------------------------------------
// 5. EMR Summarizer, Dosage Cross-Verification & Allergy Cross-Reactivity
// ---------------------------------------------------------------------------

interface AllergyRule {
  id: string;
  triggerPattern: RegExp;
  directClasses: string[];
  crossReactiveClasses: Array<{
    allergyClass: string;
    severity: InteractionSeverity;
    mechanism: string;
    recommendation: string;
  }>;
  citation: string;
}

const ALLERGY_DATABASE: AllergyRule[] = [
  {
    id: 'allergy-penicillin',
    triggerPattern: /\b(?:penicillin|penicilin|amoxicillin|amoxicilin|ampicillin|augmentin|beta[\s-]?lactam)\b/i,
    directClasses: ['penicillin'],
    crossReactiveClasses: [
      {
        allergyClass: 'cephalosporin',
        severity: 'major',
        mechanism: 'Phản ứng chéo vòng Beta-lactam / chuỗi nhánh R1 giữa Penicillin và Cephalosporin.',
        recommendation: 'Tránh nếu tiền sử sốc phản vệ/mày đay nặng; cân nhắc nhóm không phải Beta-lactam hoặc test dưới giám sát bác sĩ.',
      },
    ],
    citation: 'AAAAI / ACAAI Beta-Lactam Allergy Practice Parameter & Bộ Y tế VN',
  },
  {
    id: 'allergy-cephalosporin',
    triggerPattern: /\b(?:cephalosporin|cefuroxime|ceftriaxone|cefixime|cephalexin|zinnat)\b/i,
    directClasses: ['cephalosporin'],
    crossReactiveClasses: [
      {
        allergyClass: 'penicillin',
        severity: 'major',
        mechanism: 'Nguy cơ phản ứng chéo Beta-lactam theo cấu trúc chuỗi nhánh R1.',
        recommendation: 'Cần bác sĩ khai thác tiền sử phản vệ và chọn kháng sinh thay thế an toàn.',
      },
    ],
    citation: 'AAAAI Drug Allergy Update & Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'allergy-nsaid',
    triggerPattern: /\b(?:nsaid|aspirin|ibuprofen|diclofenac|naproxen|ketorolac|meloxicam|celecoxib|giảm đau chống viêm)\b/i,
    directClasses: ['nsaid'],
    crossReactiveClasses: [],
    citation: 'EAACI NSAID Hypersensitivity Classification & FDA Boxed Allergy Warning',
  },
  {
    id: 'allergy-sulfonamide',
    triggerPattern: /\b(?:sulfa|sulfonamide|sulfamethoxazole|bactrim|biseptol|cotrimoxazole)\b/i,
    directClasses: ['sulfonamide'],
    crossReactiveClasses: [
      {
        allergyClass: 'sulfonamide_non_arylamine',
        severity: 'moderate',
        mechanism: 'Furosemide là sulfonamide không arylamine (tỷ lệ chéo thấp ~1–2%), nhưng cần thận trọng nếu từng có hội chứng Stevens-Johnson / TEN.',
        recommendation: 'Chống chỉ định Furosemide nếu từng dị ứng nặng dạng SJS/TEN với sulfonamide; theo dõi sát khi khởi trị.',
      },
    ],
    citation: 'Dược thư Quốc gia Việt Nam & AAAAI Sulfonamide Cross-Reactivity Guide',
  },
  {
    id: 'allergy-paracetamol',
    triggerPattern: /\b(?:paracetamol|acetaminophen|panadol|efferalgan|hapacol|tylenol)\b/i,
    directClasses: ['paracetamol'],
    crossReactiveClasses: [],
    citation: 'FDA Acetaminophen Hypersensitivity & Skin Reaction Warning',
  },
  {
    id: 'allergy-macrolide',
    triggerPattern: /\b(?:macrolide|clarithromycin|azithromycin|erythromycin|klacid)\b/i,
    directClasses: ['macrolide'],
    crossReactiveClasses: [],
    citation: 'Dược thư Quốc gia Việt Nam - Kháng sinh nhóm Macrolid',
  },
  {
    id: 'allergy-fluoroquinolone',
    triggerPattern: /\b(?:fluoroquinolone|quinolone|ciprofloxacin|levofloxacin|moxifloxacin)\b/i,
    directClasses: ['fluoroquinolone'],
    crossReactiveClasses: [],
    citation: 'FDA Fluoroquinolone Hypersensitivity Advisory',
  },
  {
    id: 'allergy-opioid',
    triggerPattern: /\b(?:opioid|tramadol|morphine|codeine)\b/i,
    directClasses: ['opioid'],
    crossReactiveClasses: [],
    citation: 'Dược thư Quốc gia Việt Nam',
  },
  {
    id: 'allergy-acei-angioedema',
    triggerPattern: /\b(?:enalapril|lisinopril|perindopril|captopril|acei|phù mạch)\b/i,
    directClasses: ['raas_angioedema'],
    crossReactiveClasses: [],
    citation: 'ESC Hypertension Guideline & FDA ACEi Angioedema Contraindication',
  },
];

export function extractAllergiesFromText(rawText: string, explicitAllergies: string[] = []): string[] {
  const out: string[] = [];
  const pushUnique = (val: string) => {
    const clean = val.trim();
    if (!clean || /^(?:không|chưa\s*ghi\s*nhận|none|nkda|no\s*known)$/i.test(clean)) return;
    if (!out.some((x) => x.toLowerCase() === clean.toLowerCase())) out.push(clean);
  };

  for (const item of explicitAllergies) {
    for (const part of String(item || '').split(/[,;|/\n]+/)) {
      pushUnique(part);
    }
  }

  const text = String(rawText || '');
  const regex = /(?:tiền\s*sử\s*dị\s*ứng|dị\s*ứng(?:\s*thuốc)?|allerg(?:y|ies|ic\s*to))\s*[:#-]\s*([^\n.;()]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const snippet = match[1] || '';
    for (const part of snippet.split(/[,;|/]+/)) {
      pushUnique(part);
    }
  }

  return out;
}

export function extractPrescribedDosages(
  rawText: string
): Map<string, { singleMg: number; frequencyPerDay: number; dailyMg: number; display: string }> {
  const map = new Map<string, { singleMg: number; frequencyPerDay: number; dailyMg: number; display: string }>();
  const text = String(rawText || '');

  for (const node of MEDICATION_NODES) {
    if (node.id === 'alcohol') continue;
    for (const alias of node.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(
        `(?:^|[^\\p{L}\\p{N}])${escaped}[^\\n\\d]{0,18}?(\\d+(?:[.,]\\d+)?)\\s*(mg|g)\\b(?:\\s*(?:x|\\*|×|lần)?\\s*(\\d+)\\s*(?:lần|viên|v|\\/ngày|ngay|times|day)?)?`,
        'iu'
      );
      const m = rx.exec(text);
      if (m) {
        let singleMg = parseFloat(m[1].replace(',', '.'));
        if (m[2].toLowerCase() === 'g') singleMg *= 1000;
        const explicitDaily = /\/\s*(?:ngày|ngay|day)/i.test(m[0]) && !m[3];
        const freq = explicitDaily ? 1 : m[3] ? Math.max(1, Math.min(12, parseInt(m[3], 10))) : 1;
        const dailyMg = Math.round(singleMg * freq);
        const display =
          freq > 1
            ? `${Math.round(singleMg)} mg × ${freq}/ngày (${dailyMg} mg/ngày)`
            : `${dailyMg} mg`;
        map.set(node.id, { singleMg: Math.round(singleMg), frequencyPerDay: freq, dailyMg, display });
        break;
      }
    }
  }

  return map;
}

export function getAdjustedDailyLimitMg(
  node: MedicationNode,
  egfr?: number,
  hepaticStatus: HepaticImpairmentStage = 'normal',
  weightKg?: number
): number {
  let limit = node.maxDailyDoseMg ?? 0;
  if (!limit) return 0;

  if (node.id === 'paracetamol' && typeof weightKg === 'number' && weightKg > 0 && weightKg < 67) {
    limit = Math.min(limit, Math.round(weightKg * 60));
  }

  if (typeof egfr === 'number' && Number.isFinite(egfr) && node.renalAdjustedLimit) {
    if (egfr < 30) {
      limit = Math.min(limit, node.renalAdjustedLimit.severeEgfrLt30);
    } else if (egfr < 60) {
      limit = Math.min(limit, node.renalAdjustedLimit.mildModEgfr30_59);
    }
  }

  if (hepaticStatus !== 'normal' && node.hepaticAdjustedLimit) {
    const hepaticCap =
      hepaticStatus === 'child_c'
        ? node.hepaticAdjustedLimit.childC
        : hepaticStatus === 'child_b'
        ? node.hepaticAdjustedLimit.childB
        : node.hepaticAdjustedLimit.childA;
    limit = Math.min(limit, hepaticCap);
  }

  return Math.max(0, Math.round(limit));
}

export function crossCheckDosagesAndAllergies(
  rawText: string,
  options: {
    allergies?: string[];
    egfr?: number;
    hepaticStatus?: HepaticImpairmentStage;
    weightKg?: number;
  } = {}
): {
  detectedAllergies: string[];
  allergyAlerts: AllergyAlertFinding[];
  dosageChecks: DosageCrossCheckFinding[];
} {
  const { medications, conditions } = extractClinicalEntities(rawText);
  const detectedAllergies = extractAllergiesFromText(rawText, options.allergies || []);

  // Derive hepatic stage if mentioned in EMR text when user left hepaticStatus normal
  let effectiveHepatic: HepaticImpairmentStage = options.hepaticStatus || 'normal';
  if (effectiveHepatic === 'normal' && conditions.includes('hepatic')) {
    if (/child[\s-]?pugh\s*c\b/i.test(rawText)) effectiveHepatic = 'child_c';
    else if (/child[\s-]?pugh\s*b\b|xơ\s*gan/i.test(rawText)) effectiveHepatic = 'child_b';
    else effectiveHepatic = 'child_a';
  }

  let effectiveEgfr = options.egfr;
  if (effectiveEgfr === undefined) {
    const egfrMatch = rawText.match(/egfr\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
    if (egfrMatch) {
      effectiveEgfr = parseFloat(egfrMatch[1].replace(',', '.'));
    } else if (conditions.includes('ckd')) {
      effectiveEgfr = 28;
    }
  }

  const allergyAlerts: AllergyAlertFinding[] = [];
  const seenAlertKeys = new Set<string>();

  for (const allergenStr of detectedAllergies) {
    for (const rule of ALLERGY_DATABASE) {
      if (!rule.triggerPattern.test(allergenStr)) continue;
      for (const med of medications) {
        if (!med.allergyClass) continue;
        if (rule.directClasses.includes(med.allergyClass)) {
          const key = `direct:${med.id}:${rule.id}`;
          if (!seenAlertKeys.has(key)) {
            seenAlertKeys.add(key);
            allergyAlerts.push({
              id: key,
              allergenInput: allergenStr,
              matchedMedication: med.genericName,
              matchType: 'direct',
              severity: 'critical',
              mechanism: `Trùng trực tiếp hoạt chất/nhóm dị ứng "${allergenStr}" với ${med.genericName}.`,
              recommendation: `NGƯNG / CHỐNG CHỈ ĐỊNH ${med.genericName} ngay lập tức và thay bằng nhóm thuốc khác không cùng dị nguyên.`,
              citation: rule.citation,
            });
          }
        } else {
          const cross = rule.crossReactiveClasses.find((c) => c.allergyClass === med.allergyClass);
          if (cross) {
            const key = `cross:${med.id}:${rule.id}`;
            if (!seenAlertKeys.has(key)) {
              seenAlertKeys.add(key);
              allergyAlerts.push({
                id: key,
                allergenInput: allergenStr,
                matchedMedication: med.genericName,
                matchType: 'cross_reactive',
                severity: cross.severity,
                mechanism: cross.mechanism,
                recommendation: cross.recommendation,
                citation: rule.citation,
              });
            }
          }
        }
      }
    }
  }

  // Fallback exact generic/alias match if user entered a drug name not covered in ALLERGY_DATABASE
  for (const allergenStr of detectedAllergies) {
    const normAllergen = allergenStr.toLowerCase();
    for (const med of medications) {
      if (med.aliases.some((al) => normAllergen.includes(al.toLowerCase()))) {
        const alreadyDirect = allergyAlerts.some(
          (a) => a.matchedMedication === med.genericName && a.matchType === 'direct'
        );
        if (!alreadyDirect) {
          const key = `direct-name:${med.id}`;
          if (!seenAlertKeys.has(key)) {
            seenAlertKeys.add(key);
            allergyAlerts.push({
              id: key,
              allergenInput: allergenStr,
              matchedMedication: med.genericName,
              matchType: 'direct',
              severity: 'critical',
              mechanism: `Tiền sử dị ứng ghi nhận trực tiếp "${allergenStr}".`,
              recommendation: `Tránh dùng ${med.genericName}; chuyển phác đồ thay thế an toàn theo bác sĩ.`,
              citation: med.citation,
            });
          }
        }
      }
    }
  }

  // Dosage cross-verification filter
  const parsedDoses = extractPrescribedDosages(rawText);
  const dosageChecks: DosageCrossCheckFinding[] = [];

  for (const med of medications) {
    if (!med.maxDailyDoseMg) continue;
    const dose = parsedDoses.get(med.id);
    if (!dose) continue;

    const standardMax = med.maxDailyDoseMg;
    const adjustedMax = getAdjustedDailyLimitMg(med, effectiveEgfr, effectiveHepatic, options.weightKg);

    let status: DosageCrossCheckFinding['status'] = 'pass';
    let reason = `Liều ${dose.display} nằm trong giới hạn an toàn (≤ ${adjustedMax} mg/ngày).`;
    let recommendation = 'Tiếp tục theo dõi đáp ứng lâm sàng và tuân thủ đúng khoảng cách liều.';

    if (adjustedMax === 0) {
      status = 'contraindicated';
      reason = `Giới hạn hiệu chỉnh thận/gan = 0 mg/ngày (eGFR=${effectiveEgfr ?? 'N/A'}, Gan=${effectiveHepatic}).`;
      recommendation = `Ngừng ${med.genericName} và liên hệ bác sĩ đổi sang lựa chọn an toàn cho thận/gan.`;
    } else if (dose.dailyMg > standardMax) {
      status = 'exceeds_limit';
      reason = `Liều dùng ${dose.dailyMg} mg/ngày vượt ngưỡng tối đa chuẩn (${standardMax} mg/ngày) và ngưỡng hiệu chỉnh (${adjustedMax} mg/ngày).`;
      recommendation = `Giảm tổng liều xuống ≤ ${adjustedMax} mg/ngày hoặc kiểm tra lại đơn để tránh ngộ độc.`;
    } else if (dose.dailyMg > adjustedMax) {
      status = 'adjust_needed';
      reason = `Trong ngưỡng chuẩn (${standardMax} mg) nhưng vượt trần hiệu chỉnh theo thận/gan/cân nặng (${adjustedMax} mg/ngày).`;
      recommendation = `Hiệu chỉnh giảm liều xuống ≤ ${adjustedMax} mg/ngày theo độ thanh thải hiện tại.`;
    }

    dosageChecks.push({
      id: `dose-${med.id}`,
      medication: med.genericName,
      prescribedSingleMg: dose.singleMg,
      frequencyPerDay: dose.frequencyPerDay,
      prescribedDailyMg: dose.dailyMg,
      standardMaxDailyMg: standardMax,
      adjustedMaxDailyMg: adjustedMax,
      status,
      reason,
      recommendation,
      citation: med.citation,
    });
  }

  return { detectedAllergies, allergyAlerts, dosageChecks };
}

export function computeClearanceDosageComparison(options: {
  rawText?: string;
  egfr?: number;
  hepaticStatus?: HepaticImpairmentStage;
  weightKg?: number;
}): DosageClearanceDatum[] {
  const { rawText = '', egfr, hepaticStatus = 'normal', weightKg } = options;
  const parsedDoses = extractPrescribedDosages(rawText);
  const { medications } = extractClinicalEntities(rawText);

  // Include detected clearable medications + core oral clearance reference drugs so chart is always informative
  const defaultRefIds = ['paracetamol', 'amoxicillin', 'metformin', 'ibuprofen', 'ciprofloxacin'];
  const selectedIds: string[] = [];
  for (const m of medications) {
    if (m.maxDailyDoseMg && m.maxDailyDoseMg >= 100 && !selectedIds.includes(m.id)) {
      selectedIds.push(m.id);
    }
  }
  for (const id of defaultRefIds) {
    if (selectedIds.length >= 6) break;
    if (!selectedIds.includes(id)) selectedIds.push(id);
  }

  return selectedIds.map((id) => {
    const node = MEDICATION_NODES.find((n) => n.id === id)!;
    const standardLimitMg = node.maxDailyDoseMg || 1000;
    const adjustedLimitMg = getAdjustedDailyLimitMg(node, egfr, hepaticStatus, weightKg);
    const prescribed = parsedDoses.get(id);
    const shortName = node.genericName.split(' (')[0].split(' /')[0];
    const renalTag = typeof egfr === 'number' && egfr < 30 ? 'eGFR<30' : typeof egfr === 'number' && egfr < 60 ? 'eGFR 30-59' : 'Thận bình thường';
    const hepaticTag = hepaticStatus === 'normal' ? 'Gan bình thường' : hepaticStatus.toUpperCase().replace('_', '-');

    return {
      id: node.id,
      drug: shortName,
      standardLimitMg,
      adjustedLimitMg,
      prescribedMg: prescribed?.dailyMg,
      standardPct: 100,
      adjustedPct: Math.round((adjustedLimitMg / Math.max(1, standardLimitMg)) * 100),
      prescribedPct: prescribed
        ? Math.min(200, Math.round((prescribed.dailyMg / Math.max(1, standardLimitMg)) * 100))
        : undefined,
      clearanceNote: `${renalTag} · ${hepaticTag}`,
      citation: node.citation,
    };
  });
}

export function summarizeElectronicMedicalRecord(
  rawText: string,
  options: {
    metrics?: ClinicalMetricsResult;
    hepaticStatus?: HepaticImpairmentStage;
    allergies?: string[];
  } = {}
): EmrSummary {
  const masked = maskMedicalPii(rawText);
  const analysis = analyzeClinicalText(masked.maskedText, options.metrics?.egfrCkdEpi2021);
  const { allergyAlerts, dosageChecks } = crossCheckDosagesAndAllergies(masked.maskedText, {
    allergies: options.allergies,
    egfr: options.metrics?.egfrCkdEpi2021,
    hepaticStatus: options.hepaticStatus,
  });
  const parsedDoses = extractPrescribedDosages(masked.maskedText);

  const ageMatch = rawText.match(/(\d{1,3})\s*(?:tuổi|yo|y\/o|years?\s*old)/i);
  const sexMatch = rawText.match(/\b(nam|nữ|male|female)\b/i);
  const patientFragments: string[] = [];
  if (ageMatch) patientFragments.push(`${ageMatch[1]} tuổi`);
  if (sexMatch) patientFragments.push(sexMatch[1]);
  if (options.metrics?.bmi) patientFragments.push(`BMI ${options.metrics.bmi}`);
  if (options.hepaticStatus && options.hepaticStatus !== 'normal') {
    patientFragments.push(`Gan ${options.hepaticStatus.toUpperCase().replace('_', '-')}`);
  }
  const patientContext =
    patientFragments.length > 0
      ? `Hồ sơ đã ẩn danh (${patientFragments.join(' · ')})`
      : 'Hồ sơ lâm sàng đã ẩn danh PII cục bộ';

  const extractedLabs: EmrLabValue[] = [];
  const bpMatch = rawText.match(/(?:huyết\s*áp|bp|ha)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i);
  if (bpMatch) {
    const s = parseInt(bpMatch[1], 10);
    const d = parseInt(bpMatch[2], 10);
    extractedLabs.push({
      label: 'Huyết áp',
      value: `${s}/${d}`,
      unit: 'mmHg',
      flag: s >= 180 || d >= 120 ? 'critical' : s >= 140 || d >= 90 ? 'abnormal' : 'normal',
    });
  } else if (options.metrics?.mapMmHg) {
    extractedLabs.push({
      label: 'MAP (Huyết áp TB)',
      value: `${options.metrics.mapMmHg}`,
      unit: 'mmHg',
      flag: options.metrics.bpStage?.includes('Cơn tăng huyết áp') ? 'critical' : 'normal',
    });
  }

  const egfrVal = options.metrics?.egfrCkdEpi2021;
  const egfrTextMatch = rawText.match(/egfr\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  const finalEgfr = egfrTextMatch ? parseFloat(egfrTextMatch[1].replace(',', '.')) : egfrVal;
  if (typeof finalEgfr === 'number') {
    extractedLabs.push({
      label: 'eGFR (CKD-EPI 2021)',
      value: `${finalEgfr}`,
      unit: 'mL/phút/1.73m²',
      flag: finalEgfr < 30 ? 'critical' : finalEgfr < 60 ? 'abnormal' : 'normal',
    });
  }

  const hba1cMatch = rawText.match(/hba1c\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*%?/i);
  if (hba1cMatch) {
    const v = parseFloat(hba1cMatch[1].replace(',', '.'));
    extractedLabs.push({
      label: 'HbA1c',
      value: `${v}%`,
      flag: v >= 9 ? 'critical' : v >= 6.5 ? 'abnormal' : 'normal',
    });
  }

  const pltMatch = rawText.match(/tiểu\s*cầu\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  if (pltMatch) {
    const p = parseFloat(pltMatch[1].replace(',', '.'));
    extractedLabs.push({
      label: 'Tiểu cầu',
      value: `${p}`,
      unit: 'G/L',
      flag: p < 50 ? 'critical' : p < 150 ? 'abnormal' : 'normal',
    });
  }

  const medicationRegimen = analysis.detectedMedications.map((med) => {
    const parsed = parsedDoses.get(med.id);
    return {
      medicationId: med.id,
      medication: med.genericName,
      doseSummary: parsed ? parsed.display : 'Chưa ghi rõ liều mg trong văn bản',
      pharmacologicClass: med.pharmacologicClass,
      citation: med.citation,
    };
  });

  const redFlags: string[] = [];
  for (const a of allergyAlerts) {
    redFlags.push(`Dị ứng thuốc (${a.matchType === 'direct' ? 'trực tiếp' : 'chéo'}): ${a.matchedMedication}`);
  }
  for (const i of analysis.interactions.filter((x) => x.severity === 'critical' || x.severity === 'major')) {
    redFlags.push(`Tương tác ${i.severity.toUpperCase()}: ${i.pair.join(' + ')}`);
  }
  for (const c of analysis.contraindications) {
    redFlags.push(`Chống chỉ định (${c.condition}): ${c.medication}`);
  }
  for (const d of dosageChecks.filter((x) => x.status !== 'pass')) {
    redFlags.push(`Liều lượng (${d.medication}): ${d.prescribedDailyMg} mg/ngày vs trần ${d.adjustedMaxDailyMg} mg/ngày`);
  }

  const citations = Array.from(
    new Set([
      ...analysis.detectedMedications.map((m) => m.citation),
      ...analysis.interactions.map((i) => i.citation),
      ...analysis.contraindications.map((c) => c.citation),
      ...allergyAlerts.map((a) => a.citation),
    ])
  );

  return {
    patientContext,
    chiefDiagnoses: analysis.detectedConditions,
    extractedLabs,
    medicationRegimen,
    redFlags,
    citations,
  };
}

export function buildClinicalHandoverDocument(params: {
  rawText: string;
  allergies?: string[];
  persona: ClinicalPersonaMode;
  metrics: ClinicalMetricsResult;
  hepaticStatus: HepaticImpairmentStage;
  analysis: ClinicalAnalysisResult;
  allergyAlerts: AllergyAlertFinding[];
  dosageChecks: DosageCrossCheckFinding[];
  clearanceComparison: DosageClearanceDatum[];
  emrSummary: EmrSummary;
  maskedPii: MaskedPiiResult;
}): ClinicalHandoverDocument {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const title = 'BÁO CÁO BÀN GIAO LÂM SÀNG & KIỂM CHỨNG AN TOÀN THUỐC';
  const lines: string[] = [
    `# ${title}`,
    `**Ngày tạo:** ${dateStamp} | **Chế độ hiển thị:** ${params.persona === 'patient' ? 'Người bệnh' : 'Bác sĩ chuyên môn'} | **Bảo mật PII cục bộ:** Đã ẩn ${params.maskedPii.maskedCount} trường nhạy cảm`,
    '',
    '## 1. Tóm tắt Bệnh án Điện tử (EMR Summary)',
    `- **Ngữ cảnh bệnh nhân:** ${params.emrSummary.patientContext}`,
    `- **Chẩn đoán / Bối cảnh bệnh lý:** ${params.emrSummary.chiefDiagnoses.length > 0 ? params.emrSummary.chiefDiagnoses.join('; ') : 'Chưa ghi nhận bệnh nền đặc hiệu'}`,
    `- **Chức năng thận / gan:** eGFR (CKD-EPI 2021) = ${params.metrics.egfrCkdEpi2021 ?? 'N/A'} mL/phút/1.73m² (${params.metrics.ckdStage ?? 'N/A'}) | CrCl = ${params.metrics.crclCockcroftGault ?? 'N/A'} mL/phút | Gan = ${params.hepaticStatus.toUpperCase()}`,
  ];

  if (params.metrics.bmi || params.metrics.mapMmHg) {
    lines.push(
      `- **Sinh hiệu & Nhân trắc:** BMI = ${params.metrics.bmi ?? 'N/A'} (${params.metrics.bmiAsiaClass ?? 'N/A'}) | MAP = ${params.metrics.mapMmHg ?? 'N/A'} mmHg (${params.metrics.bpStage ?? 'N/A'})`
    );
  }

  if (params.emrSummary.extractedLabs.length > 0) {
    lines.push(
      `- **Chỉ số trích xuất từ bệnh án:** ${params.emrSummary.extractedLabs.map((l) => `${l.label}: ${l.value}${l.unit ? ` ${l.unit}` : ''} [${l.flag}]`).join(' | ')}`
    );
  }

  lines.push('', '### Danh mục thuốc hiện tại');
  if (params.emrSummary.medicationRegimen.length > 0) {
    lines.push('| Thuốc (Hoạt chất) | Nhóm dược lý | Liều ghi nhận | Tài liệu tham chiếu |');
    lines.push('| --- | --- | --- | --- |');
    for (const item of params.emrSummary.medicationRegimen) {
      lines.push(`| ${item.medication} | ${item.pharmacologicClass} | ${item.doseSummary} | ${item.citation} |`);
    }
  } else {
    lines.push('- Chưa trích xuất được tên thuốc chuẩn hóa trong ghi chú.');
  }

  lines.push('', '## 2. Màng lọc Dị ứng & Phản ứng chéo');
  if (params.allergyAlerts.length > 0) {
    for (const alert of params.allergyAlerts) {
      lines.push(
        `- **[${alert.severity.toUpperCase()} - ${alert.matchType === 'direct' ? 'DỊ ỨNG TRỰC TIẾP' : 'PHẢN ỨNG CHÉO'}]** ${alert.matchedMedication} (từ tiền sử "${alert.allergenInput}"): ${alert.mechanism} Khuyến nghị: ${alert.recommendation} _(Nguồn: ${alert.citation})_`
      );
    }
  } else {
    lines.push('- Không phát hiện xung đột dị ứng thuốc trực tiếp hoặc phản ứng chéo trong dữ liệu đã nhập.');
  }

  lines.push('', '## 3. Tương tác thuốc & Chống chỉ định (GraphRAG có trích dẫn)');
  if (
    params.analysis.interactions.length === 0 &&
    params.analysis.contraindications.length === 0 &&
    params.analysis.duplicateTherapies.length === 0
  ) {
    lines.push('- Không phát hiện tương tác thuốc hoặc chống chỉ định nghiêm trọng trong đồ thị dược lý.');
  } else {
    for (const inter of params.analysis.interactions) {
      lines.push(
        `- **[${inter.severity.toUpperCase()}] ${inter.pair.join(' + ')}**: ${inter.mechanism} | Đường suy luận: ${inter.multiHopPath} | Khuyến nghị: ${inter.recommendation} _(Nguồn: ${inter.citation})_`
      );
    }
    for (const c of params.analysis.contraindications) {
      lines.push(
        `- **[${c.severity.toUpperCase()}] ${c.medication} ↔ ${c.condition}**: ${c.multiHopPath} | Khuyến nghị: ${c.recommendation} _(Nguồn: ${c.citation})_`
      );
    }
    for (const dup of params.analysis.duplicateTherapies) {
      lines.push(
        `- **[${dup.severity.toUpperCase()}] Trùng nhóm/hoạt chất (${dup.sharedEntity})**: ${dup.medications.join(', ')} — ${dup.recommendation} _(Nguồn: ${dup.citation})_`
      );
    }
  }

  lines.push('', '## 4. Kiểm chứng chéo Liều lượng theo Độ thanh thải Thận/Gan');
  lines.push('| Thuốc | Liều kê (mg/ngày) | Trần chuẩn (mg/ngày) | Trần hiệu chỉnh (mg/ngày) | Trạng thái |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const row of params.clearanceComparison) {
    const check = params.dosageChecks.find((d) => d.medication.startsWith(row.drug));
    const statusText = check
      ? check.status === 'pass'
        ? 'Đạt chuẩn'
        : check.status === 'adjust_needed'
        ? 'Cần giảm liều'
        : check.status === 'contraindicated'
        ? 'Chống chỉ định'
        : 'Vượt ngưỡng tối đa'
      : 'Tham chiếu độ thanh thải';
    lines.push(
      `| ${row.drug} | ${row.prescribedMg ?? '—'} | ${row.standardLimitMg} | ${row.adjustedLimitMg} | ${statusText} |`
    );
  }

  lines.push('', '## 5. Tài liệu tham khảo & Lưu ý bàn giao');
  for (const ref of params.emrSummary.citations) {
    lines.push(`- ${ref}`);
  }
  lines.push(
    '',
    '> Lưu ý: Báo cáo bàn giao này được tạo từ hệ thống kiểm chứng dược lý & chỉ số lâm sàng hỗ trợ bác sĩ/người bệnh, không thay thế hoàn toàn quyết định thăm khám và kê đơn trực tiếp của bác sĩ điều trị.'
  );

  return {
    title,
    filenameBase: `Clinical_Handover_${dateStamp}`,
    markdown: lines.join('\n'),
  };
}

// ---------------------------------------------------------------------------
// 6. Intent Detection & Verified Context Builder for Chat Pipeline
// ---------------------------------------------------------------------------

export function detectMedicalIntent(prompt: string): boolean {
  const raw = String(prompt || '').trim();
  if (!raw) return false;

  const hasDrugOrMedEntity = extractClinicalEntities(raw).medications.length > 0;
  if (hasDrugOrMedEntity) return true;

  return /(?:^|[\s,.;:!?("'“])(y\s*tế|y\s*khoa|bác\s*sĩ|bệnh\s*án|bàn\s*giao|đơn\s*thuốc|toa\s*thuốc|tương\s*tác\s*thuốc|dị\s*ứng\s*thuốc|liều\s*lượng|dược\s*điển|dược\s*lý|triệu\s*chứng|chẩn\s*đoán|xét\s*nghiệm|huyết\s*áp|đường\s*huyết|hba1c|bmi|egfr|creatinine|crcl|child[\s-]?pugh|sốt\s*xuất\s*huyết|đái\s*tháo\s*đường|tiểu\s*đường|tăng\s*huyết\s*áp|suy\s*thận|suy\s*gan|loét\s*dạ\s*dày|hen\s*phế\s*quản|uống\s*thuốc|tác\s*dụng\s*phụ|chống\s*chỉ\s*định|icd-?10|clinical|medical|emr|prescription|allergy|drug\s*interaction|contraindication|dosage|symptom|vitals)(?=$|[\s,.;:!?)”"'])/i.test(
    raw
  );
}

export function buildMedicalContextPrompt(
  rawPrompt: string,
  maskedResult: MaskedPiiResult,
  persona: ClinicalPersonaMode = 'clinician'
): string {
  const safePrompt = maskedResult.maskedText || rawPrompt;
  const analysis = analyzeClinicalText(safePrompt);
  const emr = summarizeElectronicMedicalRecord(safePrompt);
  const crossCheck = crossCheckDosagesAndAllergies(safePrompt);
  const lines: string[] = [];

  lines.push(`[CHẾ ĐỘ Y TẾ LÂM SÀNG — EMR, GRAPHRAG & KIỂM CHỨNG LIỀU/DỊ ỨNG (${persona === 'patient' ? 'NGƯỜI BỆNH' : 'CHUYÊN MÔN / BÁC SĨ'})]:`);

  if (maskedResult.maskedCount > 0) {
    lines.push(
      `- Lá chắn ẩn danh cục bộ (Local Privacy Proxy): Đã tự động ẩn ${maskedResult.maskedCount} thông tin nhạy cảm (${maskedResult.detectedTypes.join(', ')}) trước khi gửi lên Cloud API.`
    );
  }

  if (emr.chiefDiagnoses.length > 0 || emr.extractedLabs.length > 0 || emr.medicationRegimen.length > 0) {
    lines.push(
      `- Tóm tắt bệnh án điện tử (EMR): ${emr.patientContext}${emr.chiefDiagnoses.length > 0 ? ` | Chẩn đoán: ${emr.chiefDiagnoses.join(', ')}` : ''}${emr.extractedLabs.length > 0 ? ` | Chỉ số: ${emr.extractedLabs.map((l) => `${l.label} ${l.value}${l.unit || ''}`).join(', ')}` : ''}${emr.medicationRegimen.length > 0 ? ` | Phác đồ (${emr.medicationRegimen.length}): ${emr.medicationRegimen.map((m) => `${m.medication} [${m.doseSummary}]`).join('; ')}` : ''}.`
    );
  }

  if (analysis.detectedMedications.length > 0) {
    lines.push(
      `- Thực thể thuốc trích xuất (${analysis.detectedMedications.length}): ${analysis.detectedMedications
        .map((m) => `${m.genericName} [${m.pharmacologicClass}]`)
        .join('; ')}.`
    );
  }

  if (crossCheck.allergyAlerts.length > 0) {
    lines.push('- Cảnh báo dị ứng & phản ứng chéo thuốc:');
    for (const a of crossCheck.allergyAlerts) {
      lines.push(
        `  • [${a.severity.toUpperCase()} | ${a.matchType === 'direct' ? 'TRỰC TIẾP' : 'PHẢN ỨNG CHÉO'}] ${a.matchedMedication} (dị ứng nền: ${a.allergenInput}): ${a.mechanism} | Khuyến nghị: ${a.recommendation} [Nguồn: ${a.citation}]`
      );
    }
  }

  if (crossCheck.dosageChecks.length > 0) {
    lines.push('- Kiểm chứng chéo liều lượng:');
    for (const d of crossCheck.dosageChecks) {
      lines.push(
        `  • [${d.status.toUpperCase()}] ${d.medication}: liều kê ${d.prescribedDailyMg} mg/ngày | trần chuẩn ${d.standardMaxDailyMg} mg/ngày | trần hiệu chỉnh thận/gan ${d.adjustedMaxDailyMg} mg/ngày — ${d.reason} [Nguồn: ${d.citation}]`
      );
    }
  }

  if (analysis.interactions.length > 0) {
    lines.push('- Cảnh báo tương tác thuốc từ Đồ thị tri thức (GraphRAG):');
    for (const item of analysis.interactions) {
      lines.push(
        `  • [${item.severity.toUpperCase()} | Độ tin cậy: ${item.confidence}] ${item.pair.join(' + ')}: ${item.mechanism} | Suy luận: ${item.multiHopPath} | Khuyến nghị: ${item.recommendation} [Nguồn: ${item.citation}]`
      );
    }
  }

  if (analysis.contraindications.length > 0) {
    lines.push('- Cảnh báo chống chỉ định thuốc – bệnh nền:');
    for (const c of analysis.contraindications) {
      lines.push(
        `  • [${c.severity.toUpperCase()} | Độ tin cậy: ${c.confidence}] ${c.medication} ↔ ${c.condition}: ${c.multiHopPath} | Khuyến nghị: ${c.recommendation} [Nguồn: ${c.citation}]`
      );
    }
  }

  if (analysis.duplicateTherapies.length > 0) {
    lines.push('- Cảnh báo trùng hoạt chất / trùng nhóm điều trị:');
    for (const d of analysis.duplicateTherapies) {
      lines.push(
        `  • [${d.severity.toUpperCase()}] ${d.sharedEntity} (${d.medications.join(', ')}): ${d.recommendation} [Nguồn: ${d.citation}]`
      );
    }
  }

  lines.push(
    persona === 'patient'
      ? '- Yêu cầu trả lời (Chế độ Người bệnh): Tóm tắt rõ bệnh án/đơn thuốc bằng tiếng Việt dễ hiểu, nêu rõ cảnh báo dị ứng, liều dùng và tương tác thuốc cần lưu ý, dấu hiệu nguy hiểm cần đi khám ngay, gắn nhãn độ tin cậy [Cao / Trung bình / Cần bác sĩ xác nhận] và trích dẫn nguồn y văn chuẩn.'
      : '- Yêu cầu trả lời (Chế độ Chuyên gia / Bác sĩ): Xuất tóm tắt bệnh án điện tử có cấu trúc (Chẩn đoán, Sinh hiệu/CLS, Phác đồ hiện tại), kiểm chứng chéo liều lượng theo chức năng thận/gan, cảnh báo dị ứng chéo và tương tác dược động/dược lực đa bước kèm mã ICD-10 và trích dẫn Dược thư QGVN / Bộ Y tế / WHO / FDA / KDIGO. Không bịa đặt số liệu xét nghiệm nếu người dùng chưa cung cấp.'
  );
  lines.push(
    '- Khi vẽ biểu đồ so sánh liều dùng hoặc chỉ số xét nghiệm, BẮT BUỘC xuất khối ```recharts theo đúng mẫu JSON chuẩn (số thuần trong `data`, khớp 100% khóa `xAxis` và `series`): `{"type":"grouped_bar","title":"So sánh Liều Dùng (mg/ngày)","xAxis":"name","series":["Liều hiện tại","Liều hiệu chỉnh"],"data":[{"name":"Metformin","Liều hiện tại":2000,"Liều hiệu chỉnh":1000}]}`.'
  );
  lines.push('- Luôn nhắc ngắn gọn ở cuối rằng thông tin chỉ hỗ trợ tham khảo lâm sàng, không thay thế quyết định khám/kê đơn trực tiếp của bác sĩ.');

  return lines.join('\n');
}
