import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const VARIANT: Record<string, NonNullable<BadgeProps["variant"]>> = {
  present: "success",
  paid: "success",
  late: "warning",
  partial: "warning",
  absent: "destructive",
  overdue: "destructive",
  excused: "info",
  pending: "muted",
  waived: "muted",
  cancelled: "muted",
};

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  return (
    <Badge
      variant={VARIANT[status] ?? "muted"}
      className={cn(
        !label && "capitalize",
        status === "cancelled" && "line-through"
      )}
    >
      {label ?? status}
    </Badge>
  );
}
