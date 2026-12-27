import { useMemo, type ReactElement } from 'react';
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
import { bytes } from '@/lib/format';
import type { UsageDaily, UsageResponse } from './api';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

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

const cpuTime = (seconds: number) =>
  seconds >= 3600
    ? `${(seconds / 3600).toFixed(1)} h`
    : seconds >= 60
      ? `${(seconds / 60).toFixed(1)} min`
      : `${seconds.toFixed(seconds > 0 && seconds < 10 ? 1 : 0)} s`;

/** One value for each day or hour of the period: a time without a row had no use. */
function series<Row>(
  rows: Row[],
  {
    time,
    value,
    step,
    days,
  }: { time: (row: Row) => string; value: (row: Row) => number; step: number; days: number },
) {
  const values = new Map(rows.map((row) => [Date.parse(time(row)), value(row)]));
  const last = Math.floor(Date.now() / step) * step;
  const count = (days * DAY_MS) / step;
  return Array.from({ length: count }, (_, index) => {
    const at = last - (count - 1 - index) * step;
    return { at, value: values.get(at) ?? 0 };
  });
}

function ChartCard({
  title,
  text,
  empty,
  className,
  children,
}: {
  title: string;
  text: string;
  empty: boolean;
  className?: string;
  children: ReactElement;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{text}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="text-sm text-muted-foreground">Nothing measured in this period yet.</p>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Daily rows are days in UTC, wherever the reader is.
const dayLabel = (at: number) =>
  new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const hourLabel = (at: number) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric' });

interface DailyChartProps {
  title: string;
  text: string;
  rows: UsageDaily[];
  days: number;
  value: (row: UsageDaily) => number;
  format?: (value: number) => string;
}

function DailyChart({ title, text, rows, days, value, format = String }: DailyChartProps) {
  const data = series(rows, { time: (row) => row.date, value, step: DAY_MS, days });
  return (
    <ChartCard title={title} text={text} empty={data.every((day) => day.value === 0)}>
      <BarChart data={data}>
        <CartesianGrid {...grid} />
        <XAxis dataKey="at" {...axis} tickFormatter={dayLabel} minTickGap={24} />
        <YAxis {...axis} width={68} tickFormatter={format} allowDecimals={format !== String} />
        <Tooltip
          {...tooltip}
          cursor={{ fill: 'var(--muted)' }}
          labelFormatter={(at) => dayLabel(Number(at))}
          formatter={(amount) => [format(Number(amount)), title]}
        />
        <Bar
          dataKey="value"
          name={title}
          fill="var(--chart-1)"
          radius={[4, 4, 0, 0]}
          maxBarSize={24}
          animationDuration={700}
        />
      </BarChart>
    </ChartCard>
  );
}

export function UsageCharts({ usage, days }: { usage?: UsageResponse; days: number }) {
  const daily = usage?.daily ?? [];
  const hourly = useMemo(
    () =>
      series(usage?.hourly ?? [], {
        time: (row) => row.hour,
        value: (row) => row.requests,
        step: HOUR_MS,
        days,
      }),
    [usage, days],
  );

  return (
    <div className="stagger grid gap-4 xl:grid-cols-2">
      <DailyChart
        title="Bandwidth"
        text="Sent to visitors, by day"
        rows={daily}
        days={days}
        value={(row) => Number(row.bandwidth)}
        format={bytes}
      />
      <DailyChart
        title="CPU time"
        text="How long the CPU worked for the site, by day"
        rows={daily}
        days={days}
        value={(row) => row.cpuSeconds}
        format={cpuTime}
      />
      <DailyChart
        title="Memory"
        text="Average in use, by day"
        rows={daily}
        days={days}
        value={(row) => row.memoryMbAvg}
        format={(mb) => `${Math.round(mb)} MB`}
      />
      <DailyChart
        title="Build minutes"
        text="Every started minute counts, by day"
        rows={daily}
        days={days}
        value={(row) => row.buildMinutes}
      />
      <ChartCard
        className="xl:col-span-2"
        title="Requests"
        text="By hour"
        empty={hourly.every((hour) => hour.value === 0)}
      >
        <LineChart data={hourly}>
          <CartesianGrid {...grid} />
          <XAxis dataKey="at" {...axis} tickFormatter={hourLabel} minTickGap={48} />
          <YAxis {...axis} width={48} allowDecimals={false} />
          <Tooltip
            {...tooltip}
            cursor={{ stroke: 'var(--border)' }}
            labelFormatter={(at) => hourLabel(Number(at))}
            formatter={(amount) => [Number(amount).toLocaleString(), 'Requests']}
          />
          <Line
            type="monotone"
            dataKey="value"
            name="Requests"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
            animationDuration={700}
          />
        </LineChart>
      </ChartCard>
    </div>
  );
}
