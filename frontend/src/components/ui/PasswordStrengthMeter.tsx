import React from 'react';
import { Check, X, ShieldAlert, ShieldCheck } from 'lucide-react';

export interface PasswordCriteria {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export function checkPasswordStrength(password: string) {
  const criteria: PasswordCriteria = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecial: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password),
  };

  const passedCount = Object.values(criteria).filter(Boolean).length;

  let score = 0;
  let level: 'none' | 'weak' | 'fair' | 'good' | 'strong' = 'none';

  if (!password) {
    score = 0;
    level = 'none';
  } else if (password.length < 8) {
    score = 1;
    level = 'weak';
  } else if (passedCount <= 2) {
    score = 1;
    level = 'weak';
  } else if (passedCount === 3) {
    score = 2;
    level = 'fair';
  } else if (passedCount === 4) {
    score = 3;
    level = 'good';
  } else {
    score = 4;
    level = 'strong';
  }

  return { criteria, passedCount, score, level };
}

interface PasswordStrengthMeterProps {
  password?: string;
  lang?: 'en' | 'ta';
}

export function PasswordStrengthMeter({ password = '', lang = 'en' }: PasswordStrengthMeterProps) {
  if (!password) return null;

  const { criteria, score, level } = checkPasswordStrength(password);

  const getLabelInfo = () => {
    switch (level) {
      case 'weak':
        return {
          text: lang === 'ta' ? 'பலவீனமானது (Weak)' : 'Weak',
          color: 'text-red-700 bg-red-50 border-red-200',
          barColor: 'bg-red-500',
        };
      case 'fair':
        return {
          text: lang === 'ta' ? 'நடுத்தரமானது (Fair)' : 'Fair',
          color: 'text-amber-700 bg-amber-50 border-amber-200',
          barColor: 'bg-amber-500',
        };
      case 'good':
        return {
          text: lang === 'ta' ? 'நல்லது (Good)' : 'Good',
          color: 'text-blue-700 bg-blue-50 border-blue-200',
          barColor: 'bg-blue-500',
        };
      case 'strong':
        return {
          text: lang === 'ta' ? 'மிக வலுவானது (Strong)' : 'Strong',
          color: 'text-green-800 bg-green-50 border-green-200',
          barColor: 'bg-green-600',
        };
      default:
        return { text: '', color: '', barColor: 'bg-gray-200' };
    }
  };

  const info = getLabelInfo();

  const rules = [
    { key: 'minLength', label: lang === 'ta' ? 'குறைந்தது 8 எழுத்துகள்' : 'At least 8 characters', met: criteria.minLength },
    { key: 'hasUpper', label: lang === 'ta' ? 'ஒரு பெரிய எழுத்து (A-Z)' : 'Uppercase letter (A-Z)', met: criteria.hasUpper },
    { key: 'hasLower', label: lang === 'ta' ? 'ஒரு சிறிய எழுத்து (a-z)' : 'Lowercase letter (a-z)', met: criteria.hasLower },
    { key: 'hasNumber', label: lang === 'ta' ? 'ஒரு எண் (0-9)' : 'Number (0-9)', met: criteria.hasNumber },
    { key: 'hasSpecial', label: lang === 'ta' ? 'சிறப்பு எழுத்துகுறியீடு (!@#$)' : 'Special symbol (!@#$...)', met: criteria.hasSpecial },
  ];

  return (
    <div className="mt-2 space-y-2.5 p-3 rounded-xl bg-gray-50/80 border border-gray-100 transition-all animate-in fade-in duration-200">
      {/* Header with Strength Status */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-600 font-medium flex items-center gap-1.5">
          {score >= 4 ? (
            <ShieldCheck className="w-3.5 h-3.5 text-green-600" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
          )}
          {lang === 'ta' ? 'கடவுச்சொல் வலிமை:' : 'Password Strength:'}
        </span>
        <span className={`px-2 py-0.5 rounded-md font-bold text-[11px] border ${info.color}`}>
          {info.text}
        </span>
      </div>

      {/* 4-Segment Progress Bar */}
      <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full">
        {[1, 2, 3, 4].map((step) => {
          const isActive = score >= step;
          return (
            <div
              key={step}
              className={`h-full rounded-full transition-all duration-300 ${
                isActive ? info.barColor : 'bg-gray-200'
              }`}
            />
          );
        })}
      </div>

      {/* Real-time Checklist Criteria */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px]">
        {rules.map((rule) => (
          <div
            key={rule.key}
            className={`flex items-center gap-1.5 transition-colors ${
              rule.met ? 'text-green-700 font-semibold' : 'text-gray-400'
            }`}
          >
            {rule.met ? (
              <span className="w-3.5 h-3.5 rounded-full bg-green-100 text-green-700 flex items-center justify-center flex-shrink-0">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            ) : (
              <span className="w-3.5 h-3.5 rounded-full bg-gray-200/80 text-gray-400 flex items-center justify-center flex-shrink-0">
                <X className="w-2.5 h-2.5 stroke-[2.5]" />
              </span>
            )}
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
