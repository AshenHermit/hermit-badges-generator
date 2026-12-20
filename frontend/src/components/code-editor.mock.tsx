import type { ReactNode } from "react";

/**
 * Lightweight CodeMirror stand-in for jsdom tests.
 * Renders a real <textarea> so tests can assert values and fire change events
 * while still exposing the same props the components pass to CodeMirror.
 */
export function CodeEditorMock({
  value,
  onChange,
  placeholder,
  ariaLabel,
  ariaLabelledBy,
  invalid,
  names,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  invalid?: boolean;
  names?: string[];
  children?: ReactNode;
}) {
  return (
    <textarea
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-invalid={invalid ? true : undefined}
      data-names={(names ?? []).join(",")}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
