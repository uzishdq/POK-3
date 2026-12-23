import CardPinjaman from "@/components/card/card-pinjaman";
import ChartPinjaman from "@/components/chart/chart-pinjaman";
import ChartSimpanan from "@/components/chart/chart-simpanan";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RenderError } from "@/components/ui/render-error";
import { auth } from "@/lib/auth";
import { ROUTES } from "@/lib/constan";
import { formatDatebyMonth, formatToIDR } from "@/lib/helper";
import { getDashboardAnggotaSummary } from "@/lib/server/data/data-dashboard";
import { getLastPinjamanById } from "@/lib/server/data/data-pinjaman";
import {
  getAllSimpananById,
  getMaxPengambilanSimpanan,
} from "@/lib/server/data/data-simpanan";
import {
  ArrowRight,
  CalendarClock,
  CircleDollarSign,
  Factory,
  Landmark,
  Package,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import React from "react";

const MEMBER_PENDING_ROUTES = {
  pinjaman: ROUTES.AUTH.USER.PINJAMAN.PRODUKTIF,
  pengambilan: ROUTES.AUTH.USER.SIMPANAN.PENGAMBILAN,
  pelunasan: ROUTES.AUTH.USER.PINJAMAN.PELUNASAN,
} as const;

export default async function Dashboard() {
  const session = await auth();
  const noAnggota = session?.user?.noAnggota;

  if (!noAnggota) {
    return RenderError(
      "Dashboard",
      "Sesi Anda telah berakhir. Silakan login kembali.",
    );
  }

  const [produktif, barang, simpananMax, simpananSemua, summary] =
    await Promise.all([
      getLastPinjamanById(noAnggota, "PRODUKTIF", "APPROVED"),
      getLastPinjamanById(noAnggota, "BARANG", "APPROVED"),
      getMaxPengambilanSimpanan(noAnggota),
      getAllSimpananById(noAnggota),
      getDashboardAnggotaSummary(noAnggota),
    ]);

  const totalSaldo =
    simpananSemua.data?.SALDO ?? simpananMax.data?.total ?? 0;
  const maxTarik = simpananMax.data?.total ?? 0;
  const wajibSaldo = simpananSemua.data?.WAJIB ?? 0;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8 min-w-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            {summary.profile
              ? `${summary.profile.namaAnggota} (${summary.profile.noAnggota}) • ${summary.profile.namaUnitKerja}`
              : `No. Anggota ${noAnggota}`}{" "}
            • Per {formatDatebyMonth(new Date())}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.AUTH.USER.PINJAMAN.PENGAJUAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Ajukan Pinjaman
          </Link>
          <Link
            href={ROUTES.AUTH.USER.SIMPANAN.PENGAMBILAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Tarik Simpanan
          </Link>
          <Link
            href={ROUTES.AUTH.USER.SIMPANAN.PENDAFTARAN}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Simpanan Berjangka
          </Link>
        </div>
      </div>

      {/* 3 Kartu Utama */}
      <div className="grid gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Saldo Simpanan
            </CardTitle>
            <CircleDollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="text-xl sm:text-2xl font-bold text-green-600 tabular-nums">
              {formatToIDR(totalSaldo)}
            </div>
            <p className="text-xs text-muted-foreground">
              Bisa ditarik:{" "}
              <span className="font-semibold text-foreground">
                {formatToIDR(maxTarik)}
              </span>{" "}
              (di luar Wajib {formatToIDR(wajibSaldo)})
            </p>
            <Link
              href={ROUTES.AUTH.USER.SIMPANAN.SUKAMANA}
              className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-primary hover:underline"
            >
              Lihat mutasi simpanan <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <CardPinjaman
          title="Pinjaman Produktif"
          icon={<Factory className="h-4 w-4 text-muted-foreground" />}
          result={produktif}
        />

        <CardPinjaman
          title="Pinjaman Barang"
          icon={<Package className="h-4 w-4 text-muted-foreground" />}
          result={barang}
        />
      </div>

      {/* Potong Gaji & Status Pengajuan Anggota */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg font-medium flex items-center gap-2">
              <ReceiptText className="h-4 w-4 text-muted-foreground shrink-0" />
              Potong Gaji & Setoran Rutin Anda
            </CardTitle>
            <CardDescription>
              Rincian potongan gaji terakhir serta pilihan Sukamana bulanan
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-md border p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  Potong Gaji Terakhir
                </span>
                <span className="text-xs text-muted-foreground">
                  {summary.potongGajiTerakhir.tanggal
                    ? formatDatebyMonth(summary.potongGajiTerakhir.tanggal)
                    : "Belum ada data"}
                </span>
              </div>
              {summary.potongGajiTerakhir.tanggal ? (
                <>
                  <div className="text-xl font-bold tabular-nums">
                    {formatToIDR(summary.potongGajiTerakhir.totalPotongan)}
                  </div>
                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 pt-1 text-xs text-muted-foreground">
                    <div>
                      <div>Wajib</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {formatToIDR(summary.potongGajiTerakhir.simpananWajib)}
                      </div>
                    </div>
                    <div>
                      <div>Sukamana</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {formatToIDR(
                          summary.potongGajiTerakhir.simpananSukamana,
                        )}
                      </div>
                    </div>
                    <div>
                      <div>Berjangka</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {formatToIDR(
                          summary.potongGajiTerakhir.simpananBerjangka,
                        )}
                      </div>
                    </div>
                    <div>
                      <div>Angsuran</div>
                      <div className="font-semibold text-foreground tabular-nums">
                        {formatToIDR(
                          summary.potongGajiTerakhir.angsuranPinjaman,
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Belum ada riwayat potong gaji tercatat.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
              <span className="text-muted-foreground">
                Pilihan Iuran Sukamana Bulanan
              </span>
              <span className="font-semibold tabular-nums">
                {formatToIDR(summary.profile?.pilihanSukamana ?? 0)} / bln
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg font-medium flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-muted-foreground shrink-0" />
                Pengajuan & Simpanan Berjangka Anda
              </span>
              <Badge variant="outline" className="font-normal shrink-0">
                {summary.pinjamanSelesaiCount} pinjaman lunas
              </Badge>
            </CardTitle>
            <CardDescription>
              Status pengajuan yang menunggu persetujuan dan program diikuti
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              {summary.pending.items.map((item) => (
                <Link
                  key={item.key}
                  href={MEMBER_PENDING_ROUTES[item.key]}
                  className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-accent"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{item.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.count > 0
                        ? `Total menunggu: ${formatToIDR(item.totalNominal)}`
                        : "Tidak ada pengajuan pending"}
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
            </div>

            {summary.simpananBerjangkaDiikuti.length > 0 && (
              <div className="rounded-md border px-3 py-2 space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">
                  Program Simpanan Berjangka Diikuti (OPEN)
                </div>
                {summary.simpananBerjangkaDiikuti.map((prog) => (
                  <div
                    key={prog.nama}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium">{prog.nama}</span>
                    <span className="tabular-nums">
                      {formatToIDR(prog.jumlahPilihan)} / bln
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ChartSimpanan data={simpananMax.data} allSimpanan={simpananSemua.data} />
      <ChartPinjaman produktif={produktif.data} barang={barang.data} />
    </div>
  );
}
