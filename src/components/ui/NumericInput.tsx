import { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  min?: number;
  max?: number;
  step?: string | number;
  fallback?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function NumericInput({
  value,
  onChangeValue,
  min = 0,
  max,
  step = 'any',
  fallback,
  placeholder,
  className = '',
  disabled = false,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(value));

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const clampValue = (rawNum: number): number => {
    let next = rawNum;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  return (
    <input
      type="number"
      step={step}
      min={min}
      max={max}
      placeholder={placeholder}
      disabled={disabled}
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const nextStr = e.target.value;
        setDraft(nextStr);
        const trimmed = nextStr.trim();
        if (!trimmed || trimmed === '-' || trimmed.endsWith('.')) return;
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed) && parsed >= 0) {
          onChangeValue(parsed);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const trimmed = draft.trim();
        const parsed = Number(trimmed);
        const next =
          trimmed === '' || !Number.isFinite(parsed)
            ? (fallback ?? min ?? 0)
            : clampValue(parsed);
        setDraft(String(next));
        if (next !== value) {
          onChangeValue(next);
        }
      }}
      className={className}
    />
  );
}
