import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@deploycraft/ui';
import type { UsageResponse } from './api';

const axis = {
  tick: { fill: 'var(--muted-foreground)', fontSize: 12 },
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
};
const grid = { vertical: false, stroke: 'var(--border)' };
const tooltip = {
  contentStyle: {
    background: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius)',
    color: 'var(--popover-foreground)',
    fontSize: 12,
  },
  itemStyle: { color: 'var(--popover-foreground)' },
  labelStyle: { color: 'var(--muted-foreground)' },
};

export function UsageCharts({ usage }: { usage?: UsageResponse }) {
  const dailyData = (usage?.daily ?? []).map((row) => ({
    date: new Date(row.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    buildMinutes: row.buildMinutes,
  }));
  const hourlyData = (usage?.hourly ?? []).map((row) => ({
    hour: new Date(row.hour).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
    }),
    requests: row.requests,
  }));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Build minutes</CardTitle>
          <CardDescription>Daily build usage</CardDescription>
        </CardHeader>
        <CardContent>
          {dailyData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No usage data for this period.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="date" {...axis} minTickGap={24} />
                  <YAxis {...axis} width={40} allowDecimals={false} />
                  <Tooltip {...tooltip} cursor={{ fill: 'var(--muted)' }} />
                  <Bar
                    dataKey="buildMinutes"
                    name="Build minutes"
                    fill="var(--chart-1)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Requests</CardTitle>
          <CardDescription>Hourly request volume</CardDescription>
        </CardHeader>
        <CardContent>
          {hourlyData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No request data for this period.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={hourlyData}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="hour" {...axis} minTickGap={48} />
                  <YAxis {...axis} width={40} allowDecimals={false} />
                  <Tooltip {...tooltip} cursor={{ stroke: 'var(--border)' }} />
                  <Line
                    type="monotone"
                    dataKey="requests"
                    name="Requests"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
