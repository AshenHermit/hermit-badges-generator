"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  parseGenerateUrl,
  type ParsedBadgeLink,
} from "@/lib/url-parser";

export interface ParseUrlDialogProps {
  open: boolean;
  onClose: () => void;
  /** Opens a template and applies the parsed link. Returns error when template is unknown. */
  onOpenTemplate: (parsed: ParsedBadgeLink) => string | null;
  templates: string[];
}

function StatsView({
  parsed,
  onOpen,
  templateMissing,
}: {
  parsed: ParsedBadgeLink;
  onOpen: () => void;
  templateMissing: boolean;
}) {
  const { stats } = parsed;
  return (
    <div className="space-y-3 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">template</dt>
        <dd className="break-all font-mono">{stats.template || "—"}</dd>
        <dt className="text-muted-foreground">format</dt>
        <dd className="font-mono">{stats.format}</dd>
        <dt className="text-muted-foreground">height</dt>
        <dd className="font-mono">{stats.height}</dd>
        <dt className="text-muted-foreground">animation</dt>
        <dd className="font-mono">{stats.animation || "—"}</dd>
        <dt className="text-muted-foreground">params</dt>
        <dd className="break-all font-mono">
          {stats.params.length
            ? stats.params.map((p) => `${p.name}=${p.value}`).join(", ")
            : "—"}
        </dd>
        <dt className="text-muted-foreground">datasources</dt>
        <dd className="break-all font-mono">
          {stats.datasources.length
            ? stats.datasources.map((ds) => ds.name).join(", ")
            : "—"}
        </dd>
        <dt className="text-muted-foreground">code</dt>
        <dd className="font-mono">{stats.hasCode ? "yes" : "no"}</dd>
        <dt className="text-muted-foreground">expressionMode</dt>
        <dd className="font-mono">{stats.hasExpressionMode ? "yes" : "no"}</dd>
        <dt className="text-muted-foreground">expressions</dt>
        <dd className="font-mono">{stats.hasExpressions ? "yes" : "no"}</dd>
      </dl>

      {parsed.errors.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-red-300">
          {parsed.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <Button
          type="button"
          disabled={!stats.template || templateMissing}
          onClick={onOpen}
        >
          Открыть
        </Button>
        {templateMissing && (
          <span className="text-xs text-red-300">Template not found</span>
        )}
      </div>
    </div>
  );
}

export function ParseUrlDialog({
  open,
  onClose,
  onOpenTemplate,
  templates,
}: ParseUrlDialogProps) {
  const [raw, setRaw] = useState("");
  const parsed = useMemo(
    () => (raw.trim() ? parseGenerateUrl(raw) : null),
    [raw],
  );
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const templateMissing =
    !!parsed &&
    parsed.template !== "" &&
    templates.length > 0 &&
    !templates.includes(parsed.template);

  const handleOpen = () => {
    if (!parsed) return;
    const error = onOpenTemplate(parsed);
    setOpenError(error);
    if (!error) {
      setRaw("");
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Parse URL"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-neutral-950 p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Parse URL</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="parse-url-input">Generate URL</Label>
            <Textarea
              id="parse-url-input"
              value={raw}
              onChange={(event) => {
                setRaw(event.target.value);
                setOpenError(null);
              }}
              className="max-h-0"
              placeholder="http://localhost:3000/api/v1/generate?template=..."
              rows={3}
            />
          </div>

          {parsed && (
            <StatsView
              parsed={parsed}
              onOpen={handleOpen}
              templateMissing={templateMissing}
            />
          )}
          {openError && (
            <p role="alert" className="text-sm text-red-300">
              {openError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
