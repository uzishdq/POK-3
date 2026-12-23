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
import { TMaxPengambilan, TSumSimpananAnggota } from "@/lib/types/simpanan";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  CustomTooltipProps,
} from "../ui/chart";
import { formatDatebyMonth, formatToIDR } from "@/lib/helper";

interface IChartSimpanan {
  data: TMaxPengambilan | null;
  allSimpanan?: TSumSimpananAnggota | null;
}

const CHART_CONFIG = {
  jumlah: { label: "Saldo" },
  wajib: { label: "Wajib", color: "#1E40AF" },
  sukamana: { label: "Sukamana", color: "#059669" },
  lebaran: { label: "Lebaran", color: "#ca8a04" },
  qurban: { label: "Qurban", color: "#dc2626" },
  ubar: { label: "Ubar", color: "#9333ea" },
} satisfies ChartConfig;

export default function ChartSimpanan({ data, allSimpanan }: IChartSimpanan) {
  const items = allSimpanan
    ? [
        { key: "wajib", label: "Wajib", jumlah: allSimpanan.WAJIB, color: "#1E40AF" },
        { key: "sukamana", label: "Sukamana", jumlah: allSimpanan.SUKAMANA, color: "#059669" },
        { key: "lebaran", label: "Lebaran", jumlah: allSimpanan.LEBARAN, color: "#ca8a04" },
        { key: "qurban", label: "Qurban", jumlah: allSimpanan.QURBAN, color: "#dc2626" },
        { key: "ubar", label: "Ubar", jumlah: allSimpanan.UBAR, color: "#9333ea" },
      ]
    : [
        { key: "sukamana", label: "Sukamana", jumlah: data?.sukamana ?? 0, color: "#059669" },
        { key: "lebaran", label: "Lebaran", jumlah: data?.lebaran ?? 0, color: "#ca8a04" },
        { key: "qurban", label: "Qurban", jumlah: data?.qurban ?? 0, color: "#dc2626" },
        { key: "ubar", label: "Ubar", jumlah: data?.ubar ?? 0, color: "#9333ea" },
      ];

  const totalSaldo = allSimpanan ? allSimpanan.SALDO : (data?.total ?? 0);
  const maxTarik = data?.total ?? 0;

  const chartData = items.map((item) => ({
    simpanan: item.key,
    jumlah: item.jumlah,
    fill: `var(--color-${item.key})`,
  }));

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg sm:text-xl font-medium">
          Simpanan Berdasarkan Kategori
        </CardTitle>
        <CardDescription>
          Rincian saldo simpanan Anda per {formatDatebyMonth(new Date())}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-5 items-center">
        <div className="min-w-0 w-full lg:col-span-3">
          <ChartContainer
            className="aspect-auto h-[220px] w-full"
            config={CHART_CONFIG}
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
                  CHART_CONFIG[value as keyof typeof CHART_CONFIG]?.label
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

        <div className="min-w-0 w-full lg:col-span-2 space-y-2">
          {items.map((item) => {
            const pct =
              totalSaldo > 0
                ? ((item.jumlah / totalSaldo) * 100).toFixed(1)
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
                  <span className="text-xs text-muted-foreground">({pct}%)</span>
                </div>
                <span className="font-semibold tabular-nums">
                  {formatToIDR(item.jumlah)}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm">
        <div className="flex items-center gap-2 font-medium">
          <span>Total Saldo Simpanan:</span>
          <span className="text-green-600 font-bold">
            {formatToIDR(totalSaldo)}
          </span>
        </div>
        <div className="flex items-center gap-2 font-medium text-muted-foreground">
          <span>Maks. Dapat Ditarik (di luar Wajib):</span>
          <span className="text-foreground font-semibold">
            {formatToIDR(maxTarik)}
          </span>
        </div>
      </CardFooter>
    </Card>
  );
}
