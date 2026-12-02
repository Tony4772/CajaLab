import React, { useEffect, useState } from 'react';

interface DecimalInputProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (val: number) => void;
  className?: string;
  placeholder?: string;
}

function formatNum(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return String(rounded);
}

export const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  min = 0,
  max = 1200,
  onChange,
  className = '',
  placeholder,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatNum(value));

  useEffect(() => {
    if (!focused) {
      setDraft(formatNum(value));
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\s+/g, '');
    if (raw !== '' && !/^\d*([.,]\d*)?$/.test(raw)) {
      return;
    }
    setDraft(raw);

    if (raw === '' || raw === '.' || raw === ',' || raw.endsWith('.') || raw.endsWith(',')) {
      return;
    }
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
      onChange(Math.round(parsed * 100) / 100);
    }
  };

  const commit = () => {
    setFocused(false);
    const normalized = draft.replace(',', '.');
    const parsed = Number(normalized);
    if (draft === '' || Number.isNaN(parsed)) {
      setDraft(formatNum(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(parsed * 100) / 100));
    onChange(clamped);
    setDraft(formatNum(clamped));
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={handleChange}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
};
