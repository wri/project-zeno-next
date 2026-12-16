import { Text } from "@chakra-ui/react";
import { Chart, useChart } from "@chakra-ui/charts";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { countLabel } from "@/src/shared/lib/number-format";
import { formatDaySpan, formatShortDay } from "../lib/format-day";
import type { WeekCount, WeeklyNew } from "../lib/new-per-week";

/** One bar per week: how many of the subscriptions started in it. */
export function NewSubscriptionsChart({ weekly }: { weekly: WeeklyNew }) {
  const chart = useChart({
    data: weekly.weeks,
    series: [{ name: "count", label: "New", color: "primary.solid" }],
  });
  const span = formatDaySpan(weekly.period.start, weekly.period.end);

  return (
    <>
      <Text fontSize="xs" color="fg.muted">
        {`${span}.`}
        {weekly.startsByDefault &&
          ' Set "Subscribed from" to see earlier weeks.'}
        {
          " Active subscriptions only. A subscription that was turned off is not counted."
        }
      </Text>
      <Chart.Root
        chart={chart}
        h="40"
        mt={2}
        role="img"
        aria-label={`New subscriptions per week, ${span}: ${weekly.weeks
          .map((w) => `week of ${formatShortDay(w.start)}, ${w.count}`)
          .join("; ")}.`}
      >
        <BarChart data={chart.data} margin={{ top: 4, right: 4, left: 0 }}>
          <CartesianGrid
            stroke={chart.color("border")}
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="start"
            axisLine={false}
            tickLine={false}
            tickFormatter={formatShortDay}
            minTickGap={16}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            width={32}
          />
          <Tooltip
            cursor={{ fill: chart.color("bg.muted") }}
            animationDuration={100}
            labelFormatter={(_, payload) => {
              const w = payload[0]?.payload as WeekCount | undefined;
              return w ? formatDaySpan(w.start, w.end) : "";
            }}
            content={
              <Chart.Tooltip
                hideIndicator
                formatter={(value: number) => countLabel(value, "subscription")}
              />
            }
          />
          <Bar
            dataKey={chart.key("count")}
            fill={chart.color("primary.solid")}
            isAnimationActive={false}
          />
        </BarChart>
      </Chart.Root>
    </>
  );
}
