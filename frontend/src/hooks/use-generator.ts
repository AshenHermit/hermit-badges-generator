"use client";

import {
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  buildAbsoluteGenerateUrl,
  buildAbsoluteHtmlUrl,
  buildGenerateSearch,
  defaultAnimation,
  defaultAnimationValues,
  defaultValues,
} from "@/lib/api";
import {
  EMPTY_PROCESSOR_CONFIG,
  encodeProcessorConfig,
  hasProcessorConfig,
} from "@/lib/processor-config";
import type { ProcessorConfig } from "@/types/params-processor";
import type {
  BadgeFormat,
  ParameterValues,
  TemplateMetadata,
} from "@/types/template";

const DEFAULT_HEIGHT = 60;
const WATCH = ['1', 'true', 'yes'].includes(
  (process.env.NEXT_PUBLIC_WATCH ?? '').trim().toLowerCase(),
);

export interface GeneratorApi {
  values: ParameterValues;
  format: BadgeFormat;
  height: number;
  animation: string;
  processorConfig: ProcessorConfig;
  setParam: (name: string, value: string) => void;
  setProcessorConfig: Dispatch<SetStateAction<ProcessorConfig>>;
  setFormat: (format: BadgeFormat) => void;
  setHeight: (height: number) => void;
  setAnimation: (slug: string) => void;
  dirty: boolean;
  watch: boolean;
  apply: () => void;
  previewUrl: string;
  linkUrl: string;
  iframeUrl: string;
  search: string;
}

export function useGenerator(template: TemplateMetadata | null): GeneratorApi {
  const [values, setValues] = useState<ParameterValues>(() =>
    template
      ? {
          ...defaultValues(template),
          ...defaultAnimationValues(template, defaultAnimation(template)),
        }
      : {},
  );
  const [format, setFormat] = useState<BadgeFormat>("png");
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [animation, setAnimationState] = useState(() =>
    template ? defaultAnimation(template) : "",
  );
  const [processorConfig, setProcessorConfig] = useState<ProcessorConfig>(
    EMPTY_PROCESSOR_CONFIG,
  );
  const [appliedDraft, setAppliedDraft] = useState(() =>
    template
      ? buildGenerateSearch({
          template: template.id,
          format: "png",
          height: DEFAULT_HEIGHT,
          values: values,
          animation,
        })
      : "",
  );
  const [refreshNonce, setRefreshNonce] = useState(0);
  const appliedSearch = useMemo(
    () =>
      WATCH && refreshNonce
        ? `${appliedDraft}${appliedDraft ? "&" : "?"}_=${refreshNonce}`
        : appliedDraft,
    [appliedDraft, refreshNonce],
  );

  const draftSearch = useMemo(
    () =>
      template
        ? buildGenerateSearch({
            template: template.id,
            format,
            height,
            values,
            animation,
            processor: hasProcessorConfig(processorConfig)
              ? encodeProcessorConfig(processorConfig)
              : undefined,
          })
        : "",
    [template, format, height, values, animation, processorConfig],
  );
  const dirty = draftSearch !== appliedDraft;
  const url = appliedSearch ? buildAbsoluteGenerateUrl(appliedSearch) : "";

  return {
    values,
    format,
    height,
    animation,
    processorConfig,
    setParam(name, value) {
      setValues((current) => ({ ...current, [name]: value }));
    },
    setProcessorConfig,
    setFormat,
    setHeight,
    setAnimation(nextSlug) {
      if (!template || nextSlug === animation) return;
      const currentParameters =
        template.animations?.find((profile) => profile.slug === animation)
          ?.parameters ?? [];
      setValues((current) => {
        const next = { ...current };
        for (const parameter of currentParameters) delete next[parameter.name];
        return { ...next, ...defaultAnimationValues(template, nextSlug) };
      });
      setAnimationState(nextSlug);
    },
    dirty,
    watch: WATCH,
    apply() {
      if (WATCH && !dirty) {
        setRefreshNonce((current) => current + 1);
      } else if (dirty) {
        setAppliedDraft(draftSearch);
        setRefreshNonce(0);
      }
    },
    previewUrl: url,
    linkUrl: url,
    iframeUrl: appliedSearch ? buildAbsoluteHtmlUrl(appliedSearch) : "",
    search: appliedSearch,
  };
}
