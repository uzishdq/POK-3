import { columnSimpananPetugas } from "@/components/columns/column-simpanan";
import ExportExcell from "@/components/excell/export-excell";
import TableWrapper from "@/components/table/table-wrapper";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RenderError } from "@/components/ui/render-error";
import { LABEL, ROUTES } from "@/lib/constan";
import { simpananAnggotaToExcell } from "@/lib/excell-columns";
import { formatDatebyMonth, formatToIDR } from "@/lib/helper";
import { getSimpananAnggota } from "@/lib/server/data/data-simpanan";
import {
  ArrowRight,
  Banknote,
  CalendarHeart,
  CircleDollarSign,
  Coins,
  Gift,
  HandCoins,
  HeartHandshake,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import React from "react";

export default async function SimpananAnggota() {
  const [simpanan] = await Promise.all([getSimpananAnggota()]);

  if (!simpanan.ok || !simpanan.data) {
    return RenderError(
      `Simpanan Anggota Hingga ${formatDatebyMonth(new Date())}`,
      LABEL.ERROR.DESCRIPTION,
    );
  }

  const rows = simpanan.data;
  const agg = rows.reduce(
    (acc, item) => {
      acc.totalWajib += item.wajib;
      acc.totalManasuka += item.manasuka;
      acc.totalLebaran += item.lebaran;
      acc.totalQurban += item.qurban;
      acc.totalUbar += item.ubar;
      acc.totalTaking += item.totalTaking;
      acc.totalBalance += item.totalBalance;
      if (item.wajib > 0) acc.cntWajib += 1;
      if (item.manasuka > 0) acc.cntManasuka += 1;
      if (item.lebaran > 0) acc.cntLebaran += 1;
      if (item.qurban > 0) acc.cntQurban += 1;
      if (item.ubar > 0) acc.cntUbar += 1;
      if (item.totalTaking > 0) acc.cntTaking += 1;
      if (item.totalBalance > 0) acc.cntWithBalance += 1;
      return acc;
    },
    {
      totalWajib: 0,
      totalManasuka: 0,
      totalLebaran: 0,
      totalQurban: 0,
      totalUbar: 0,
      totalTaking: 0,
      totalBalance: 0,
      cntWajib: 0,
      cntManasuka: 0,
      cntLebaran: 0,
      cntQurban: 0,
      cntUbar: 0,
      cntTaking: 0,
      cntWithBalance: 0,
    },
  );

  const totalBruto = agg.totalBalance + agg.totalTaking;
  const totalNonWajib = agg.totalBalance - agg.totalWajib;
  const takingPct =
    totalBruto > 0 ? ((agg.totalTaking / totalBruto) * 100).toFixed(1) : "0.0";

  const categories = [
    {
      label: "Simpanan Wajib",
      amount: agg.totalWajib,
      holders: agg.cntWajib,
      icon: Banknote,
    },
    {
      label: "Simpanan Sukamana",
      amount: agg.totalManasuka,
      holders: agg.cntManasuka,
      icon: HeartHandshake,
    },
    {
      label: "Simpanan Lebaran",
      amount: agg.totalLebaran,
      holders: agg.cntLebaran,
      icon: Gift,
    },
    {
      label: "Simpanan Qurban",
      amount: agg.totalQurban,
      holders: agg.cntQurban,
      icon: HandCoins,
    },
    {
      label: "Simpanan Ubar",
      amount: agg.totalUbar,
      holders: agg.cntUbar,
      icon: CalendarHeart,
    },
  ];

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8 min-w-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            Simpanan Anggota
          </h1>
          <p className="text-sm text-muted-foreground">
            Rekap saldo bersih {rows.length} anggota aktif hingga{" "}
            {formatDatebyMonth(new Date())}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.AUTH.PETUGAS.SIMPANAN.PENGAMBILAN_SIMPANAN_ANGGOTA}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Pengambilan Simpanan
          </Link>
          <Link
            href={ROUTES.AUTH.PETUGAS.SIMPANAN.SETTING_SIMPANAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Setting Berjangka
          </Link>
        </div>
      </div>

      {/* 3 Kartu Ringkasan Utama */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-6">
        <Card className="min-w-0 sm:col-span-2 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Saldo Simpanan Bersih
            </CardTitle>
            <CircleDollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl xl:text-2xl font-bold text-green-600 tabular-nums">
              {formatToIDR(agg.totalBalance)}
            </div>
            <p className="text-xs text-muted-foreground">
              {agg.cntWithBalance} dari {rows.length} anggota bersaldo • Non-Wajib:{" "}
              {formatToIDR(totalNonWajib)}
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Setoran Bruto Masuk
            </CardTitle>
            <Coins className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl xl:text-2xl font-bold tabular-nums">
              {formatToIDR(totalBruto)}
            </div>
            <p className="text-xs text-muted-foreground">
              Akumulasi seluruh simpanan sebelum penarikan
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Pengambilan Disetujui
            </CardTitle>
            <Wallet className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl xl:text-2xl font-bold text-red-600 tabular-nums">
              - {formatToIDR(agg.totalTaking)}
            </div>
            <p className="text-xs text-muted-foreground">
              {agg.cntTaking} anggota menarik ({takingPct}% dari bruto)
            </p>
            <Link
              href={ROUTES.AUTH.PETUGAS.SIMPANAN.PENGAMBILAN_SIMPANAN_ANGGOTA}
              className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-primary hover:underline"
            >
              Kelola pengambilan <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* 5 Kartu per Jenis Simpanan */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {categories.map((cat) => {
          const Icon = cat.icon;
          const pct =
            agg.totalBalance > 0
              ? ((cat.amount / agg.totalBalance) * 100).toFixed(1)
              : "0.0";
          return (
            <Card key={cat.label} className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {cat.label}
                </CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-lg 2xl:text-xl font-bold tabular-nums">
                  {formatToIDR(cat.amount)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {pct}% saldo • {cat.holders} anggota
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <TableWrapper
        header="Data Simpanan Anggota"
        description="Menampilkan rincian simpanan per jenis, total pengambilan disetujui, dan saldo akhir anggota aktif"
        searchBy="namaAnggota"
        labelSearch="nama"
        data={rows}
        columns={columnSimpananPetugas}
      >
        <ExportExcell
          data={rows}
          columns={simpananAnggotaToExcell}
          title="Simpanan Anggota Hingga"
          fileName="Simpanan_Anggota"
          buttonLabel="Download"
        />
      </TableWrapper>
    </div>
  );
}
