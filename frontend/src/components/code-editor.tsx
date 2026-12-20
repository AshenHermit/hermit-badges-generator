"use client";

import CodeMirror from "@uiw/react-codemirror";
import { useMemo } from "react";

import { createCodeEditorExtensions } from "@/lib/code-editor";

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  names?: string[];
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  invalid?: boolean;
  minHeight?: string;
  className?: string;
}

export function CodeEditor({
  value,
  onChange,
  names = [],
  placeholder,
  ariaLabel,
  ariaLabelledBy,
  invalid = false,
  minHeight = "5rem",
  className,
}: CodeEditorProps) {
  const extensions = useMemo(
    () =>
      createCodeEditorExtensions({
        names,
        ariaLabel,
        ariaLabelledBy,
        ariaInvalid: invalid,
      }),
    // names may be a fresh array each render; key on its contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [names.join("\u0000"), ariaLabel, ariaLabelledBy, invalid],
  );

  return (
    <div
      className={
        "overflow-hidden rounded-md border border-input bg-transparent shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30 " +
        (className ?? "")
      }
      aria-invalid={invalid ? true : undefined}
    >
      <CodeMirror
        value={value}
        onChange={onChange}
        extensions={extensions}
        placeholder={placeholder}
        theme="dark"
        minHeight={minHeight}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          highlightActiveLine: true,
          autocompletion: false,
        }}
        className="font-mono text-xs [&_.cm-editor]:bg-transparent [&_.cm-gutters]:border-white/10 [&_.cm-gutters]:bg-transparent [&_.cm-content]:font-mono [&_.cm-content]:text-xs [&_.cm-scroller]:font-mono"
      />
    </div>
  );
}
