import { columnPinjamanPetugas } from "@/components/columns/column-pinjaman";
import TableDateWrapper from "@/components/table/table-date-wrapper";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RenderError } from "@/components/ui/render-error";
import { LABEL, ROUTES } from "@/lib/constan";
import { formatDatebyMonth, formatToIDR } from "@/lib/helper";
import { getPinjaman } from "@/lib/server/data/data-pinjaman";
import { JenisPinjamanType } from "@/lib/types/helper";
import { TPinjaman } from "@/lib/types/pinjaman";
import {
  Banknote,
  CheckCheck,
  CircleDotDashed,
  ListChecks,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import React from "react";

interface PetugasPinjamanViewProps {
  jenis: JenisPinjamanType;
}

const sumAjuan = (rows: TPinjaman[]) =>
  rows.reduce((sum, item) => sum + Number(item.ajuanPinjaman ?? 0), 0);

/**
 * Tampilan terpadu halaman Pinjaman Produktif & Pinjaman Barang untuk Petugas.
 */
export default async function PetugasPinjamanView({
  jenis,
}: PetugasPinjamanViewProps) {
  const isProduktif = jenis === "PRODUKTIF";
  const pageTitle = isProduktif
    ? "Pinjaman Produktif Anggota"
    : "Pinjaman Barang Anggota";
  const jenisLabel = isProduktif ? "Produktif" : "Barang";

  const [pinjaman] = await Promise.all([getPinjaman(jenis)]);

  if (!pinjaman.ok || !pinjaman.data) {
    return RenderError(pageTitle, LABEL.ERROR.DESCRIPTION);
  }

  const rows = pinjaman.data;
  const buckets = {
    APPROVED: [] as TPinjaman[],
    PENDING: [] as TPinjaman[],
    COMPLETED: [] as TPinjaman[],
    REJECTED: [] as TPinjaman[],
  };

  for (const item of rows) {
    if (item.statusPinjaman in buckets) {
      buckets[item.statusPinjaman].push(item);
    }
  }

  const pokokPending = sumAjuan(buckets.PENDING);
  const pokokApproved = sumAjuan(buckets.APPROVED);
  const totalBayarApproved = buckets.APPROVED.reduce(
    (sum, item) => sum + (item.totalBayar ?? 0),
    0,
  );
  const sisaApproved = buckets.APPROVED.reduce(
    (sum, item) => sum + (item.sisaBayar ?? 0),
    0,
  );
  const pokokCompleted = sumAjuan(buckets.COMPLETED);
  const totalPokokValid = pokokPending + pokokApproved + pokokCompleted;

  const otherRoute = isProduktif
    ? ROUTES.AUTH.PETUGAS.PINJAMAN.BARANG
    : ROUTES.AUTH.PETUGAS.PINJAMAN.PRODUKTIF;
  const otherLabel = isProduktif ? "Pinjaman Barang" : "Pinjaman Produktif";

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8 min-w-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            {pageTitle}
          </h1>
          <p className="text-sm text-muted-foreground">
            {rows.length} pengajuan {jenisLabel.toLowerCase()} tercatat hingga{" "}
            {formatDatebyMonth(new Date())}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.AUTH.PETUGAS.PINJAMAN.PENGAJUAN_PINJAMAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Pengajuan Pinjaman
          </Link>
          <Link
            href={ROUTES.AUTH.PETUGAS.PINJAMAN.PELUNASAN_PINJAMAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Pelunasan
          </Link>
          <Link
            href={otherRoute}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            {otherLabel}
          </Link>
        </div>
      </div>

      {/* 4 Kartu KPI */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Menunggu Persetujuan
            </CardTitle>
            <CircleDotDashed className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl 2xl:text-2xl font-bold tabular-nums">
              {buckets.PENDING.length}
            </div>
            <p className="text-xs text-muted-foreground">
              Nominal ajuan: {formatToIDR(pokokPending)}
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pinjaman Berjalan
            </CardTitle>
            <CheckCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-xl 2xl:text-2xl font-bold tabular-nums">
                {buckets.APPROVED.length}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                ({formatToIDR(pokokApproved)})
              </span>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Masuk: {formatToIDR(totalBayarApproved)} • Est. sisa:{" "}
              <span className="font-semibold text-amber-700">
                {formatToIDR(sisaApproved)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pinjaman Selesai (Lunas)
            </CardTitle>
            <ListChecks className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl 2xl:text-2xl font-bold text-green-600 tabular-nums">
              {buckets.COMPLETED.length}
            </div>
            <p className="text-xs text-muted-foreground">
              Total pokok lunas: {formatToIDR(pokokCompleted)}
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Portofolio {jenisLabel}
            </CardTitle>
            <WalletCards className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl 2xl:text-2xl font-bold tabular-nums flex items-center gap-1.5">
              <Banknote className="h-5 w-5 text-muted-foreground hidden sm:inline shrink-0" />
              {formatToIDR(totalPokokValid)}
            </div>
            <p className="text-xs text-muted-foreground">
              {buckets.APPROVED.length + buckets.COMPLETED.length} disetujui/lunas
              {buckets.REJECTED.length > 0
                ? ` • ${buckets.REJECTED.length} ditolak`
                : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      {buckets.PENDING.length > 0 && (
        <TableDateWrapper
          header={`Pengajuan ${jenisLabel} Menunggu`}
          description="Pinjaman yang masih menunggu verifikasi petugas"
          searchBy="namaAnggota"
          labelSearch="nama"
          filterDate="tanggalPinjaman"
          data={buckets.PENDING}
          columns={columnPinjamanPetugas}
        />
      )}

      <TableDateWrapper
        header={`Pinjaman ${jenisLabel} Disetujui`}
        description="Pinjaman aktif beserta progres angsuran dan estimasi sisa tagihan"
        searchBy="namaAnggota"
        labelSearch="nama"
        filterDate="tanggalPinjaman"
        data={buckets.APPROVED}
        columns={columnPinjamanPetugas}
      />

      <TableDateWrapper
        header={`Pinjaman ${jenisLabel} Selesai`}
        description="Pinjaman yang telah selesai atau lunas"
        searchBy="namaAnggota"
        labelSearch="nama"
        filterDate="tanggalPinjaman"
        data={buckets.COMPLETED}
        columns={columnPinjamanPetugas}
      />

      {buckets.REJECTED.length > 0 && (
        <TableDateWrapper
          header={`Pinjaman ${jenisLabel} Ditolak`}
          description="Riwayat pengajuan pinjaman yang ditolak atau digantikan"
          searchBy="namaAnggota"
          labelSearch="nama"
          filterDate="tanggalPinjaman"
          data={buckets.REJECTED}
          columns={columnPinjamanPetugas}
        />
      )}
    </div>
  );
}
