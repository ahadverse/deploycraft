import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@deploycraft/ui';
import type { DoraMetrics } from './api';

const formatDuration = (seconds: number | null) => {
  if (seconds === null) return 'No data';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
};

const formatRate = (rate: number) => {
  const percent = rate <= 1 ? rate * 100 : rate;
  return `${percent.toFixed(1)}%`;
};

type MetricCardsProps = {
  dora?: DoraMetrics;
  period: number;
  isLoading: boolean;
};

export function MetricCards({ dora, period, isLoading }: MetricCardsProps) {
  const cards = [
    {
      title: 'Deployment frequency',
      value: dora ? String(Number(dora.deploymentFrequency.toFixed(2))) : 'No data',
      description: `Deployments in the last ${period} days`,
    },
    {
      title: 'Lead time for changes',
      value: dora ? formatDuration(dora.leadTimeSeconds) : 'No data',
      description: 'Commit to production',
    },
    {
      title: 'Change failure rate',
      value: dora ? formatRate(dora.changeFailureRate) : 'No data',
      description: 'Deployments causing failure',
    },
    {
      title: 'Time to restore service',
      value: dora ? formatDuration(dora.mttrSeconds) : 'No data',
      description: 'Mean time to recovery',
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.title}>
          <CardHeader>
            <CardDescription>{card.title}</CardDescription>
            <CardTitle className="text-3xl">{isLoading ? '…' : card.value}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{card.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}