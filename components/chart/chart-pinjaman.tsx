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
import { TLastPinjamanByIdData } from "@/lib/types/pinjaman";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  CustomTooltipProps,
} from "../ui/chart";
import { formatToIDR } from "@/lib/helper";

interface IChartPinjaman {
  produktif: TLastPinjamanByIdData;
  barang: TLastPinjamanByIdData;
}

const CHART_CONFIG = {
  jumlah: {
    label: "Jumlah",
  },
  lunas: {
    label: "Sudah Dibayar",
    color: "var(--chart-1)",
  },
  sisa: {
    label: "Sisa Pelunasan",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

function MemberLoanPieCard({
  title,
  loan,
}: {
  title: string;
  loan: NonNullable<TLastPinjamanByIdData>;
}) {
  const chartData = [
    { name: "lunas", jumlah: loan.totalBayar, fill: "var(--color-lunas)" },
    { name: "sisa", jumlah: loan.pelunasan, fill: "var(--color-sisa)" },
  ].filter((item) => item.jumlah > 0);

  return (
    <Card className="flex flex-col min-w-0">
      <CardHeader className="items-center text-center pb-0">
        <CardTitle className="text-lg sm:text-xl font-medium">{title}</CardTitle>
        <CardDescription>
          {loan.pinjamanId} • Angsuran ke-{loan.angsuranKe} dari{" "}
          {loan.angsuranDari} ({loan.persentaseLunas}%)
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pb-2 min-w-0">
        {loan.totalBayar > 0 || loan.pelunasan > 0 ? (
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
                    {
                      CHART_CONFIG[payload.name as keyof typeof CHART_CONFIG]
                        ?.label
                    }
                  </text>
                )}
                nameKey="name"
              />
            </PieChart>
          </ChartContainer>
        ) : (
          <div className="h-[200px] flex items-center justify-center">
            <div className="text-center text-muted-foreground text-base font-medium">
              Tidak ada data pembayaran untuk ditampilkan.
            </div>
          </div>
        )}
      </CardContent>
      <CardFooter className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t pt-4 text-center text-xs">
        <div className="rounded-md bg-muted/50 px-2 py-1.5">
          <div className="flex items-center justify-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--chart-1)" }}
            />
            <span>Sudah Dibayar</span>
          </div>
          <div className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatToIDR(loan.totalBayar)}
          </div>
        </div>
        <div className="rounded-md bg-muted/50 px-2 py-1.5">
          <div className="flex items-center justify-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--chart-2)" }}
            />
            <span>Sisa Pelunasan</span>
          </div>
          <div className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatToIDR(loan.pelunasan)}
          </div>
        </div>
      </CardFooter>
    </Card>
  );
}

export default function ChartPinjaman({ produktif, barang }: IChartPinjaman) {
  if (!produktif && !barang) {
    return null;
  }

  const hasBoth = Boolean(produktif && barang);

  return (
    <div className={`grid gap-4 ${hasBoth ? "md:grid-cols-2" : "grid-cols-1"}`}>
      {produktif && (
        <MemberLoanPieCard
          title="Progress Pinjaman Produktif Anda"
          loan={produktif}
        />
      )}
      {barang && (
        <MemberLoanPieCard
          title="Progress Pinjaman Barang Anda"
          loan={barang}
        />
      )}
    </div>
  );
}
