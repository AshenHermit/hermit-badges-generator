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

  it("renders a float input with range and step attributes", () => {
    const onChange = vi.fn();
    render(
      <ParameterField
        parameter={{
          name: "opacity",
          type: "float",
          required: false,
          default: "0.5",
          min: 0,
          max: 1,
          step: 0.1,
        }}
        value="0.37"
        onChange={onChange}
      />,
    );

    const input = screen.getByLabelText("opacity") as HTMLInputElement;
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("min", "0");
    expect(input).toHaveAttribute("max", "1");
    expect(input).toHaveAttribute("step", "0.1");
    fireEvent.change(input, { target: { value: "0.42" } });
    expect(onChange).toHaveBeenCalledWith("0.42");
  });

  it("renders a float slider when ui is slider", () => {
    const onChange = vi.fn();
    render(
      <ParameterField
        parameter={{
          name: "opacity",
          type: "float",
          required: false,
          default: "0.5",
          min: 0,
          max: 1,
          step: 0.25,
          ui: "slider",
        }}
        value="0.5"
        onChange={onChange}
      />,
    );

    expect(screen.getByRole("slider")).toBeInTheDocument();
  });

  it("renders slider thumb at zero when min is negative", () => {
    render(
      <ParameterField
        parameter={{
          name: "offset",
          type: "float",
          required: false,
          default: "0",
          min: -10,
          max: 10,
          step: 1,
          ui: "slider",
        }}
        value="0"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "0");
  });

  it("renders an editable number input alongside a float slider and keeps them in sync", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ParameterField
        parameter={{
          name: "opacity",
          type: "float",
          required: false,
          default: "0.5",
          min: 0,
          max: 1,
          step: 0.1,
          ui: "slider",
        }}
        value="0.5"
        onChange={onChange}
      />,
    );

    const input = screen.getByLabelText("opacity value") as HTMLInputElement;
    expect(input).toHaveValue(0.5);

    fireEvent.change(input, { target: { value: "0.8" } });
    expect(onChange).toHaveBeenCalledWith("0.8");

    rerender(
      <ParameterField
        parameter={{
          name: "opacity",
          type: "float",
          required: false,
          default: "0.5",
          min: 0,
          max: 1,
          step: 0.1,
          ui: "slider",
        }}
        value="0.8"
        onChange={onChange}
      />,
    );

    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "0.8");
    expect(input).toHaveValue(0.8);
  });

  it("renders a boolean switch and reports canonical values", async () => {
    const onChange = vi.fn();
    render(
      <ParameterField
        parameter={{ name: "enabled", type: "boolean", required: false, default: "false" }}
        value="false"
        onChange={onChange}
      />,
    );

    const control = screen.getByRole("switch");
    expect(control).toHaveAttribute("aria-checked", "false");
    control.click();
    expect(onChange).toHaveBeenCalledWith("true");
  });

  it("keeps expression mode available for a float parameter", () => {
    render(
      <ParameterField
        parameter={{ name: "opacity", type: "float", required: false, default: "0.5" }}
        value="0.5"
        onChange={vi.fn()}
        expressionMode={true}
        expression="datasources.value"
        onExpressionModeChange={vi.fn()}
        onExpressionChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("switch")).toBeInTheDocument();
    expect(screen.getByText("datasources.value")).toBeInTheDocument();
  });
});
