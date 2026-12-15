"use client";

import { useEffect, useRef, useState } from "react";

interface OptionsInputProps {
  value: string[];
  onChange: (options: string[]) => void;
  className?: string;
  placeholder?: string;
}

function parseOptions(text: string): string[] {
  return text
    .split(",")
    .map((option) => option.trim())
    .filter(Boolean);
}

/**
 * Text input for editing a list of options as comma-separated text.
 *
 * The raw text is kept in local state so separators and trailing whitespace
 * are not stripped while the user is still typing (e.g. right after a comma).
 */
export function OptionsInput({
  value,
  onChange,
  className = "form-input",
  placeholder = "Option 1, Option 2, Option 3",
}: OptionsInputProps) {
  const initialText = (value ?? []).join(", ");
  const [text, setText] = useState(initialText);
  const lastEmitted = useRef(initialText);

  useEffect(() => {
    const serialized = (value ?? []).join(", ");
    if (serialized !== lastEmitted.current) {
      lastEmitted.current = serialized;
      setText(serialized);
    }
  }, [value]);

  return (
    <input
      type="text"
      className={className}
      value={text}
      onChange={(e) => {
        const nextText = e.target.value;
        const options = parseOptions(nextText);
        setText(nextText);
        lastEmitted.current = options.join(", ");
        onChange(options);
      }}
      onBlur={() => {
        const normalized = parseOptions(text).join(", ");
        setText(normalized);
        lastEmitted.current = normalized;
      }}
      placeholder={placeholder}
    />
  );
}
