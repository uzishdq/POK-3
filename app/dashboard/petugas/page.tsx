import ChartPinjamanPetugas from "@/components/chart/chart-pinjaman-petugas";
import ChartSimpananPetugas from "@/components/chart/chart-simpanan-petugas";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROUTES } from "@/lib/constan";
import { formatDatebyMonth, formatToIDR } from "@/lib/helper";
import { getCountAnggota } from "@/lib/server/data/data-anggota";
import { getDashboardPetugasSummary } from "@/lib/server/data/data-dashboard";
import { getCountStatusPinjaman } from "@/lib/server/data/data-pinjaman";
import { getSumSimpananAnggota } from "@/lib/server/data/data-simpanan";
import {
  ArrowRight,
  Banknote,
  CalendarClock,
  CircleDollarSign,
  ClipboardCheck,
  ReceiptText,
  UserRoundCheck,
} from "lucide-react";
import Link from "next/link";
import React from "react";

const PENDING_ROUTES = {
  pinjaman: ROUTES.AUTH.PETUGAS.PINJAMAN.PENGAJUAN_PINJAMAN,
  pengambilan: ROUTES.AUTH.PETUGAS.SIMPANAN.PENGAMBILAN_SIMPANAN_ANGGOTA,
  pelunasan: ROUTES.AUTH.PETUGAS.PINJAMAN.PELUNASAN_PINJAMAN,
  undurDiri: ROUTES.AUTH.PETUGAS.UNDUR_DIRI_ANGGOTA,
} as const;

