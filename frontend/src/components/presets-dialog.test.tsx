import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { PresetsDialog } from "@/components/presets-dialog";
import type { Preset } from "@/types/template";

const presets: Preset[] = [
  {
    name: "Idle Glow",
    slug: "idle-glow",
    description: "Idle animation with neon frame",
    params: "animation=idle&color=%2399C9CF",
  },
  {
    name: "Calm",
    slug: "calm",
    description: "Quiet variant",
    params: "animation=none",
  },
];

describe("PresetsDialog", () => {
  test("renders presets with name, slug and description", () => {
    render(
      <PresetsDialog open onClose={vi.fn()} presets={presets} onLoad={vi.fn()} />,
    );
    expect(screen.getByRole("heading", { name: "Presets" })).toBeInTheDocument();
    for (const preset of presets) {
      expect(screen.getByText(preset.name)).toBeInTheDocument();
      expect(screen.getByText(preset.slug)).toBeInTheDocument();
      expect(screen.getByText(preset.description)).toBeInTheDocument();
    }
  });

  test("loads a preset and closes on success", () => {
    const onLoad = vi.fn().mockReturnValue(null);
    const onClose = vi.fn();
    render(
      <PresetsDialog open onClose={onClose} presets={presets} onLoad={onLoad} />,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Load" })[0]);
    expect(onLoad).toHaveBeenCalledWith(presets[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("keeps dialog open and shows error returned by onLoad", () => {
    const onClose = vi.fn();
    render(
      <PresetsDialog
        open
        onClose={onClose}
        presets={presets}
        onLoad={vi.fn().mockReturnValue("invalid preset")}
      />,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Load" })[0]);
    expect(screen.getByRole("alert")).toHaveTextContent("invalid preset");
    expect(onClose).not.toHaveBeenCalled();
  });

  test("shows empty state when no presets", () => {
    render(<PresetsDialog open onClose={vi.fn()} presets={[]} onLoad={vi.fn()} />);
    expect(screen.getByText(/No presets available/)).toBeInTheDocument();
  });

  test("closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <PresetsDialog open onClose={onClose} presets={presets} onLoad={vi.fn()} />,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("closes on backdrop click", () => {
    const onClose = vi.fn();
    render(
      <PresetsDialog open onClose={onClose} presets={presets} onLoad={vi.fn()} />,
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("renders nothing when closed", () => {
    render(
      <PresetsDialog open={false} onClose={vi.fn()} presets={presets} onLoad={vi.fn()} />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
