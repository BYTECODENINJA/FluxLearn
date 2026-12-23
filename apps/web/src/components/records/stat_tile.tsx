import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  hint,
  loading,
  tone,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  loading?: boolean;
  tone?: "success" | "warning" | "destructive";
  className?: string;
}) {
  return (
    <div className={cn("bg-card rounded-2xl border p-4 shadow-sm", className)}>
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      {loading ? (
        <div
          className="bg-muted mt-2 h-7 w-20 animate-pulse rounded"
          aria-hidden
        />
      ) : (
        <p
          className={cn(
            "mt-1 text-2xl font-semibold tabular-nums",
            tone === "success" && "text-success",
            tone === "warning" && "text-[var(--warning)]",
            tone === "destructive" && "text-destructive"
          )}
        >
          {value}
        </p>
      )}
      {hint && !loading ? (
        <p className="text-muted-foreground mt-1 text-xs">{hint}</p>
      ) : null}
    </div>
  );
}
