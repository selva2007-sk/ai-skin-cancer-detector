export interface ScanResult {
  id: string;
  timestamp: string;
  image_data: string;
  disease_name: string;
  confidence: number;
  description: string;
  precautions: string;
  model_used: string;
  patient_metadata?: {
    name?: string;
    age?: number;
    sex?: string;
    localization?: string;
  };
}

export interface SystemStats {
  totalScans: number;
  recentScans: ScanResult[];
  diseaseDistribution: { disease_name: string; count: number }[];
}

export type View = "home" | "history";

export interface DiseaseInfo {
  name: string;
  description: string;
  precautions: string[];
}
