"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { GeneratorPanel } from "@/components/generator-panel";
import { TemplateList } from "@/components/template-list";
import {
  useGenerator,
  type GeneratorInitialState,
} from "@/hooks/use-generator";
import { getTemplate, listTemplates } from "@/lib/api";
import {
  parseGenerateUrl,
  validateParsedLink,
  type ParsedBadgeLink,
} from "@/lib/url-parser";
import type { TemplateMetadata } from "@/types/template";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DocsButton } from "@/components/docs-button";

function SelectedGenerator({
  template,
  initialState,
  parseErrors,
  onOpenParsed,
}: {
  template: TemplateMetadata | null;
  initialState?: GeneratorInitialState;
  parseErrors?: string[];
  onOpenParsed: (parsed: ParsedBadgeLink) => string | null;
}) {
  const generator = useGenerator(template, initialState);
  return (
    <GeneratorPanel
      template={template}
      generator={generator}
      parseErrors={parseErrors}
      onOpenParsed={onOpenParsed}
    />
  );
}

interface PendingApply {
  templateId: string;
  state: GeneratorInitialState;
  errors: string[];
}

function HomeContent() {
  const searchParams = useSearchParams();
  const urlParam = searchParams?.get("url") ?? null;

  const [templates, setTemplates] = useState<TemplateMetadata[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applyNonce, setApplyNonce] = useState(0);
  const [pending, setPending] = useState<PendingApply | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const urlAppliedRef = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const ids = await listTemplates(signal);
      const result = await Promise.all(
        ids.map((id) => getTemplate(id, signal)),
      );
      if (signal?.aborted) return;
      setTemplates(result);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof Error ? err.message : "Failed to load templates");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (urlAppliedRef.current || loading || templates.length === 0 || !urlParam) {
      return;
    }
    urlAppliedRef.current = true;
    const parsed = parseGenerateUrl(urlParam);
    const template = templates.find((item) => item.id === parsed.template);
    if (!template) {
      setParseErrors([
        ...parsed.errors,
        parsed.template
          ? `Template not found: ${parsed.template}`
          : "Template not found",
      ]);
      return;
    }
    const validated = validateParsedLink(parsed, template);
    setSelectedId(template.id);
    setPending({
      templateId: template.id,
      state: {
        values: validated.values,
        format: parsed.format,
        height: parsed.height,
        animation: validated.animation,
        processorConfig: validated.processorConfig,
      },
      errors: validated.errors,
    });
    setParseErrors(validated.errors);
    setApplyNonce((value) => value + 1);
  }, [loading, templates, urlParam]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId(id);
    setPending(null);
    setParseErrors([]);
  }, []);

  const handleOpenParsed = useCallback(
    (parsed: ParsedBadgeLink): string | null => {
      const template = templates.find((item) => item.id === parsed.template);
      if (!template) {
        return `Template not found: ${parsed.template || "(empty)"}`;
      }
      const validated = validateParsedLink(parsed, template);
      setSelectedId(template.id);
      setPending({
        templateId: template.id,
        state: {
          values: validated.values,
          format: parsed.format,
          height: parsed.height,
          animation: validated.animation,
          processorConfig: validated.processorConfig,
        },
        errors: validated.errors,
      });
      setParseErrors(validated.errors);
      setApplyNonce((value) => value + 1);
      return null;
    },
    [templates],
  );

  const selected = templates.find((item) => item.id === selectedId) ?? null;
  const activePending =
    pending && selected && pending.templateId === selected.id
      ? pending
      : null;

  return (
    <main className="relative z-10 mx-auto  min-h-screen max-h-screen w-full max-w-6xl  px-4 py-10 grid grid-cols-1 items-start gap-6 sm:grid-cols-[22rem_1fr]">
      <div className="grid grid-rows-[auto_1fr] gap-8 h-full">
        <div className="flex items-center justify-center relative">
          <Link href={"/"} aria-label="Home">
            <video width="200" height="200" autoPlay loop muted playsInline>
              <source
                src="/stickers/garisson_the_badge_cat_sticker.webm"
                type="video/webm"
              />
            </video>
          </Link>
          <DocsButton/>
        </div>
        <div className="relative h-full">
          <TemplateList
            templates={templates}
            selectedId={selectedId}
            onSelect={handleSelect}
            loading={loading}
            error={error}
            onRetry={() => void load()}
            onOpenParsed={handleOpenParsed}
            className="absolute w-full h-full"
          />
        </div>
      </div>
      <SelectedGenerator
        key={`${selected?.id ?? "none"}:${applyNonce}`}
        template={selected}
        initialState={activePending?.state}
        parseErrors={parseErrors}
        onOpenParsed={handleOpenParsed}
      />
    </main>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}
