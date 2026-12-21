import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface DataCardProps {
  title?: string;
  description?: string;
  className?: string;
  children: React.ReactNode;
}

export function DataCard({
  title,
  description,
  className,
  children,
}: DataCardProps) {
  return (
    <Card className={cn("flex min-h-0 flex-col", className)}>
      {(title ?? description) ? (
        <CardHeader className="border-border border-b">
          {title ? <CardTitle>{title}</CardTitle> : null}
          {description ? (
            <CardDescription>{description}</CardDescription>
          ) : null}
        </CardHeader>
      ) : null}
      <CardContent className="flex min-h-0 flex-1 flex-col p-0">
        {children}
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description ? (
        <p className="text-muted-foreground max-w-sm text-sm text-pretty">
          {description}
        </p>
      ) : null}
      {action}
    </div>
  );
}
