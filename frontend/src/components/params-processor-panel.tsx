"use client";

import { Button } from "@/components/ui/button";
import { CodeEditor } from "@/components/code-editor";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { declareNames } from "@/lib/params-evaluator";
import type { ProcessorConfig } from "@/types/params-processor";

export interface ParamsProcessorPanelProps {
  config: ProcessorConfig;
  onConfigChange: (next: ProcessorConfig) => void;
  errors?: Record<string, string>;
  loading?: boolean;
}

function nextId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ds-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ParamsProcessorPanel({
  config,
  onConfigChange,
  errors = {},
  loading = false,
}: ParamsProcessorPanelProps) {
  const patch = (partial: Partial<ProcessorConfig>) =>
    onConfigChange({ ...config, ...partial });

  return (
    <section className="space-y-4 rounded-xl border border-white/10 bg-black/10 p-3">
      <div>
        <h2 className="text-sm font-medium">Params processor</h2>
        <p className="text-xs text-muted-foreground">
          Datasources and code are evaluated by the backend when the badge is generated. Config is stored in the URL.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Datasources{loading ? " (loading…)" : ""}</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              patch({
                datasources: [
                  ...config.datasources,
                  { id: nextId(), name: "", url: "" },
                ],
              })
            }
          >
            Add datasource
          </Button>
        </div>
        {config.datasources.map((ds, index) => (
          <div key={ds.id} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
            <Input
              aria-label={`Datasource ${index + 1} name`}
              value={ds.name}
              placeholder="name"
              onChange={(event) => {
                const datasources = config.datasources.map((item, i) =>
                  i === index ? { ...item, name: event.target.value } : item,
                );
                patch({ datasources });
              }}
            />
            <Input
              aria-label={`Datasource ${index + 1} url`}
              value={ds.url}
              placeholder="https://…"
              onChange={(event) => {
                const datasources = config.datasources.map((item, i) =>
                  i === index ? { ...item, url: event.target.value } : item,
                );
                patch({ datasources });
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove datasource ${index + 1}`}
              onClick={() =>
                patch({
                  datasources: config.datasources.filter((_, i) => i !== index),
                })
              }
            >
              ×
            </Button>
            {errors[ds.name] ? (
              <p className="text-xs text-destructive sm:col-span-3">{errors[ds.name]}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <Label id="processor-code-label">Code</Label>
        <CodeEditor
          value={config.code}
          onChange={(code) => patch({ code })}
          names={["datasources", ...declareNames(config.code)]}
          placeholder="let deployState = datasources[…].root.getElementsByTagName('text')[1].textContent;"
          ariaLabel="processor code"
          ariaLabelledBy="processor-code-label"
          invalid={Boolean(errors.__code__)}
          minHeight="8rem"
        />
        {errors.__code__ ? (
          <p className="text-xs text-destructive" role="alert">{errors.__code__}</p>
        ) : null}
      </div>
    </section>
  );
}
