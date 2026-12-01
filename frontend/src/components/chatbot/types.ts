export interface MatchedProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  mrp: number;
  stock: number;
  image: string | null;
  manufacturer: string;
  packSize: string;
}

export interface AiRecommendation {
  treatmentType: string;
  isAvailableInStore?: boolean;
  reason: string;
  dosage: string;
  applicationMethod: string;
  frequency: string;
  precautions: string;
  searchKeywords: string[];
  matchedProducts: MatchedProduct[];
}

export interface DiagnosisResult {
  plantName: string;
  isHealthy: boolean;
  diseaseName: string;
  confidence: number | null;
  cause: string;
  cureTime?: string;
  symptoms: string;
  severity: 'Low' | 'Medium' | 'High' | 'None';
  prevention: string;
  treatmentSummary: string;
  recommendations: AiRecommendation[];
}

export interface ChatReply {
  reply: string;
  recommendations: AiRecommendation[];
}

export type ChatMessage =
  | { id: string; role: 'user'; kind: 'text'; text: string }
  | { id: string; role: 'user'; kind: 'image'; imagePreviewUrl: string; note?: string }
  | { id: string; role: 'assistant'; kind: 'text'; text: string; recommendations?: AiRecommendation[] }
  | { id: string; role: 'assistant'; kind: 'diagnosis'; diagnosis: DiagnosisResult }
  | { id: string; role: 'assistant'; kind: 'error'; text: string };
