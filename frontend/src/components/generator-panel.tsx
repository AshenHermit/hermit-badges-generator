/* eslint-disable @next/next/no-img-element */
"use client";

import {
  CopyButton,
  CopyButtonIcon,
} from "@animate-ui/react/primitives/buttons/copy";
import {
  Tabs,
  TabsContent,
  TabsContents,
  TabsHighlight,
  TabsHighlightItem,
  TabsList,
  TabsTrigger,
} from "@animate-ui/react/primitives/tabs";
import { Check, Copy, LinkIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { GeneratorApi } from "@/hooks/use-generator";
import {
  buildParameterTypes,
  evaluateParameters,
  fetchDatasource,
} from "@/lib/params-evaluator";
import { EMPTY_PROCESSOR_CONFIG } from "@/lib/processor-config";
import type { DatasourceMap, ProcessorConfig } from "@/types/params-processor";
import type { BadgeFormat, TemplateMetadata } from "@/types/template";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CodeEditor } from "@/components/code-editor";
import { GlassPanel } from "@/components/glass-panel";
import { ParameterField } from "@/components/parameter-field";
import { ParamsProcessorPanel } from "@/components/params-processor-panel";
import { PresetsDialog } from "@/components/presets-dialog";
import { parseGenerateUrl, type ParsedBadgeLink } from "@/lib/url-parser";
import { declareNames } from "@/lib/params-evaluator";
import { buildEditorLink, isEditorLinkTooLong } from "@/lib/url-parser";
import { cn } from "cn";
import Link from "next/link";

export interface GeneratorPanelProps {
  template: TemplateMetadata | null;
  generator: GeneratorApi;
  parseErrors?: string[];
  /** Same handler used by Parse URL; applies a parsed link to the selected template. */
  onOpenParsed?: (parsed: ParsedBadgeLink) => string | null;
}

const TAB_TRIGGER_CLASS =
  "data-[state=active]:text-foreground text-muted-foreground inline-flex h-[calc(100%-1px)] w-full flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium whitespace-nowrap transition-colors duration-500 ease-in-out focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-ring focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

