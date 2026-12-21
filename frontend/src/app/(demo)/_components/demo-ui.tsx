import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@deploycraft/ui';
import type { ReactNode } from 'react';

export function DemoPageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function DemoMetric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{detail}</CardContent>
    </Card>
  );
}

export function DemoPanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function DemoStatus({ status }: { status: string }) {
  const variant =
    status === 'Ready' || status === 'Healthy' || status === 'Released' || status === 'Resolved'
      ? 'default'
      : status === 'Failed' || status.startsWith('SEV1') || status.startsWith('SEV2')
        ? 'destructive'
        : status === 'Building' || status === 'Investigating' || status === 'In progress'
          ? 'secondary'
          : 'outline';

  return <Badge variant={variant}>{status}</Badge>;
}
