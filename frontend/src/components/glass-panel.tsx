import { cn } from "@/lib/utils";

interface GlassPanelProps {
  className?: string;
  children: React.ReactNode;
}

export function GlassPanel({
  className,
  children,
  ...props
}: React.ComponentProps<"section"> & GlassPanelProps) {
  return (
    <section className={cn("glass-panel", className)} {...props}>
      {children}
    </section>
  );
}
