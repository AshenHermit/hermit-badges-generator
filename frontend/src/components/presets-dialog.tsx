"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Preset } from "@/types/template";

export interface PresetsDialogProps {
  open: boolean;
  onClose: () => void;
  presets: Preset[];
  /** Returns an error message when the preset cannot be applied, or `null` on success. */
  onLoad: (preset: Preset) => string | null;
}

export function PresetsDialog({
  open,
  onClose,
  presets,
  onLoad,
}: PresetsDialogProps) {
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleLoad = (preset: Preset) => {
    const error = onLoad(preset);
    setLoadError(error);
    if (!error) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Presets"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 rounded-2xl"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-neutral-950 p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Presets</h2>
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

        {presets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No presets available for this badge.</p>
        ) : (
          <ul className="space-y-2">
            {presets.map((preset) => (
              <li
                key={preset.slug}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{preset.name}</p>
                  <p className="text-xs text-muted-foreground">{preset.slug}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{preset.description}</p>
                </div>
                <Button type="button" onClick={() => handleLoad(preset)}>
                  Load
                </Button>
              </li>
            ))}
          </ul>
        )}

        {loadError && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {loadError}
          </p>
        )}
      </div>
    </div>
  );
}
