"use client";

import { useEffect, useState } from "react";

import { ColorPicker } from "@/components/reui/color-picker";
import { CodeEditor } from "@/components/code-editor";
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
import {
  Slider,
  SliderRange,
  SliderThumb,
  SliderTrack,
} from "@/components/ui/slider";
import type { TemplateParameter } from "@/types/template";

export interface ParameterFieldProps {
  parameter: TemplateParameter;
  value: string;
  onChange: (value: string) => void;
  expressionMode?: boolean;
  onExpressionModeChange?: (enabled: boolean) => void;
  expression?: string;
  onExpressionChange?: (expression: string) => void;
  expressionNames?: string[];
  error?: string;
}

export function ParameterField({
  parameter,
  value,
  onChange,
  expressionMode = false,
  onExpressionModeChange,
  expression = "",
  onExpressionChange,
  expressionNames = ["datasources"],
  error,
}: ParameterFieldProps) {
  const labelId = `label-${parameter.name}`;
  const inputId = `param-${parameter.name}`;
  const switchId = `expression-${parameter.name}`;
  const isSlider = parameter.type === "float" && parameter.ui === "slider";
  const [sliderInput, setSliderInput] = useState(value);

  useEffect(() => {
    setSliderInput(value);
  }, [value]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label id={labelId} htmlFor={expressionMode ? undefined : parameter.type === "color" ? undefined : inputId}>
          {parameter.name}
        </Label>
        {onExpressionModeChange ? (
          <div className="flex items-center gap-2">
            <Label htmlFor={switchId} className="text-xs text-muted-foreground">
              expression
            </Label>
            <Switch
              id={switchId}
              checked={expressionMode}
              onCheckedChange={onExpressionModeChange}
              aria-label={`expression for ${parameter.name}`}
            />
          </div>
        ) : null}
      </div>
      {expressionMode ? (
        <>
          <CodeEditor
            value={expression}
            onChange={(next) => onExpressionChange?.(next)}
            names={expressionNames}
            placeholder="e.g. indicatorColor"
            ariaLabelledBy={labelId}
            invalid={Boolean(error)}
          />
          {error ? (
            <p className="text-xs text-destructive" role="alert">{error}</p>
          ) : null}
        </>
      ) : parameter.type === "select" ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={inputId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(parameter.options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : parameter.type === "color" ? (
        <ColorPicker
          format="hex"
          value={value || null}
          onValueChange={(next) => onChange(next ?? "")}
          aria-labelledby={labelId}
          placeholder={parameter.name}
        />
      ) : parameter.type === "boolean" ? (
        <Switch
          id={inputId}
          checked={value === "true"}
          onCheckedChange={(checked) => onChange(checked ? "true" : "false")}
          aria-label={parameter.name}
        />
      ) : isSlider ? (
        <div className="flex items-center gap-3">
          <Slider
            aria-label={parameter.name}
            className="flex-1"
            value={[
              value.trim() !== "" && Number.isFinite(Number(value))
                ? Number(value)
                : (parameter.min ?? 0),
            ]}
            min={parameter.min}
            max={parameter.max}
            step={parameter.step}
            onValueChange={([next]) => onChange(String(next))}
          >
            <SliderTrack>
              <SliderRange />
            </SliderTrack>
            <SliderThumb aria-label={parameter.name} />
          </Slider>
          <Input
            id={inputId}
            type="number"
            aria-label={`${parameter.name} value`}
            className="w-20 shrink-0"
            value={sliderInput}
            min={parameter.min}
            max={parameter.max}
            step={parameter.step}
            onChange={(event) => {
              const next = event.target.value;
              setSliderInput(next);
              if (next.trim() !== "" && Number.isFinite(Number(next))) {
                onChange(next);
              }
            }}
            onBlur={() => {
              if (sliderInput.trim() === "" || !Number.isFinite(Number(sliderInput))) {
                setSliderInput(value);
              }
            }}
          />
        </div>
      ) : (
        <Input
          id={inputId}
          type={parameter.type === "integer" || parameter.type === "float" ? "number" : "text"}
          value={value}
          maxLength={parameter.maxLength}
          min={parameter.min}
          max={parameter.max}
          step={parameter.step}
          placeholder={parameter.name}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {parameter.description ? (
        <p className="text-xs text-muted-foreground">{parameter.description}</p>
      ) : null}
    </div>
  );
}
