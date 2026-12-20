import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ParamsProcessorPanel } from "@/components/params-processor-panel";
import type { ProcessorConfig } from "@/types/params-processor";

vi.mock("@/components/code-editor", async () => {
  const { CodeEditorMock } = await import("@/components/code-editor.mock");
  return { CodeEditor: CodeEditorMock };
});

const emptyConfig: ProcessorConfig = {
  datasources: [],
  code: "",
  expressionMode: {},
  expressions: {},
};

describe("ParamsProcessorPanel", () => {
  it("adds a datasource with name and URL", () => {
    const onConfigChange = vi.fn();
    render(
      <ParamsProcessorPanel config={emptyConfig} onConfigChange={onConfigChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /add datasource/i }));

    expect(onConfigChange).toHaveBeenCalledTimes(1);
    const next = onConfigChange.mock.calls[0][0] as ProcessorConfig;
    expect(next.datasources).toHaveLength(1);
    expect(next.datasources[0]).toHaveProperty("name");
    expect(next.datasources[0]).toHaveProperty("url");
  });

  it("edits datasource name and url", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      datasources: [{ id: "1", name: "old", url: "https://old.test" }],
    };
    const onConfigChange = vi.fn();
    render(
      <ParamsProcessorPanel config={config} onConfigChange={onConfigChange} />,
    );

    const nameInput = screen.getByDisplayValue("old");
    fireEvent.change(nameInput, { target: { value: "named_shields_io_source" } });

    const next = onConfigChange.mock.calls[0][0] as ProcessorConfig;
    expect(next.datasources[0].name).toBe("named_shields_io_source");
  });

  it("edits the code editor and offers declared names as completions", () => {
    const onConfigChange = vi.fn();
    render(
      <ParamsProcessorPanel
        config={{ ...emptyConfig, code: "let deployState = 'ok';" }}
        onConfigChange={onConfigChange}
      />,
    );

    const code = screen.getByPlaceholderText(/let deployState/i);
    expect(code).toHaveValue("let deployState = 'ok';");
    expect(code).toHaveAttribute("data-names", "datasources,deployState");

    fireEvent.change(code, { target: { value: "let x = 1;" } });

    const next = onConfigChange.mock.calls[0][0] as ProcessorConfig;
    expect(next.code).toBe("let x = 1;");
  });
});
