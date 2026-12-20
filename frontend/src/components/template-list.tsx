"use client";

import { Play } from "lucide-react";
import { motion } from "motion/react";
import { GlassPanel } from "@/components/glass-panel";
import { Button } from "@/components/ui/button";
import { buildThumbnailUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ParseUrlDialog } from "@/components/parse-url-dialog";
import type { ParsedBadgeLink } from "@/lib/url-parser";
import type { TemplateMetadata } from "@/types/template";
import React from "react";

export interface TemplateListProps {
  templates: TemplateMetadata[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenParsed?: (parsed: ParsedBadgeLink) => string | null;
  className?: string;
}

export function TemplateList({
  templates,
  selectedId,
  onSelect,
  loading,
  error,
  onRetry,
  onOpenParsed,
  className,
}: TemplateListProps) {
  const [parseOpen, setParseOpen] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const animateCB = React.useCallback((time: number) => {
    if (panelRef.current) {
      const animTime = time / 1000.0;
      const transformArgs = [
        "perspective(500px)",
        `rotate3d(0, 1, 0, ${10.0 + Math.sin(animTime) * 2.0}deg)`,
        `rotate3d(1, 0, 0, ${Math.sin(animTime * 1.5 + 0.2) * 2.0}deg)`,
        `rotate3d(0, 0, 1, ${Math.sin(animTime * 0.8 + 0.8) * 2.0}deg)`,
      ];
      panelRef.current.style.transform = transformArgs.join(" ");
    }
  }, []);
  React.useEffect(() => {
    let stateData = {
      shouldStop: false,

      rotateX: 0.0,
      rotateY: 0.0,
      rotateZ: 0.0,
      translateX: 0.0,
      translateY: 0.0,
      translateZ: 0.0,
    };
    let animate = (time: number) => {
      animateCB(time);
      if (!stateData.shouldStop) window.requestAnimationFrame(animate);
    };
    window.requestAnimationFrame(animate);
    return () => {
      stateData.shouldStop = true;
    };
  }, [animateCB]);

  return (
    <GlassPanel
      className={cn(
        "flex w-full flex-col gap-4 p-5 sm:w-90 max-h-full",
        className,
      )}
      ref={panelRef}
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Templates</h2>
          <p className="text-xs text-neutral-400">Join in!</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Parse URL"
          onClick={() => setParseOpen(true)}
        >
          Parse URL
        </Button>
      </header>

      <ParseUrlDialog
        open={parseOpen}
        onClose={() => setParseOpen(false)}
        onOpenTemplate={onOpenParsed ?? (() => "Template opening is unavailable")}
        templates={templates.map((template) => template.id)}
      />

      {loading ? (
        <p role="status" className="text-sm text-neutral-400">
          Loading templates…
        </p>
      ) : error ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-sm text-red-300">{error}</p>
          <Button type="button" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : templates.length === 0 ? (
        <p className="text-sm text-neutral-400">No templates available</p>
      ) : (
        <div className="flex flex-col gap-3 overflow-y-auto pr-1">
          {templates.map((template, index) => {
            const selected = template.id === selectedId;
            return (
              <motion.div
                key={template.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: index * 0.04 }}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3",
                  selected && "border-white/40 bg-white/10",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{template.id}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={buildThumbnailUrl(template.id, template)}
                    alt={`${template.id} preview`}
                    width={80}
                    height={40}
                    className="mt-2 h-10 w-20 rounded-md object-contain"
                  />
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label={`Use ${template.id}`}
                  aria-pressed={selected}
                  onClick={() => onSelect(template.id)}
                >
                  <Play className="size-4 fill-current" />
                </Button>
              </motion.div>
            );
          })}
        </div>
      )}
    </GlassPanel>
  );
}
