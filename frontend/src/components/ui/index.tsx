import React, { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes, forwardRef } from 'react';
import { Loader2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode; fullWidth?: boolean;
}
const BUTTON_VARIANTS = {
  primary: 'bg-green-700 text-white hover:bg-green-800 disabled:bg-green-300',
  secondary: 'bg-green-50 text-green-700 border border-green-200 hover:bg-green-100',
  outline: 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50',
  ghost: 'bg-transparent text-gray-600 hover:bg-gray-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
};
const BUTTON_SIZES = { sm: 'px-3 py-1.5 text-xs rounded-lg', md: 'px-4 py-2.5 text-sm rounded-xl', lg: 'px-6 py-3.5 text-base rounded-xl' };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, icon, fullWidth, children, className = '', disabled, ...props }, ref) => (
    <button ref={ref} disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 select-none disabled:cursor-not-allowed disabled:opacity-60 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}>
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
    </button>
  )
);
Button.displayName = 'Button';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string; error?: string; hint?: string; leftIcon?: ReactNode; rightIcon?: ReactNode;
}
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, rightIcon, className = '', id, ...props }, ref) => {
    const inputId = id || `input-${Math.random().toString(36).slice(2)}`;
    return (
      <div className="w-full">
        {label && <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>}
        <div className="relative">
          {leftIcon && <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">{leftIcon}</div>}
          <input ref={ref} id={inputId}
            className={`w-full border rounded-xl px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 disabled:bg-gray-50 disabled:text-gray-400 transition-all ${error ? 'border-red-400 focus:ring-red-400/20 focus:border-red-400' : 'border-gray-200'} ${leftIcon ? 'pl-10' : ''} ${rightIcon ? 'pr-10' : ''} ${className}`}
            {...props} />
          {rightIcon && <div className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">{rightIcon}</div>}
        </div>
        {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
        {hint && !error && <p className="mt-1.5 text-xs text-gray-400">{hint}</p>}
      </div>
    );
  }
);
Input.displayName = 'Input';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { label?: string; error?: string; }
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className = '', id, ...props }, ref) => {
    const inputId = id || `textarea-${Math.random().toString(36).slice(2)}`;
    return (
      <div className="w-full">
        {label && <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>}
        <textarea ref={ref} id={inputId}
          className={`w-full border rounded-xl px-4 py-2.5 text-sm bg-white resize-none focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 transition-all ${error ? 'border-red-400' : 'border-gray-200'} ${className}`}
          {...props} />
        {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string; error?: string; options: { value: string; label: string }[];
}
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, options, className = '', id, ...props }, ref) => {
    const inputId = id || `select-${Math.random().toString(36).slice(2)}`;
    return (
      <div className="w-full">
        {label && <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>}
        <select ref={ref} id={inputId}
          className={`w-full border rounded-xl px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 ${error ? 'border-red-400' : 'border-gray-200'} ${className}`}
          {...props}>
          {options.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';

interface ToggleProps { value: boolean; onChange: () => void; label?: string; description?: string; disabled?: boolean; }
export function Toggle({ value, onChange, label, description, disabled }: ToggleProps) {
  return (
    <div
      onClick={!disabled ? onChange : undefined}
      className={`inline-flex items-start gap-3.5 select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <div
        role="switch"
        aria-checked={value}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${value ? 'bg-green-600' : 'bg-gray-200'}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${value ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </div>
      {(label || description) && (
        <div className="flex flex-col pt-0.5">
          {label && <p className="font-medium text-sm text-gray-800 leading-snug">{label}</p>}
          {description && <p className="text-xs text-gray-500 mt-0.5 leading-snug">{description}</p>}
        </div>
      )}
    </div>
  );
}

interface BadgeProps { children: ReactNode; className?: string; dot?: boolean; }
export function Badge({ children, className = '', dot }: BadgeProps) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${className}`}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}{children}
    </span>
  );
}

export function Spinner({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-10 h-10' };
  return <Loader2 className={`animate-spin text-green-600 ${s[size]} ${className}`} />;
}

export function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center"><Spinner size="lg" className="mx-auto mb-4" /><p className="text-sm text-gray-400">Loading Velan Traders...</p></div>
    </div>
  );
}

interface EmptyStateProps { icon: ReactNode; title: string; subtitle?: string; action?: ReactNode; className?: string; }
export function EmptyState({ icon, title, subtitle, action, className = '' }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center py-16 px-6 text-center ${className}`}>
      <div className="w-16 h-16 rounded-2xl bg-green-50 border border-green-100 flex items-center justify-center mb-4 text-green-400">{icon}</div>
      <p className="font-semibold text-gray-700 mb-1">{title}</p>
      {subtitle && <p className="text-sm text-gray-400 max-w-xs leading-relaxed">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

interface ModalProps { open: boolean; onClose: () => void; title?: string; children: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; }
const MODAL_SIZES = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-2xl' };
export function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }} transition={{ duration: 0.15 }}
            className={`relative bg-white rounded-2xl shadow-2xl w-full ${MODAL_SIZES[size]} overflow-hidden`}>
            {title && (
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <h2 className="font-bold text-gray-900">{title}</h2>
                <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-gray-100 transition-colors"><X className="w-4 h-4 text-gray-500" /></button>
              </div>
            )}
            <div className="p-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface CardProps { children: ReactNode; className?: string; padding?: boolean; hover?: boolean; onClick?: () => void; }
export function Card({ children, className = '', padding = true, hover, onClick }: CardProps) {
  return (
    <div onClick={onClick} className={`bg-white rounded-2xl border border-gray-100 shadow-sm ${padding ? 'p-5' : ''} ${hover ? 'hover:shadow-md transition-shadow cursor-pointer' : ''} ${className}`}>
      {children}
    </div>
  );
}

interface SectionHeaderProps { eyebrow?: string; title: string; subtitle?: string; action?: ReactNode; center?: boolean; }
export function SectionHeader({ eyebrow, title, subtitle, action, center }: SectionHeaderProps) {
  return (
    <div className={`flex flex-col ${center ? 'items-center text-center' : ''} ${action ? 'sm:flex-row sm:items-end sm:justify-between' : ''} gap-3 mb-10`}>
      <div>
        {eyebrow && <p className="text-green-600 text-xs font-semibold uppercase tracking-widest mb-2">{eyebrow}</p>}
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900" style={{ fontFamily: 'Georgia, serif' }}>{title}</h2>
        {subtitle && <p className="text-gray-500 mt-1.5 text-sm">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

interface ImgProps extends React.ImgHTMLAttributes<HTMLImageElement> { fallback?: string; }
export function Img({ fallback = 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=300&fit=crop', onError, ...props }: ImgProps) {
  return <img {...props} onError={(e) => { (e.currentTarget as HTMLImageElement).src = fallback; onError?.(e); }} />;
}

export function CustomerTierBadge({
  tier,
  size = 'sm',
  className = '',
}: {
  tier?: string;
  showIcon?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  if (!tier || tier === 'silver' || tier === 'normal' || tier.toLowerCase().includes('normal') || tier.toLowerCase().includes('user')) {
    return null;
  }
  const sizeClasses = {
    xs: 'text-[10px] px-1.5 py-0.5 rounded-md gap-0.5 font-medium',
    sm: 'text-[11px] px-2.5 py-0.5 rounded-full gap-1 font-medium',
    md: 'text-xs px-2.5 py-1 rounded-full gap-1.5 font-medium',
    lg: 'text-sm px-3.5 py-1.5 rounded-xl gap-2 font-medium',
  };

  return (
    <span
      className={`inline-flex items-center border bg-green-50 text-green-800 border-green-200 select-none uppercase ${sizeClasses[size]} ${className}`}
    >
      <span>{tier}</span>
    </span>
  );
}

export * from './PasswordStrengthMeter';
