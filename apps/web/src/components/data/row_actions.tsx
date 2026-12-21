"use client";

import { MoreHorizontal, type LucideIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown_menu";
import { cn } from "@/lib/utils";

export interface RowAction {
  label: string;
  onSelect: () => void;
  icon?: LucideIcon;
  destructive?: boolean;
  /** Leave the action out (e.g. the user lacks the permission). */
  hidden?: boolean;
}

// Per-row menu. Destructive items sit last, behind a separator, and are
// expected to open a ConfirmDialog rather than act immediately.
export function RowActions({
  label,
  actions,
}: {
  label: string;
  actions: RowAction[];
}) {
  const visible = actions.filter((a) => !a.hidden);
  if (visible.length === 0) return null;
  const safe = visible.filter((a) => !a.destructive);
  const danger = visible.filter((a) => a.destructive);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${label}`}
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-10 items-center justify-center rounded-full outline-none focus-visible:ring-2"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {safe.map((action) => (
          <Item key={action.label} action={action} />
        ))}
        {safe.length > 0 && danger.length > 0 ? (
          <DropdownMenuSeparator />
        ) : null}
        {danger.map((action) => (
          <Item key={action.label} action={action} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Item({ action }: { action: RowAction }) {
  const Icon = action.icon;
  return (
    <DropdownMenuItem
      onSelect={action.onSelect}
      className={cn(
        "gap-2",
        action.destructive && "text-destructive focus:text-destructive"
      )}
    >
      {Icon ? <Icon className="size-4" aria-hidden /> : null}
      {action.label}
    </DropdownMenuItem>
  );
}
