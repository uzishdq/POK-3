"use client";

import { Pie, PieChart } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { TChartPinjaman } from "@/lib/types/pinjaman";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  CustomTooltipProps,
} from "../ui/chart";
import { formatDatebyMonth } from "@/lib/helper";

interface IChartPinjamanPetugas {
  data: TChartPinjaman;
}

const CHART_CONFIG = {
  jumlah: {
    label: "Jumlah",
  },
  pending: {
    label: "Pending",
    color: "var(--chart-1)",
  },
  berjalan: {
    label: "Berjalan",
    color: "var(--chart-2)",
  },
  selesai: {
    label: "Selesai",
    color: "var(--chart-3)",
  },
} satisfies ChartConfig;

type LoanBucket = TChartPinjaman["produktif"];

function LoanStatusPieCard({
  title,
  noun,
  bucket,
}: {
  title: string;
  noun: string;
  bucket: LoanBucket;
}) {
  const chartData = [
    { name: "pending", jumlah: bucket.PENDING, fill: "var(--color-pending)" },
    { name: "berjalan", jumlah: bucket.APPROVED, fill: "var(--color-berjalan)" },
    { name: "selesai", jumlah: bucket.COMPLETED, fill: "var(--color-selesai)" },
  ].filter((item) => item.jumlah > 0);

  const summaryItems = [
    { label: "Berjalan", value: bucket.APPROVED, color: "var(--chart-2)" },
    { label: "Selesai", value: bucket.COMPLETED, color: "var(--chart-3)" },
    { label: "Pending", value: bucket.PENDING, color: "var(--chart-1)" },
  ];

  return (
    <Card className="flex flex-col min-w-0">
      <CardHeader className="items-center text-center pb-0">
        <CardTitle className="text-lg sm:text-xl font-medium">{title}</CardTitle>
        <CardDescription>
          {formatDatebyMonth(new Date())} • Total {bucket.TOTAL} {noun}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pb-2 min-w-0">
        {bucket.TOTAL > 0 ? (
          <ChartContainer
            config={CHART_CONFIG}
            className="[&_.recharts-pie-label-text]:fill-foreground aspect-auto w-full max-w-md mx-auto h-[220px] sm:h-[240px]"
          >
            <PieChart>
              <ChartTooltip
                content={(props: CustomTooltipProps) => (
                  <ChartTooltipContent {...props} hideIndicator hideLabel />
                )}
              />
              <Pie
                data={chartData}
                dataKey="jumlah"
                outerRadius="65%"
                label={({ payload, ...props }) => (
                  <text
                    className="font-medium text-xs"
                    cx={props.cx}
                    cy={props.cy}
                    x={props.x}
                    y={props.y}
                    textAnchor={props.textAnchor}
                    dominantBaseline={props.dominantBaseline}
                    fill="hsla(var(--foreground))"
                  >
                    {`${CHART_CONFIG[payload.name as keyof typeof CHART_CONFIG]?.label} (${payload.jumlah})`}
                  </text>
                )}
                nameKey="name"
              />
            </PieChart>
          </ChartContainer>
        ) : (
          <div className="h-[200px] flex items-center justify-center">
            <div className="text-center text-muted-foreground text-base font-medium">
              Tidak ada data {noun} untuk ditampilkan.
            </div>
          </div>
        )}
      </CardContent>
      <CardFooter className="grid grid-cols-3 gap-2 border-t pt-4 text-center text-xs">
        {summaryItems.map((item) => (
          <div key={item.label} className="rounded-md bg-muted/50 px-2 py-1.5">
            <div className="flex items-center justify-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums">
              {item.value}
            </div>
          </div>
        ))}
      </CardFooter>
    </Card>
  );
}

export default function ChartPinjamanPetugas({ data }: IChartPinjamanPetugas) {
  if (data.produktif.TOTAL === 0 && data.barang.TOTAL === 0) {
    return null;
  }

  const hasBoth = data.produktif.TOTAL > 0 && data.barang.TOTAL > 0;

  return (
    <div className={`grid gap-4 ${hasBoth ? "md:grid-cols-2" : "grid-cols-1"}`}>
      <LoanStatusPieCard
        title="Pinjaman Produktif Anggota"
        noun="pinjaman produktif"
        bucket={data.produktif}
      />
      <LoanStatusPieCard
        title="Pinjaman Barang Anggota"
        noun="pinjaman barang"
        bucket={data.barang}
      />
    </div>
  );
}
