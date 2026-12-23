import { GetLastPinjamanByIdResult } from "@/lib/types/pinjaman";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Progress } from "../ui/progress";
import { ROUTES } from "@/lib/constan";
import { formatToIDR } from "@/lib/helper";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

interface ICardPinjaman {
  title: string;
  icon: React.ReactNode;
  result: GetLastPinjamanByIdResult;
  emptyHref?: string;
}

const STATUS_STYLE_MAP: Record<string, string> = {
  BELUM_LUNAS: "bg-yellow-100 text-yellow-800 border-yellow-300",
  SUDAH_LUNAS: "bg-green-100 text-green-800 border-green-300",
  SUDAH_LUNAS_SEBAGIAN: "bg-orange-100 text-orange-800 border-orange-300",
  PENDING: "bg-amber-100 text-amber-800 border-amber-300",
  ERROR: "bg-red-100 text-red-700 border-red-300",
  TIDAK_ADA_PINJAMAN: "bg-muted text-muted-foreground",
};

export default function CardPinjaman({
  title,
  icon,
  result,
  emptyHref = ROUTES.AUTH.USER.PINJAMAN.PENGAJUAN,
}: ICardPinjaman) {
  const data = result.data;
  const status = result.status;
  const statusBadgeClass =
    STATUS_STYLE_MAP[status] || "bg-muted text-muted-foreground";

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        {icon}
      </CardHeader>
      <CardContent className="space-y-2.5">
        {data ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">
                  Sisa Pelunasan
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums">
                  {formatToIDR(data.pelunasan)}
                </div>
              </div>
              <Badge variant="outline" className={`${statusBadgeClass} shrink-0`}>
                {status.replaceAll("_", " ")}
              </Badge>
            </div>

            <div className="space-y-1">
              <Progress
                value={Math.min(100, Math.max(0, data.persentaseLunas))}
                className="h-2"
              />
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                <span>
                  Sudah bayar: {formatToIDR(data.totalBayar)} ({data.persentaseLunas}%)
                </span>
                <span>
                  Ke-{data.angsuranKe}/{data.angsuranDari}
                </span>
              </div>
            </div>

            <Link
              href={ROUTES.AUTH.USER.PINJAMAN.ANGSURAN(data.pinjamanId)}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Rincian angsuran ({data.pinjamanId}) <ArrowRight className="h-3 w-3" />
            </Link>
          </>
        ) : (
          <>
            <div className="text-xl sm:text-2xl font-bold tabular-nums">
              {formatToIDR(0)}
            </div>
            <Badge variant="outline" className={statusBadgeClass}>
              {status.replaceAll("_", " ")}
            </Badge>
            <p className="text-xs text-muted-foreground">{result.message}</p>
            {status === "TIDAK_ADA_PINJAMAN" && (
              <Link
                href={emptyHref}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Ajukan pinjaman <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
