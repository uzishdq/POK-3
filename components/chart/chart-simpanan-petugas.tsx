"use client";

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis } from "recharts";
import { TSumSimpananAnggota } from "@/lib/types/simpanan";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  CustomTooltipProps,
} from "../ui/chart";
import { formatDatebyMonth, formatToIDR } from "@/lib/helper";

interface IChartSimpananPetugas {
  data: TSumSimpananAnggota;
}

const SIMPANAN_ITEMS = [
  { key: "wajib", label: "Wajib", dataKey: "WAJIB", color: "#1E40AF" },
  { key: "sukamana", label: "Sukamana", dataKey: "SUKAMANA", color: "#059669" },
  { key: "lebaran", label: "Lebaran", dataKey: "LEBARAN", color: "#ca8a04" },
  { key: "qurban", label: "Qurban", dataKey: "QURBAN", color: "#dc2626" },
  { key: "ubar", label: "Ubar", dataKey: "UBAR", color: "#9333ea" },
] as const;

export default function ChartSimpananPetugas({ data }: IChartSimpananPetugas) {
  const chartData = SIMPANAN_ITEMS.map((item) => ({
    simpanan: item.key,
    jumlah: data[item.dataKey],
    fill: `var(--color-${item.key})`,
  }));

  const chartConfig = {
    jumlah: {
      label: "Saldo",
    },
    wajib: { label: "Wajib", color: "#1E40AF" },
    sukamana: { label: "Sukamana", color: "#059669" },
    lebaran: { label: "Lebaran", color: "#ca8a04" },
    qurban: { label: "Qurban", color: "#dc2626" },
    ubar: { label: "Ubar", color: "#9333ea" },
  } satisfies ChartConfig;

  const totalSaldo = data.SALDO > 0 ? data.SALDO : 0;

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg sm:text-xl font-medium">
          Rekapitulasi Simpanan Anggota
        </CardTitle>
        <CardDescription>
          Komposisi saldo bersih per jenis simpanan hingga{" "}
          {formatDatebyMonth(new Date())}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-5 items-center">
        <div className="min-w-0 w-full lg:col-span-3">
          <ChartContainer
            className="aspect-auto h-[220px] w-full"
            config={chartConfig}
          >
            <BarChart
              accessibilityLayer
              data={chartData}
              layout="vertical"
              margin={{
                left: 4,
                right: 12,
                top: 0,
                bottom: 0,
              }}
              barSize={28}
              barGap={2}
            >
              <YAxis
                dataKey="simpanan"
                type="category"
                width={76}
                tickLine={false}
                tickMargin={5}
                axisLine={false}
                tickFormatter={(value) =>
                  chartConfig[value as keyof typeof chartConfig]?.label
                }
              />
              <XAxis dataKey="jumlah" type="number" hide />
              <ChartTooltip
                cursor={false}
                content={(props: CustomTooltipProps) => (
                  <ChartTooltipContent {...props} hideIndicator hideLabel />
                )}
              />
              <Bar dataKey="jumlah" radius={5} />
            </BarChart>
          </ChartContainer>
        </div>

        <div className="min-w-0 w-full lg:col-span-2 space-y-2.5">
          {SIMPANAN_ITEMS.map((item) => {
            const nominal = data[item.dataKey];
            const pct =
              totalSaldo > 0
                ? ((nominal / totalSaldo) * 100).toFixed(1)
                : "0.0";
            return (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border px-3 py-2 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-medium">{item.label}</span>
                  <span className="text-xs text-muted-foreground">
                    ({pct}%)
                  </span>
                </div>
                <span className="font-semibold tabular-nums">
                  {formatToIDR(nominal)}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm">
        <div className="flex items-center gap-2 font-medium">
          <span>Total Saldo Bersih:</span>
          <span className="text-green-600 font-bold">
            {formatToIDR(data.SALDO)}
          </span>
        </div>
        <div className="flex items-center gap-2 font-medium">
          <span>Total Penarikan Disetujui:</span>
          <span className="text-red-600 font-semibold">
            - {formatToIDR(data.PENGAMBILAN)}
          </span>
        </div>
      </CardFooter>
    </Card>
  );
}
