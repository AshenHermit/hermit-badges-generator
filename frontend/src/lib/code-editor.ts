import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import { javascript } from "@codemirror/lang-javascript";
import type { Extension } from "@uiw/react-codemirror";
import { EditorView } from "@uiw/react-codemirror";
import { autocompletion } from "@codemirror/autocomplete";

const IDENTIFIER = /[A-Za-z_$][\w$]*/;
const IDENTIFIER_AT_END = /[A-Za-z_$][\w$]*$/;

export function buildCompletions(names: string[]): Completion[] {
  const seen = new Set<string>();
  const options: Completion[] = [];
  for (const raw of names) {
    const label = raw.trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    options.push({ label, type: "variable" });
  }
  return options;
}

export function completionSource(names: string[]) {
  const options = buildCompletions(names);
  return (context: CompletionContext): CompletionResult | null => {
    if (options.length === 0) return null;
    const word = context.matchBefore(IDENTIFIER_AT_END);
    if (!word && !context.explicit) return null;
    return {
      from: word ? word.from : context.pos,
      options,
      validFor: IDENTIFIER,
    };
  };
}

export function createCodeEditorExtensions(options: {
  names: string[];
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaInvalid?: boolean;
}): Extension[] {
  const extensions: Extension[] = [
    javascript(),
    autocompletion({ override: [completionSource(options.names)] }),
  ];

  const attributes: Record<string, string> = {
    "aria-label": options.ariaLabel ?? "Code editor",
    spellcheck: "false",
    autocapitalize: "off",
    autocorrect: "off",
  };
  if (options.ariaLabelledBy) {
    attributes["aria-labelledby"] = options.ariaLabelledBy;
  }
  if (options.ariaInvalid) {
    attributes["aria-invalid"] = "true";
  }
  extensions.push(EditorView.contentAttributes.of(attributes));
  return extensions;
}
