import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ParseUrlDialog } from "@/components/parse-url-dialog";

const validUrl =
  "http://localhost:3000/api/v1/generate?template=hermit-frame&left=Hello&right=World&format=gif&height=80&animation=hue";

describe("ParseUrlDialog", () => {
  it("shows parsed stats for a valid link", () => {
    render(
      <ParseUrlDialog
        open
        onClose={() => {}}
        onOpenTemplate={() => null}
        templates={["hermit-frame"]}
      />,
    );

    fireEvent.change(screen.getByLabelText(/generate url/i), {
      target: { value: validUrl },
    });

    expect(screen.getByText("hermit-frame")).toBeInTheDocument();
    expect(screen.getByText("gif")).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument();
    expect(screen.getByText("hue")).toBeInTheDocument();
    expect(screen.getByText(/left=Hello, right=World/)).toBeInTheDocument();
  });

  it("shows errors and disables open when template is unknown", () => {
    render(
      <ParseUrlDialog
        open
        onClose={() => {}}
        onOpenTemplate={() => null}
        templates={["other-template"]}
      />,
    );

    fireEvent.change(screen.getByLabelText(/generate url/i), {
      target: { value: validUrl },
    });

    expect(screen.getByText(/template not found/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Открыть" })).toBeDisabled();
  });

  it("calls onOpenTemplate and closes on success", () => {
    const onOpenTemplate = vi.fn(() => null);
    const onClose = vi.fn();
    render(
      <ParseUrlDialog
        open
        onClose={onClose}
        onOpenTemplate={onOpenTemplate}
        templates={["hermit-frame"]}
      />,
    );

    fireEvent.change(screen.getByLabelText(/generate url/i), {
      target: { value: validUrl },
    });
    fireEvent.click(screen.getByRole("button", { name: "Открыть" }));

    expect(onOpenTemplate).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
