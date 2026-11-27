"use client";

import { useMemo, useState } from "react";
import {
  buildAbsoluteGenerateUrl,
  buildAbsoluteHtmlUrl,
  buildGenerateSearch,
  defaultAnimation,
  defaultValues,
} from "@/lib/api";
import type {
  BadgeFormat,
  ParameterValues,
  TemplateMetadata,
} from "@/types/template";

const DEFAULT_HEIGHT = 60;

export interface GeneratorApi {
  values: ParameterValues;
  format: BadgeFormat;
  height: number;
  animation: string;
  setParam: (name: string, value: string) => void;
  setFormat: (format: BadgeFormat) => void;
  setHeight: (height: number) => void;
  setAnimation: (slug: string) => void;
  dirty: boolean;
  apply: () => void;
  previewUrl: string;
  linkUrl: string;
  iframeUrl: string;
  search: string;
}

export function useGenerator(template: TemplateMetadata | null): GeneratorApi {
  const [values, setValues] = useState<ParameterValues>(() =>
    template ? defaultValues(template) : {},
  );
  const [format, setFormat] = useState<BadgeFormat>("png");
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [animation, setAnimation] = useState(() =>
    template ? defaultAnimation(template) : "",
  );
  const [appliedSearch, setAppliedSearch] = useState(() =>
    template
      ? buildGenerateSearch({
          template: template.id,
          format: "png",
          height: DEFAULT_HEIGHT,
          values: defaultValues(template),
          animation,
        })
      : "",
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
          })
        : "",
    [template, format, height, values, animation],
  );
  const dirty = draftSearch !== appliedSearch;
  const url = appliedSearch ? buildAbsoluteGenerateUrl(appliedSearch) : "";

  return {
    values,
    format,
    height,
    animation,
    setParam(name, value) {
      setValues((current) => ({ ...current, [name]: value }));
    },
    setFormat,
    setHeight,
    setAnimation,
    dirty,
    apply() {
      if (dirty) setAppliedSearch(draftSearch);
    },
    previewUrl: url,
    linkUrl: url,
    iframeUrl: appliedSearch ? buildAbsoluteHtmlUrl(appliedSearch) : "",
    search: appliedSearch,
  };
}
