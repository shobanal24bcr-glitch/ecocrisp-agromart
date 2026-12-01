import React from 'react';
import { Leaf, AlertTriangle, CheckCircle2, ShieldAlert, Clock, HelpCircle, Eye, Volume2, VolumeX } from 'lucide-react';
import { RecommendationCard } from './ProductRecommendationCard';
import type { DiagnosisResult } from './types';

const SEVERITY_STYLES: Record<string, string> = {
  Low: 'bg-green-100 text-green-700',
  Medium: 'bg-amber-100 text-amber-700',
  High: 'bg-red-100 text-red-700',
  None: 'bg-gray-100 text-gray-600',
};

interface DiagnosisCardProps {
  diagnosis: DiagnosisResult;
  onSpeak?: (text: string) => void;
  isSpeaking?: boolean;
}

export function DiagnosisCard({ diagnosis, onSpeak, isSpeaking }: DiagnosisCardProps) {
  const healthy = diagnosis.isHealthy;

  const handleReadout = () => {
    if (!onSpeak) return;
    const rec = diagnosis.recommendations?.[0];
    const isStore = rec && rec.isAvailableInStore !== false && rec.matchedProducts && rec.matchedProducts.length > 0;
    const recSpeech = rec
      ? isStore
        ? `Recommended EcoCrisp Product: ${rec.treatmentType}. ${rec.dosage ? `Dosage: ${rec.dosage}.` : ''} ${rec.applicationMethod ? `Application: ${rec.applicationMethod}.` : ''}`
        : `Recommended medicine name: ${rec.treatmentType}. Note: this medicine is not available in our store.`
      : '';
    const speechText = [
      `${diagnosis.plantName}.`,
      diagnosis.isHealthy ? 'Plant is healthy.' : `Diagnosed with ${diagnosis.diseaseName}.`,
      diagnosis.cause ? `Cause: ${diagnosis.cause}.` : '',
      diagnosis.cureTime ? `Estimated recovery period: ${diagnosis.cureTime}.` : '',
      recSpeech,
      diagnosis.treatmentSummary || '',
    ].filter(Boolean).join(' ');
    onSpeak(speechText);
  };

  return (
    <div className="rounded-2xl border border-green-100 bg-white p-3.5 space-y-3 shadow-sm">
      {/* Header: Plant & Disease Name + Audio Button */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center ${healthy ? 'bg-green-100' : 'bg-red-50'}`}>
            {healthy ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : <AlertTriangle className="w-5 h-5 text-red-500" />}
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900 flex items-center gap-1">
              <Leaf className="w-3.5 h-3.5 text-green-600" /> {diagnosis.plantName}
            </p>
            <p className="text-xs font-semibold text-emerald-700">{diagnosis.diseaseName}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1">
            {onSpeak && (
              <button
                type="button"
                onClick={handleReadout}
                title={isSpeaking ? 'Stop voice' : 'Listen with voice'}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] transition-all ${
                  isSpeaking
                    ? 'bg-green-100 text-green-800 font-bold animate-pulse ring-1 ring-green-400'
                    : 'text-gray-400 hover:text-green-700 hover:bg-green-50'
                }`}
              >
                {isSpeaking ? <VolumeX className="w-3 h-3 text-green-700" /> : <Volume2 className="w-3 h-3" />}
                <span>{isSpeaking ? 'ஒலிக்கிறது…' : 'கேளுங்கள்'}</span>
              </button>
            )}
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${SEVERITY_STYLES[diagnosis.severity] ?? SEVERITY_STYLES.None}`}>
              {diagnosis.severity}
            </span>
          </div>
          {diagnosis.confidence !== null && (
            <span className="text-[10px] text-gray-400">{diagnosis.confidence}% confidence</span>
          )}
        </div>
      </div>

      {/* Cure / Recovery Duration */}
      {diagnosis.cureTime && !healthy && (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50/90 border border-emerald-200/70 rounded-xl px-3 py-2 shadow-xs">
          <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Estimated Recovery Period: <strong className="text-emerald-900">{diagnosis.cureTime}</strong></span>
        </div>
      )}

      {/* Cause & Symptoms */}
      <div className="text-xs text-gray-700 space-y-2 bg-gray-50/70 p-2.5 rounded-xl border border-gray-100">
        {diagnosis.cause && (
          <p className="leading-relaxed">
            <span className="font-bold text-gray-900 flex items-center gap-1 mb-0.5">
              <HelpCircle className="w-3 h-3 text-amber-600" /> How It Occurred / Cause:
            </span>
            <span className="text-gray-600 pl-4 block">{diagnosis.cause}</span>
          </p>
        )}
        {diagnosis.symptoms && (
          <p className="leading-relaxed">
            <span className="font-bold text-gray-900 flex items-center gap-1 mb-0.5">
              <Eye className="w-3 h-3 text-blue-600" /> Visible Symptoms:
            </span>
            <span className="text-gray-600 pl-4 block">{diagnosis.symptoms}</span>
          </p>
        )}
      </div>

      {diagnosis.treatmentSummary && (
        <div className="flex items-start gap-1.5 text-xs bg-green-50/80 text-green-900 border border-green-200/60 rounded-xl p-2.5">
          <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0 text-green-700" />
          <p className="leading-tight">{diagnosis.treatmentSummary}</p>
        </div>
      )}

      {/* The Product or Medicine Recommendation */}
      {diagnosis.recommendations && diagnosis.recommendations.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[11px] font-bold text-gray-800 uppercase tracking-wide flex items-center gap-1">
            {diagnosis.recommendations[0]?.isAvailableInStore === false
              ? '💊 Recommended Medicine (External):'
              : '🌿 Recommended EcoCrisp Product:'}
          </p>
          {diagnosis.recommendations.slice(0, 1).map((rec, i) => (
            <RecommendationCard key={i} rec={rec} />
          ))}
        </div>
      )}
    </div>
  );
}
