import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { GeneratorPanel } from "@/components/generator-panel";
import type { GeneratorApi } from "@/hooks/use-generator";
import { useGenerator } from "@/hooks/use-generator";
import { listTemplates } from "@/lib/api";
import type { ParsedBadgeLink } from "@/lib/url-parser";
import type { TemplateMetadata } from "@/types/template";

// Radix Select calls scrollIntoView, which jsdom does not implement.
if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = () => {};
}

vi.mock("@/components/code-editor", async () => {
  const { CodeEditorMock } = await import("@/components/code-editor.mock");
  return { CodeEditor: CodeEditorMock };
});

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, listTemplates: vi.fn(actual.listTemplates) };
});

const template: TemplateMetadata = {
  id: "hermit-frame",
  parameters: [
    { name: "left", type: "string", required: true, maxLength: 32 },
    { name: "right", type: "string", required: true },
    { name: "borderColor", type: "color", required: false, default: "#29272D" },
  ],
};

const animatedTemplate: TemplateMetadata = {
  ...template,
  animations: [
    { slug: "none" },
    {
      slug: "hue",
      fps: 24,
      durationMs: 2000,
      parameters: [
        {
          name: "hueShift",
          type: "integer",
          required: false,
          default: "0",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Hue Preset",
      slug: "hue-preset",
      description: "Hue animation with a foreign template param",
      params: "animation=hue&left=FromPreset&template=other-badge",
    },
  ],
};

function Harness({ current = template }: { current?: TemplateMetadata }) {
  const generator = useGenerator(current);
  return <GeneratorPanel template={current} generator={generator} />;
}

function stubGenerator(overrides: Partial<GeneratorApi> = {}): GeneratorApi {
  const previewUrl = "http://localhost:3000/api/v1/generate?left=Hello";
  return {
    values: {},
    format: "png",
    height: 60,
    animation: "",
    setParam: vi.fn(),
    processorConfig: {
      datasources: [],
      code: "",
      expressionMode: {},
      expressions: {},
    },
    setProcessorConfig: vi.fn(),
    setFormat: vi.fn(),
    setHeight: vi.fn(),
    setAnimation: vi.fn(),
    loadParsed: vi.fn(),
    dirty: false,
    watch: false,
    apply: vi.fn(),
    previewUrl,
    linkUrl: previewUrl,
    iframeUrl: "http://localhost:3000/api/v1/generate/html?left=Hello",
    search: "left=Hello",
    ...overrides,
  };
}

describe("GeneratorPanel", () => {
  const writeText = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  test("Presets button opens a dialog and applies a preset through the shared parsed-link handler", async () => {
    const loadParsed = vi.fn();
    const onOpenParsed = vi.fn<(_parsed: ParsedBadgeLink) => string | null>(
      () => null,
    );
    render(
      <GeneratorPanel
        template={animatedTemplate}
        generator={stubGenerator({ loadParsed })}
        onOpenParsed={onOpenParsed}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Presets" }));
    const dialog = await screen.findByRole("dialog", { name: "Presets" });
    expect(dialog).toHaveTextContent("Hue Preset");

    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    expect(onOpenParsed).toHaveBeenCalledTimes(1);
    const applied = onOpenParsed.mock.calls[0][0];
    expect(applied.template).toBe(animatedTemplate.id);
    expect(applied.values).toMatchObject({ left: "FromPreset" });
    expect(applied.animation).toBe("hue");
    expect(loadParsed).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("presets show the error returned by the shared parsed-link handler", async () => {
    render(
      <GeneratorPanel
        template={animatedTemplate}
        generator={stubGenerator()}
        onOpenParsed={vi.fn(() => "Template not found")}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Presets" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Template not found");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  test("renders format, height and one control per parameter", () => {
    render(<Harness />);
    expect(screen.getByLabelText("format")).toBeInTheDocument();
    expect(screen.getByLabelText("height")).toHaveValue(60);
    for (const parameter of template.parameters) {
      expect(screen.getByLabelText(parameter.name)).toBeInTheDocument();
    }
  });

  test("format dropdown offers gif alongside png and webp", async () => {
    render(<GeneratorPanel template={template} generator={stubGenerator()} />);
    fireEvent.keyDown(screen.getByLabelText("format"), { key: "ArrowDown" });

    expect(await screen.findByRole("option", { name: "gif" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "png" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "webp" })).toBeInTheDocument();
  });

  test("animation select is hidden when the template has no profiles", () => {
    const { unmount } = render(
      <GeneratorPanel template={template} generator={stubGenerator()} />,
    );
    expect(screen.queryByLabelText("animation")).not.toBeInTheDocument();
    unmount();

    render(
      <GeneratorPanel
        template={{ ...template, animations: [] }}
        generator={stubGenerator()}
      />,
    );
    expect(screen.queryByLabelText("animation")).not.toBeInTheDocument();
  });

  test("animation select lists profiles and selecting one calls setAnimation", async () => {
    const generator = stubGenerator({ animation: "none" });
    render(<GeneratorPanel template={animatedTemplate} generator={generator} />);

    const trigger = screen.getByLabelText("animation");
    fireEvent.keyDown(trigger, { key: "ArrowDown" });

    expect(await screen.findByRole("option", { name: "none" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "hue" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: "hue" }));
    expect(generator.setAnimation).toHaveBeenCalledWith("hue");
  });

  test("renders a separated section for the active profile's variables", () => {
    const setParam = vi.fn();
    render(
      <GeneratorPanel
        template={animatedTemplate}
        generator={stubGenerator({ animation: "hue", setParam })}
      />,
    );

    expect(screen.getByText("Animation: hue")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("hueShift"), {
      target: { value: "90" },
    });
    expect(setParam).toHaveBeenCalledWith("hueShift", "90");
  });

  test("hides the profile section when the active profile has no parameters", () => {
    render(
      <GeneratorPanel
        template={animatedTemplate}
        generator={stubGenerator({ animation: "none" })}
      />,
    );
    expect(screen.queryByText(/^Animation:/)).not.toBeInTheDocument();
  });

  test("height input can be cleared without being replaced by zero", () => {
    render(<Harness />);
    const height = screen.getByLabelText("height");

    fireEvent.change(height, { target: { value: "" } });

    expect(height).toHaveValue(null);
  });

  test("Apply glows after an edit and only then updates the preview URL", () => {
    render(<Harness />);
    const apply = screen.getByRole("button", { name: "Apply" });
    const preview = screen.getByAltText("Badge preview");
    expect(apply).toHaveAttribute("data-dirty", "false");

    fireEvent.change(screen.getByLabelText("height"), { target: { value: "140" } });
    expect(apply).toHaveAttribute("data-dirty", "true");
    expect(apply.className).toContain("ring-");
    expect(preview).toHaveAttribute("src", expect.stringContaining("height=60"));

    fireEvent.click(apply);
    expect(apply).toHaveAttribute("data-dirty", "false");
    expect(preview).toHaveAttribute("src", expect.stringContaining("height=140"));
  });

  test("Apply stays visually active while clean in watch mode", () => {
    render(
      <GeneratorPanel
        template={template}
        generator={stubGenerator({ watch: true })}
      />,
    );
    const apply = screen.getByRole("button", { name: "Apply" });

    expect(apply).toHaveAttribute("data-dirty", "false");
    expect(apply.className).toContain("ring-");
    expect(apply.className).not.toContain("opacity-60");
  });

  test("after Apply, preview src and link value stay identical", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("left"), { target: { value: "Hi There" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    const preview = screen.getByAltText("Badge preview");
    const link = screen.getByLabelText("Generated link");
    expect(link).toHaveValue(preview.getAttribute("src"));
    expect(preview.getAttribute("src")).toContain("left=Hi+There");
  });

  test("shows Render and IFrame tabs and embeds the HTML page", () => {
    const generator = stubGenerator();
    render(<GeneratorPanel template={template} generator={generator} />);

    const renderTab = screen.getByRole("tab", { name: "Render" });
    const iframeTab = screen.getByRole("tab", { name: "IFrame" });
    expect(renderTab).toBeInTheDocument();
    expect(iframeTab).toBeInTheDocument();
    expect(renderTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("img", { name: "Badge preview" })).toHaveAttribute(
      "src",
      generator.previewUrl,
    );

    fireEvent.click(iframeTab);

    const iframe = screen.getByTitle("Badge HTML preview");
    expect(iframe.tagName).toBe("IFRAME");
    expect(iframe).toHaveAttribute("src", generator.iframeUrl);
  });

  test("shows the empty state instead of an empty iframe src when no template is selected", () => {
    const generator = stubGenerator({ previewUrl: "", iframeUrl: "" });
    render(<GeneratorPanel template={null} generator={generator} />);

    const iframeTab = screen.getByRole("tab", { name: "IFrame" });
    fireEvent.click(iframeTab);

    expect(screen.queryByTitle("Badge HTML preview")).not.toBeInTheDocument();
    const panel = document.getElementById(
      iframeTab.getAttribute("aria-controls") ?? "",
    );
    expect(panel).toHaveTextContent("Select a template to see a preview");
  });

  test("Copy writes the generated link to the clipboard", async () => {
    render(<Harness />);
    const link = screen.getByLabelText("Generated link");
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith((link as HTMLInputElement).value),
    );
  });

  test("Copy editor link copies the wrapped editor URL", async () => {
    render(<Harness />);
    const link = screen.getByLabelText("Generated link");
    fireEvent.click(screen.getByRole("button", { name: "Copy editor link" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}${window.location.pathname}?url=${encodeURIComponent(
          (link as HTMLInputElement).value,
        )}`,
      ),
    );
  });

  test("parse errors are shown as a banner", () => {
    render(
      <GeneratorPanel
        template={template}
        generator={stubGenerator()}
        parseErrors={["height: must be an integer", "bogus: unknown parameter"]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "height: must be an integer",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "bogus: unknown parameter",
    );
  });

  test("expression fields put processor config into the applied URL", () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("switch", { name: "expression for left" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. indicatorColor"), {
      target: { value: "'Resolved'" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    const link = screen.getByLabelText("Generated link") as HTMLInputElement;
    expect(new URLSearchParams(link.value.split("?")[1]).get("_processor")).toBeTruthy();
    expect(link.value).not.toContain("left=Resolved");
  });

  test("animation supports an expression field", () => {
    render(<Harness current={animatedTemplate} />);

    fireEvent.click(screen.getByRole("switch", { name: "expression for animation" }));
    fireEvent.change(screen.getByLabelText("animation expression"), {
      target: { value: "'hue'" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    const link = screen.getByLabelText("Generated link") as HTMLInputElement;
    expect(new URLSearchParams(link.value.split("?")[1]).get("_processor")).toBeTruthy();
  });

  test("editor expression errors do not alter literal parameter values", () => {
    render(<Harness />);
    const initialLeft = new URLSearchParams(
      (screen.getByLabelText("Generated link") as HTMLInputElement).value.split("?")[1],
    ).get("left");

    fireEvent.click(screen.getByRole("switch", { name: "expression for left" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. indicatorColor"), {
      target: { value: "unknownVariable" },
    });

    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    const params = new URLSearchParams(
      (screen.getByLabelText("Generated link") as HTMLInputElement).value.split("?")[1],
    );
    expect(params.get("left")).toBe(initialLeft);
    expect(params.get("_processor")).toBeTruthy();
  });
});

test("page shows the error and a Retry button when metadata loading fails", async () => {
  vi.mocked(listTemplates).mockRejectedValueOnce(new Error("service offline"));
  const { default: Home } = await import("@/app/page");
  render(<Home />);
  expect(await screen.findByText(/service offline/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  expect(screen.getByText("Templates")).toBeInTheDocument();
  await waitFor(() => expect(vi.mocked(listTemplates).mock.calls.length).toBeGreaterThan(0));
});