export function GeneratorPanel({
  template,
  generator,
  parseErrors = [],
  onOpenParsed,
}: GeneratorPanelProps) {
  const profile = template?.animations?.find(
    (item) => item.slug === generator.animation,
  );

  const [config, setConfig] = useState<ProcessorConfig>(
    () => generator.processorConfig,
  );
  const [heightInput, setHeightInput] = useState(() =>
    String(generator.height),
  );

  useEffect(() => {
    setHeightInput(String(generator.height));
  }, [generator.height]);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const handleLoadPreset = (preset: { params: string }): string | null => {
    if (!template) return "No template selected";
    if (!onOpenParsed) return "Template opening is unavailable";
    const parsed = parseGenerateUrl(`/api/v1/generate?${preset.params}`);
    parsed.template = template.id;
    if (parsed.errors.length > 0) return parsed.errors.join("; ");
    return onOpenParsed(parsed);
  };

  const [datasources, setDatasources] = useState<DatasourceMap>({});
  const [datasourceErrors, setDatasourceErrors] = useState<
    Record<string, string>
  >({});
  const [datasourcesLoading, setDatasourcesLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const entries = config.datasources.filter((ds) => ds.name && ds.url);

    async function load() {
      if (!cancelled) setDatasourcesLoading(true);
      const next: DatasourceMap = {};
      const errors: Record<string, string> = {};
      await Promise.all(
        entries.map(async (ds) => {
          const result = await fetchDatasource(ds, controller.signal);
          if (cancelled) return;
          if ("root" in result) next[ds.name] = result;
          else errors[ds.name] = result.error;
        }),
      );
      if (!cancelled) {
        setDatasources(next);
        setDatasourceErrors(errors);
        setDatasourcesLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [config.datasources]);

  const parameterTypes = useMemo(
    () =>
      buildParameterTypes(
        template?.parameters,
        profile?.parameters as
          Array<{ name: string; type: string }> | undefined,
      ),
    [template, profile],
  );

  const evaluation = useMemo(
    () =>
      evaluateParameters(
        config,
        { ...generator.values, animation: generator.animation },
        datasources,
        parameterTypes,
      ),
    [
      config,
      generator.values,
      generator.animation,
      datasources,
      parameterTypes,
    ],
  );

  useEffect(() => {
    generator.setProcessorConfig(config);
  }, [config, generator.setProcessorConfig]);

  const allErrors = { ...datasourceErrors, ...evaluation.errors };

  const expressionNames = useMemo(
    () => ["datasources", ...declareNames(config.code)],
    [config.code],
  );

  const fieldProps = (name: string) => ({
    expressionMode: !!config.expressionMode[name],
    onExpressionModeChange: (enabled: boolean) =>
      setConfig((current) => ({
        ...current,
        expressionMode: { ...current.expressionMode, [name]: enabled },
      })),
    expression: config.expressions[name] ?? "",
    onExpressionChange: (expression: string) =>
      setConfig((current) => ({
        ...current,
        expressions: { ...current.expressions, [name]: expression },
      })),
    expressionNames,
    error: allErrors[name],
  });

  return (
    <GlassPanel className="min-w-0 px-2.5 sm:px-3.5 py-5 sm:py-7 h-full w-full gap-4 grid grid-rows-[auto_1fr]">
      <div>
        <div className="flex justify-center">
          <h1 className="text-center text-lg font-medium tracking-wide bg-muted/40 rounded-xl px-4 py-1">
            {template?.id ?? "No template selected"}
          </h1>
        </div>

        <PresetsDialog
          open={presetsOpen}
          onClose={() => setPresetsOpen(false)}
          presets={template?.presets ?? []}
          onLoad={handleLoadPreset}
        />

        {parseErrors.length > 0 && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"
          >
            <p className="font-medium">Some URL fields could not be applied:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {parseErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        <Tabs defaultValue="render" className="mt-6 flex w-full flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <TabsHighlight mode="parent" className="rounded-md border border-transparent bg-background shadow-sm dark:border-input dark:bg-input/30">
              <TabsList className="bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]">
                <TabsHighlightItem value="render" className="flex-1">
                  <TabsTrigger value="render" className={TAB_TRIGGER_CLASS}>
                    Render
                  </TabsTrigger>
                </TabsHighlightItem>
                <TabsHighlightItem value="iframe" className="flex-1">
                  <TabsTrigger value="iframe" className={TAB_TRIGGER_CLASS}>
                    IFrame
                  </TabsTrigger>
                </TabsHighlightItem>
              </TabsList>
            </TabsHighlight>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                className="!bg-muted"
                onClick={() => setPresetsOpen(true)}
                disabled={!template}
              >
                Presets
              </Button>
              {(() => {
                const editorLink = generator.linkUrl
                  ? buildEditorLink(generator.linkUrl)
                  : "";
                const tooLong =
                  editorLink !== "" && isEditorLinkTooLong(editorLink);
                return (
                  <CopyButton
                    type="button"
                    content={editorLink}
                    disabled={!editorLink || tooLong}
                    aria-label="Copy editor link"
                    title={
                      tooLong
                        ? "Editor link is too long"
                        : editorLink
                          ? "Copy editor link"
                          : "No template selected"
                    }
                    className={cn(
                      buttonVariants({ variant: "outline", size: "icon" }),
                      "!bg-muted",
                    )}
                  >
                    <CopyButtonIcon
                      icon={<LinkIcon className="size-4" />}
                      copiedIcon={<Check className="size-4" />}
                    />
                  </CopyButton>
                );
              })()}
            </div>
          </div>

          <div className="flex min-h-48 w-full items-center justify-center rounded-xl border border-white/10 bg-black/20 p-4">
            <TabsContents className="w-full">
              <TabsContent
                value="render"
                className="outline-none flex min-h-48 w-full items-center justify-center"
              >
                {generator.previewUrl ? (
                  <img
                    src={generator.previewUrl}
                    alt="Badge preview"
                    className="max-h-48 w-auto max-w-full object-contain"
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Select a template to see a preview
                  </p>
                )}
              </TabsContent>

              <TabsContent
                value="iframe"
                className="outline-none flex min-h-48 w-full items-center justify-center"
              >
                {generator.iframeUrl ? (
                  <iframe
                    title="Badge HTML preview"
                    src={generator.iframeUrl}
                    className="w-full h-full absolute"
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Select a template to see a preview
                  </p>
                )}
              </TabsContent>
            </TabsContents>
          </div>
        </Tabs>
        <div className="mt-5 flex gap-2">
          <Label htmlFor="generated-link" className="sr-only">
            Generated link
          </Label>
          {generator.previewUrl && (
            <>
              <Input
                id="generated-link"
                aria-label="Generated link"
                readOnly
                value={generator.linkUrl}
                className="min-w-0 flex-1 font-mono text-xs"
              />
              <CopyButton
                type="button"
                content={generator.linkUrl}
                aria-label="Copy"
                className={buttonVariants()}
              >
                <CopyButtonIcon
                  icon={<Copy className="size-4" />}
                  copiedIcon={<Check className="size-4" />}
                />
              </CopyButton>
              <Button
                type="button"
                onClick={generator.apply}
                aria-label="Apply"
                data-dirty={generator.dirty}
                className={
                  generator.dirty || generator.watch
                    ? "ring-2 ring-fuchsia-400/70 shadow-[0_0_18px_rgba(232,121,249,0.65)]"
                    : "opacity-60"
                }
              >
                <Check className="size-4" />
                Apply
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 relative">
        <div className="overflow-auto absolute w-full h-full flex-1 px-2.5 sm:px-3.5 rounded-xl border border-white/10 bg-black/20 p-4">
          {!generator.previewUrl ? (
            <>
              <div className="w-full h-full flex items-center justify-center flex-col gap-4">
                <div className="grid grid-rows-2 gap-4">
                  <Link href="/docs" target="_blank">
                    <Button
                      variant={"secondary"}
                      className="h-fit gap-4 rounded-2xl bg-neutral-950 w-full justify-start"
                    >
                      <img
                        src="/stickers/docs-drawing.png"
                        width={64}
                        height={64}
                      />
                      Docs
                    </Button>
                  </Link>
                  <a
                    href="https://github.com/AshenHermit/hermit-badges-generator"
                    target="_blank"
                  >
                    <Button
                      variant={"secondary"}
                      className="h-fit gap-4 rounded-2xl bg-neutral-950 w-full justify-start"
                    >
                      <img
                        src="/stickers/github-drawing.png"
                        width={64}
                        height={64}
                      />
                      <div className="">
                        AshenHermit/hermit-badges-generator
                      </div>
                    </Button>
                  </a>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="format">format</Label>
                  <Select
                    value={generator.format}
                    onValueChange={(value) =>
                      generator.setFormat(value as BadgeFormat)
                    }
                  >
                    <SelectTrigger id="format" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="png">png</SelectItem>
                      <SelectItem value="webp">webp</SelectItem>
                      <SelectItem value="gif">gif</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="height">height</Label>
                  <Input
                    id="height"
                    type="number"
                    min={1}
                    max={1000}
                    value={heightInput}
                    onChange={(event) => {
                      const next = event.target.value;
                      setHeightInput(next);
                      if (next.trim() !== "" && Number.isFinite(Number(next))) {
                        generator.setHeight(Number(next));
                      }
                    }}
                    onBlur={() => {
                      if (heightInput.trim() === "") {
                        setHeightInput(String(generator.height));
                      }
                    }}
                  />
                </div>
              </div>

              {template?.animations?.length ? (
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="animation">animation</Label>
                    <div className="flex items-center gap-2">
                      <Label
                        htmlFor="expression-animation"
                        className="text-xs text-muted-foreground"
                      >
                        expression
                      </Label>
                      <Switch
                        id="expression-animation"
                        checked={!!config.expressionMode.animation}
                        onCheckedChange={(enabled) =>
                          setConfig((current) => ({
                            ...current,
                            expressionMode: {
                              ...current.expressionMode,
                              animation: enabled,
                            },
                          }))
                        }
                        aria-label="expression for animation"
                      />
                    </div>
                  </div>
                  {config.expressionMode.animation ? (
                    <>
                      <CodeEditor
                        value={config.expressions.animation ?? ""}
                        onChange={(next) =>
                          setConfig((current) => ({
                            ...current,
                            expressions: {
                              ...current.expressions,
                              animation: next,
                            },
                          }))
                        }
                        names={expressionNames}
                        placeholder="e.g. profile"
                        ariaLabel="animation expression"
                        invalid={Boolean(allErrors.animation)}
                      />
                      {allErrors.animation ? (
                        <p className="text-xs text-destructive" role="alert">
                          {allErrors.animation}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <Select
                      value={generator.animation || template.animations[0].slug}
                      onValueChange={generator.setAnimation}
                    >
                      <SelectTrigger id="animation" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {template.animations.map((profile) => (
                          <SelectItem key={profile.slug} value={profile.slug}>
                            {profile.slug}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              ) : null}

              {template ? (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {template.parameters.map((parameter) => (
                    <ParameterField
                      key={parameter.name}
                      parameter={parameter}
                      value={generator.values[parameter.name] ?? ""}
                      onChange={(value) =>
                        generator.setParam(parameter.name, value)
                      }
                      {...fieldProps(parameter.name)}
                    />
                  ))}
                </div>
              ) : null}

              {profile?.parameters?.length ? (
                <section className="mt-6 border-t border-white/10 pt-5">
                  <h2 className="mb-4 text-sm font-medium">
                    Animation: {profile.slug}
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {profile.parameters.map((parameter) => (
                      <ParameterField
                        key={parameter.name}
                        parameter={parameter}
                        value={generator.values[parameter.name] ?? ""}
                        onChange={(value) =>
                          generator.setParam(parameter.name, value)
                        }
                        {...fieldProps(parameter.name)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {template ? (
                <div className="mt-6">
                  <ParamsProcessorPanel
                    config={config}
                    onConfigChange={setConfig}
                    errors={allErrors}
                    loading={datasourcesLoading}
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </GlassPanel>
  );
}
