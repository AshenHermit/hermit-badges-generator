import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ParameterField } from "@/components/parameter-field";

vi.mock("@/components/code-editor", async () => {
  const { CodeEditorMock } = await import("@/components/code-editor.mock");
  return { CodeEditor: CodeEditorMock };
});

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe("ParameterField", () => {
  it("switches to a whole-expression editor and reports edits", () => {
    const onExpressionModeChange = vi.fn();
    const onExpressionChange = vi.fn();

    render(
      <ParameterField
        parameter={{ name: "indicatorColor", type: "color", required: false }}
        value="#000000"
        onChange={vi.fn()}
        expressionMode={true}
        onExpressionModeChange={onExpressionModeChange}
        expression="indicatorColor"
        onExpressionChange={onExpressionChange}
        expressionNames={["datasources", "indicatorColor"]}
        error="bad expression"
      />,
    );

    const textarea = screen.getByPlaceholderText("e.g. indicatorColor");
    expect(textarea).toHaveValue("indicatorColor");
    expect(textarea).toHaveAttribute("data-names", "datasources,indicatorColor");
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("bad expression")).toBeInTheDocument();

    fireEvent.change(textarea, { target: { value: "animation" } });
    expect(onExpressionChange).toHaveBeenCalledWith("animation");

    fireEvent.click(screen.getByRole("switch", { name: /indicatorColor/ }));
    expect(onExpressionModeChange).toHaveBeenCalledWith(false);
  });

  it("renders the typed control when expression mode is off", () => {
    render(
      <ParameterField
        parameter={{ name: "left", type: "string", required: true }}
        value="Hi"
        onChange={vi.fn()}
        expressionMode={false}
        onExpressionModeChange={vi.fn()}
      />,
    );

    expect(screen.getByPlaceholderText("left")).toHaveValue("Hi");
    expect(screen.queryByPlaceholderText("e.g. indicatorColor")).toBeNull();
  });

  it("renders select options and reports the chosen value", async () => {
    const onChange = vi.fn();

    render(
      <ParameterField
        parameter={{
          name: "theme",
          type: "select",
          required: true,
          options: [
            { value: "dark", label: "Тёмная" },
            { value: "light", label: "Светлая" },
          ],
        }}
        value="dark"
        onChange={onChange}
      />
    );

    const trigger = screen.getByLabelText("theme");
    expect(trigger).toBeInTheDocument();
    expect(screen.getByText("Тёмная")).toBeVisible();

    fireEvent.keyDown(trigger, { key: "Enter" });
    const option = await screen.findByRole("option", { name: "Светлая" });
    fireEvent.click(option);

    expect(onChange).toHaveBeenCalledWith("light");
  });
});