export default async function Petugas() {
  const [countStatusPinjaman, countSimpanan, countAnggota, summary] =
    await Promise.all([
      getCountStatusPinjaman(),
      getSumSimpananAnggota(),
      getCountAnggota(),
      getDashboardPetugasSummary(),
    ]);

  const activeAnggota = countAnggota.data?.active ?? 0;
  const nonActiveAnggota = countAnggota.data?.noActive ?? 0;
  const totalAnggota = activeAnggota + nonActiveAnggota;

  const { pinjamanAktif, pending, potongGajiTerakhir, simpananBerjangkaAktif } =
    summary;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8 min-w-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            Dashboard Petugas
          </h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan simpanan, portofolio pinjaman, dan antrean persetujuan per{" "}
            {formatDatebyMonth(new Date())}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.AUTH.PETUGAS.POTONG_GAJI}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            <ReceiptText className="h-4 w-4" />
            Potong Gaji
          </Link>
          <Link
            href={ROUTES.AUTH.PETUGAS.LAPORAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Laporan
          </Link>
        </div>
      </div>

      {/* KPI Utama */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Saldo Simpanan
            </CardTitle>
            <CircleDollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl 2xl:text-2xl font-bold text-green-600 tabular-nums">
              {formatToIDR(countSimpanan.SALDO)}
            </div>
            <p className="text-xs text-muted-foreground">
              Penarikan disetujui:{" "}
              <span className="font-medium text-red-600">
                - {formatToIDR(countSimpanan.PENGAMBILAN)}
              </span>
            </p>
            <Link
              href={ROUTES.AUTH.PETUGAS.SIMPANAN.SIMPANAN_ANGGOTA}
              className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-primary hover:underline"
            >
              Lihat rincian simpanan <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Estimasi Sisa Tagihan Pinjaman
            </CardTitle>
            <Banknote className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl 2xl:text-2xl font-bold tabular-nums">
              {formatToIDR(pinjamanAktif.total.estimasiSisa)}
            </div>
            <p className="text-xs text-muted-foreground">
              {pinjamanAktif.total.count} pinjaman berjalan ({pinjamanAktif.produktif.count}{" "}
              Produktif • {pinjamanAktif.barang.count} Barang) • Pokok{" "}
              {formatToIDR(pinjamanAktif.total.pokok)}
            </p>
            <Link
              href={ROUTES.AUTH.PETUGAS.PINJAMAN.PRODUKTIF}
              className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-primary hover:underline"
            >
              Lihat pinjaman aktif <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Anggota Koperasi
            </CardTitle>
            <UserRoundCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl 2xl:text-2xl font-bold tabular-nums">
              {activeAnggota}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                aktif
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Total terdaftar {totalAnggota} anggota ({nonActiveAnggota} non-aktif)
            </p>
            <Link
              href={ROUTES.AUTH.PETUGAS.MASTER.ANGGOTA}
              className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-primary hover:underline"
            >
              Kelola data anggota <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Perlu Persetujuan (Pending)
            </CardTitle>
            <ClipboardCheck className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl 2xl:text-2xl font-bold tabular-nums">
                {pending.totalCount}
              </span>
              {pending.totalCount > 0 ? (
                <Badge className="bg-amber-500/15 text-amber-700 hover:bg-amber-500/15 border-amber-500/30">
                  Menunggu tindakan
                </Badge>
              ) : (
                <Badge variant="secondary">Semua beres</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Mencakup pinjaman, penarikan, pelunasan, dan pengunduran diri
            </p>
            {summary.rejectedPinjamanCount > 0 && (
              <p className="text-xs text-muted-foreground pt-1">
                Riwayat pinjaman ditolak: {summary.rejectedPinjamanCount}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Antrean Persetujuan & Aktivitas Operasional */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg font-medium">
              Antrean Persetujuan Petugas
            </CardTitle>
            <CardDescription>
              Daftar pengajuan anggota yang berstatus pending
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pending.items.map((item) => (
              <Link
                key={item.key}
                href={PENDING_ROUTES[item.key]}
                className="flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 transition-colors hover:bg-accent"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="text-sm font-medium">{item.label}</div>
                  <div className="text-xs text-muted-foreground">
                    {item.count > 0
                      ? `Total pengajuan: ${formatToIDR(item.totalNominal)}`
                      : "Tidak ada antrean menunggu"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={item.count > 0 ? "destructive" : "secondary"}
                    className="tabular-nums"
                  >
                    {item.count} pending
                  </Badge>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg font-medium">
              Potong Gaji & Simpanan Berjangka
            </CardTitle>
            <CardDescription>
              Batch potong gaji terakhir dan pendaftaran yang sedang dibuka
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  Potong Gaji Terakhir
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {potongGajiTerakhir.tanggal
                    ? formatDatebyMonth(potongGajiTerakhir.tanggal)
                    : "Belum ada data"}
                </span>
              </div>
              {potongGajiTerakhir.tanggal ? (
                <>
                  <div className="text-xl font-bold tabular-nums">
                    {formatToIDR(potongGajiTerakhir.totalPotongan)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-2 text-xs text-muted-foreground pt-1">
                    <div>
                      <div>Anggota</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {potongGajiTerakhir.jumlahAnggota} orang
                      </div>
                    </div>
                    <div>
                      <div>Simpanan</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {formatToIDR(potongGajiTerakhir.totalSimpanan)}
                      </div>
                    </div>
                    <div>
                      <div>Angsuran</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {formatToIDR(potongGajiTerakhir.totalAngsuran)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Belum ada riwayat batch potong gaji.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  Simpanan Berjangka Aktif (OPEN)
                </span>
                <Link
                  href={ROUTES.AUTH.PETUGAS.SIMPANAN.SETTING_SIMPANAN}
                  className="text-xs font-medium text-primary hover:underline shrink-0"
                >
                  Kelola
                </Link>
              </div>
              {simpananBerjangkaAktif.length > 0 ? (
                <div className="space-y-2">
                  {simpananBerjangkaAktif.map((prog) => (
                    <Link
                      key={prog.id}
                      href={ROUTES.AUTH.PETUGAS.SIMPANAN.PENDAFTAR_SIMPANAN(
                        prog.id,
                      )}
                      className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between rounded-md border px-3 py-2 text-sm transition-colors hover:bg-accent"
                    >
                      <div className="min-w-0">
                        <div className="font-medium">{prog.nama}</div>
                        <div className="text-xs text-muted-foreground">
                          Selesai {formatDatebyMonth(prog.tanggalAkhir)} •{" "}
                          {prog.jumlahPendaftar} pendaftar
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0">
                        <div className="text-xs text-muted-foreground">
                          Komitmen/bln
                        </div>
                        <div className="font-semibold tabular-nums">
                          {formatToIDR(prog.totalPilihan)}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Tidak ada periode simpanan berjangka yang berstatus OPEN.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grafik & Rincian */}
      <ChartSimpananPetugas data={countSimpanan} />
      <ChartPinjamanPetugas data={countStatusPinjaman} />
    </div>
  );
}
