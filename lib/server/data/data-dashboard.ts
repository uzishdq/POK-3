"use server";

import { db } from "@/lib/db";
import {
  anggotaTable,
  angsuranTable,
  pelunasanPinjamanTable,
  pendaftaranSimpananTable,
  pengambilanSimpananTable,
  pengunduranDiriTable,
  pinjamanTable,
  potongGajiTable,
  settingPendaftaranSimpananTable,
  unitKerjaTable,
} from "@/lib/db/schema";
import { isValidId } from "@/lib/helper";
import { and, count, desc, eq, gt, sql, sum } from "drizzle-orm";
import { unstable_cache } from "next/cache";

export type TActiveLoanMetrics = {
  count: number;
  pokok: number;
  totalKewajiban: number;
  sudahBayar: number;
  estimasiSisa: number;
};

export type TPendingQueueItem = {
  key: "pinjaman" | "pengambilan" | "pelunasan" | "undurDiri";
  label: string;
  count: number;
  totalNominal: number;
};

export type TDashboardPetugasSummary = {
  pinjamanAktif: {
    produktif: TActiveLoanMetrics;
    barang: TActiveLoanMetrics;
    total: TActiveLoanMetrics;
  };
  rejectedPinjamanCount: number;
  pending: {
    totalCount: number;
    items: TPendingQueueItem[];
  };
  potongGajiTerakhir: {
    tanggal: string | null;
    jumlahAnggota: number;
    totalPotongan: number;
    totalSimpanan: number;
    totalAngsuran: number;
  };
  simpananBerjangkaAktif: {
    id: string;
    nama: string;
    jenis: string;
    tanggalAkhir: string;
    jumlahPendaftar: number;
    totalPilihan: number;
  }[];
};

const emptyActiveLoanMetrics = (): TActiveLoanMetrics => ({
  count: 0,
  pokok: 0,
  totalKewajiban: 0,
  sudahBayar: 0,
  estimasiSisa: 0,
});

/**
 * Mengambil ringkasan metrik operasional & portofolio untuk Dashboard Petugas.
 */
export const getDashboardPetugasSummary = unstable_cache(
  async (): Promise<TDashboardPetugasSummary> => {
    try {
      const [
        activeLoansRows,
        activePaidRows,
        rejectedPinjRows,
        pendingPinjRows,
        pendingPengambilanRows,
        pendingPelunasanRows,
        pendingUndurDiriRows,
        latestPotongDateRows,
        openProgramsRows,
      ] = await Promise.all([
        db
          .select({
            jenis: pinjamanTable.jenisPinjman,
            jumlah: count(),
            pokok: sum(pinjamanTable.ajuanPinjaman).as("pokok"),
            kewajiban: sql<string>`COALESCE(SUM(${pinjamanTable.ajuanPinjaman} + (${pinjamanTable.waktuPengembalian} * ${pinjamanTable.ajuanPinjaman} * 0.01)), 0)`,
          })
          .from(pinjamanTable)
          .where(eq(pinjamanTable.statusPinjaman, "APPROVED"))
          .groupBy(pinjamanTable.jenisPinjman),

        db
          .select({
            jenis: pinjamanTable.jenisPinjman,
            sudahBayar: sum(angsuranTable.jumlahAngsuran).as("sudah_bayar"),
          })
          .from(angsuranTable)
          .innerJoin(
            pinjamanTable,
            eq(angsuranTable.pinjamanId, pinjamanTable.noPinjaman),
          )
          .where(
            and(
              eq(pinjamanTable.statusPinjaman, "APPROVED"),
              gt(angsuranTable.angsuranPinjamanKe, 0),
            ),
          )
          .groupBy(pinjamanTable.jenisPinjman),

        db
          .select({ jumlah: count() })
          .from(pinjamanTable)
          .where(eq(pinjamanTable.statusPinjaman, "REJECTED")),

        db
          .select({
            jumlah: count(),
            total: sum(pinjamanTable.ajuanPinjaman).as("total"),
          })
          .from(pinjamanTable)
          .where(eq(pinjamanTable.statusPinjaman, "PENDING")),

        db
          .select({
            jumlah: count(),
            total: sum(pengambilanSimpananTable.jumlahPengambilanSimpanan).as(
              "total",
            ),
          })
          .from(pengambilanSimpananTable)
          .where(
            eq(pengambilanSimpananTable.statusPengambilanSimpanan, "PENDING"),
          ),

        db
          .select({
            jumlah: count(),
            total: sum(pelunasanPinjamanTable.jumlahPelunasanPinjaman).as(
              "total",
            ),
          })
          .from(pelunasanPinjamanTable)
          .where(
            eq(pelunasanPinjamanTable.statusPelunasanPinjaman, "PENDING"),
          ),

        db
          .select({
            jumlah: count(),
            total: sum(pengunduranDiriTable.jumlahSimpananDiterima).as("total"),
          })
          .from(pengunduranDiriTable)
          .where(eq(pengunduranDiriTable.statusPengunduranDiri, "PENDING")),

        db
          .select({ tanggal: potongGajiTable.tanggalPotongGaji })
          .from(potongGajiTable)
          .orderBy(desc(potongGajiTable.tanggalPotongGaji))
          .limit(1),

        db
          .select({
            id: settingPendaftaranSimpananTable.idSettingPendaftaran,
            nama: settingPendaftaranSimpananTable.namaPendaftaran,
            jenis: settingPendaftaranSimpananTable.jenisPendaftaranSimpanan,
            tanggalAkhir: settingPendaftaranSimpananTable.tanggalAkhirSimpanan,
            jumlahPendaftar: count(pendaftaranSimpananTable.idPendaftar),
            totalPilihan: sum(pendaftaranSimpananTable.jumlahPilihan).as(
              "total_pilihan",
            ),
          })
          .from(settingPendaftaranSimpananTable)
          .leftJoin(
            pendaftaranSimpananTable,
            eq(
              pendaftaranSimpananTable.settingPendaftaranId,
              settingPendaftaranSimpananTable.idSettingPendaftaran,
            ),
          )
          .where(
            eq(settingPendaftaranSimpananTable.statusPendaftaranSimpanan, "OPEN"),
          )
          .groupBy(settingPendaftaranSimpananTable.idSettingPendaftaran)
          .orderBy(settingPendaftaranSimpananTable.tanggalAkhirSimpanan),
      ]);

      const paidByJenis = new Map(
        activePaidRows.map((r) => [r.jenis, Number(r.sudahBayar ?? 0)]),
      );

      const produktif = emptyActiveLoanMetrics();
      const barang = emptyActiveLoanMetrics();

      for (const row of activeLoansRows) {
        const target = row.jenis === "PRODUKTIF" ? produktif : barang;
        const paid = paidByJenis.get(row.jenis) ?? 0;
        const kewajiban = Math.round(Number(row.kewajiban ?? 0));
        target.count = Number(row.jumlah ?? 0);
        target.pokok = Math.round(Number(row.pokok ?? 0));
        target.totalKewajiban = kewajiban;
        target.sudahBayar = Math.round(paid);
        target.estimasiSisa = Math.max(0, kewajiban - Math.round(paid));
      }

      const totalPinjamanAktif: TActiveLoanMetrics = {
        count: produktif.count + barang.count,
        pokok: produktif.pokok + barang.pokok,
        totalKewajiban: produktif.totalKewajiban + barang.totalKewajiban,
        sudahBayar: produktif.sudahBayar + barang.sudahBayar,
        estimasiSisa: produktif.estimasiSisa + barang.estimasiSisa,
      };

      let potongGajiTerakhir: TDashboardPetugasSummary["potongGajiTerakhir"] = {
        tanggal: null,
        jumlahAnggota: 0,
        totalPotongan: 0,
        totalSimpanan: 0,
        totalAngsuran: 0,
      };

      const latestDate = latestPotongDateRows[0]?.tanggal;
      if (latestDate) {
        const [pgAgg] = await db
          .select({
            jumlahAnggota: count(),
            totalPotongan: sum(potongGajiTable.totalPotonganGaji).as("tot"),
            totalSimpanan: sql<string>`COALESCE(SUM(COALESCE(${potongGajiTable.simpananWajib},0) + COALESCE(${potongGajiTable.simpananSukamana},0) + COALESCE(${potongGajiTable.simpananLebaran},0) + COALESCE(${potongGajiTable.simpananQurban},0) + COALESCE(${potongGajiTable.simpananUbar},0)), 0)`,
            totalAngsuran: sql<string>`COALESCE(SUM(COALESCE(${potongGajiTable.jumlahAngsuranProduktif},0) + COALESCE(${potongGajiTable.jumlahAngsuranBarang},0)), 0)`,
          })
          .from(potongGajiTable)
          .where(eq(potongGajiTable.tanggalPotongGaji, latestDate));

        if (pgAgg) {
          potongGajiTerakhir = {
            tanggal: latestDate,
            jumlahAnggota: Number(pgAgg.jumlahAnggota ?? 0),
            totalPotongan: Math.round(Number(pgAgg.totalPotongan ?? 0)),
            totalSimpanan: Math.round(Number(pgAgg.totalSimpanan ?? 0)),
            totalAngsuran: Math.round(Number(pgAgg.totalAngsuran ?? 0)),
          };
        }
      }

      const items: TPendingQueueItem[] = [
        {
          key: "pinjaman",
          label: "Pengajuan Pinjaman",
          count: Number(pendingPinjRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(Number(pendingPinjRows[0]?.total ?? 0)),
        },
        {
          key: "pengambilan",
          label: "Pengambilan Simpanan",
          count: Number(pendingPengambilanRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(
            Number(pendingPengambilanRows[0]?.total ?? 0),
          ),
        },
        {
          key: "pelunasan",
          label: "Pelunasan Pinjaman",
          count: Number(pendingPelunasanRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(Number(pendingPelunasanRows[0]?.total ?? 0)),
        },
        {
          key: "undurDiri",
          label: "Pengunduran Diri",
          count: Number(pendingUndurDiriRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(Number(pendingUndurDiriRows[0]?.total ?? 0)),
        },
      ];

      return {
        pinjamanAktif: {
          produktif,
          barang,
          total: totalPinjamanAktif,
        },
        rejectedPinjamanCount: Number(rejectedPinjRows[0]?.jumlah ?? 0),
        pending: {
          totalCount: items.reduce((acc, item) => acc + item.count, 0),
          items,
        },
        potongGajiTerakhir,
        simpananBerjangkaAktif: openProgramsRows.map((p) => ({
          id: p.id,
          nama: p.nama,
          jenis: p.jenis,
          tanggalAkhir: p.tanggalAkhir,
          jumlahPendaftar: Number(p.jumlahPendaftar ?? 0),
          totalPilihan: Math.round(Number(p.totalPilihan ?? 0)),
        })),
      };
    } catch (error) {
      console.error("error dashboard petugas summary:", error);
      return {
        pinjamanAktif: {
          produktif: emptyActiveLoanMetrics(),
          barang: emptyActiveLoanMetrics(),
          total: emptyActiveLoanMetrics(),
        },
        rejectedPinjamanCount: 0,
        pending: {
          totalCount: 0,
          items: [
            { key: "pinjaman", label: "Pengajuan Pinjaman", count: 0, totalNominal: 0 },
            { key: "pengambilan", label: "Pengambilan Simpanan", count: 0, totalNominal: 0 },
            { key: "pelunasan", label: "Pelunasan Pinjaman", count: 0, totalNominal: 0 },
            { key: "undurDiri", label: "Pengunduran Diri", count: 0, totalNominal: 0 },
          ],
        },
        potongGajiTerakhir: {
          tanggal: null,
          jumlahAnggota: 0,
          totalPotongan: 0,
          totalSimpanan: 0,
          totalAngsuran: 0,
        },
        simpananBerjangkaAktif: [],
      };
    }
  },
  ["get-dashboard-petugas-summary"],
  {
    revalidate: 60,
    tags: [
      "get-count-status-pinjaman",
      "get-sum-simpanan-anggota",
      "get-pengambilan-simpanan",
      "get-pelunasan-pinjaman",
      "get-pengunduran-diri",
      "get-history-potong-gaji",
      "get-setting-simpanan",
      "get-pendaftar-simpanan",
    ],
  },
);

export type TDashboardAnggotaSummary = {
  profile: {
    noAnggota: string;
    namaAnggota: string;
    namaUnitKerja: string;
    pilihanSukamana: number;
  } | null;
  potongGajiTerakhir: {
    tanggal: string | null;
    simpananWajib: number;
    simpananSukamana: number;
    simpananBerjangka: number;
    angsuranPinjaman: number;
    totalPotongan: number;
  };
  pending: {
    totalCount: number;
    items: {
      key: "pinjaman" | "pengambilan" | "pelunasan";
      label: string;
      count: number;
      totalNominal: number;
    }[];
  };
  pinjamanSelesaiCount: number;
  simpananBerjangkaDiikuti: {
    nama: string;
    jenis: string;
    jumlahPilihan: number;
  }[];
};

const emptyAnggotaSummary = (): TDashboardAnggotaSummary => ({
  profile: null,
  potongGajiTerakhir: {
    tanggal: null,
    simpananWajib: 0,
    simpananSukamana: 0,
    simpananBerjangka: 0,
    angsuranPinjaman: 0,
    totalPotongan: 0,
  },
  pending: {
    totalCount: 0,
    items: [
      { key: "pinjaman", label: "Pengajuan Pinjaman", count: 0, totalNominal: 0 },
      {
        key: "pengambilan",
        label: "Pengambilan Simpanan",
        count: 0,
        totalNominal: 0,
      },
      {
        key: "pelunasan",
        label: "Pelunasan Pinjaman",
        count: 0,
        totalNominal: 0,
      },
    ],
  },
  pinjamanSelesaiCount: 0,
  simpananBerjangkaDiikuti: [],
});

/**
 * Mengambil ringkasan profil, potong gaji terakhir, pengajuan pending,
 * dan kepesertaan simpanan berjangka untuk Dashboard Anggota.
 */
export const getDashboardAnggotaSummary = unstable_cache(
  async (noAnggota: string): Promise<TDashboardAnggotaSummary> => {
    if (!isValidId(noAnggota)) {
      return emptyAnggotaSummary();
    }

    try {
      const [
        profileRows,
        potongRows,
        pendingPinjRows,
        pendingPengambilanRows,
        pendingPelunasanRows,
        completedPinjRows,
        programRows,
      ] = await Promise.all([
        db
          .select({
            noAnggota: anggotaTable.noAnggota,
            namaAnggota: anggotaTable.namaAnggota,
            namaUnitKerja: unitKerjaTable.namaUnitKerja,
            pilihanSukamana: anggotaTable.pilihanSukamana,
          })
          .from(anggotaTable)
          .leftJoin(
            unitKerjaTable,
            eq(anggotaTable.unitKerjaId, unitKerjaTable.noUnitKerja),
          )
          .where(eq(anggotaTable.noAnggota, noAnggota))
          .limit(1),

        db
          .select()
          .from(potongGajiTable)
          .where(eq(potongGajiTable.noAnggota, noAnggota))
          .orderBy(desc(potongGajiTable.tanggalPotongGaji))
          .limit(1),

        db
          .select({
            jumlah: count(),
            total: sum(pinjamanTable.ajuanPinjaman).as("total"),
          })
          .from(pinjamanTable)
          .where(
            and(
              eq(pinjamanTable.noAnggota, noAnggota),
              eq(pinjamanTable.statusPinjaman, "PENDING"),
            ),
          ),

        db
          .select({
            jumlah: count(),
            total: sum(pengambilanSimpananTable.jumlahPengambilanSimpanan).as(
              "total",
            ),
          })
          .from(pengambilanSimpananTable)
          .where(
            and(
              eq(pengambilanSimpananTable.noAnggota, noAnggota),
              eq(
                pengambilanSimpananTable.statusPengambilanSimpanan,
                "PENDING",
              ),
            ),
          ),

        db
          .select({
            jumlah: count(),
            total: sum(pelunasanPinjamanTable.jumlahPelunasanPinjaman).as(
              "total",
            ),
          })
          .from(pelunasanPinjamanTable)
          .innerJoin(
            pinjamanTable,
            eq(pelunasanPinjamanTable.pinjamanId, pinjamanTable.noPinjaman),
          )
          .where(
            and(
              eq(pinjamanTable.noAnggota, noAnggota),
              eq(pelunasanPinjamanTable.statusPelunasanPinjaman, "PENDING"),
            ),
          ),

        db
          .select({ jumlah: count() })
          .from(pinjamanTable)
          .where(
            and(
              eq(pinjamanTable.noAnggota, noAnggota),
              eq(pinjamanTable.statusPinjaman, "COMPLETED"),
            ),
          ),

        db
          .select({
            nama: settingPendaftaranSimpananTable.namaPendaftaran,
            jenis: settingPendaftaranSimpananTable.jenisPendaftaranSimpanan,
            jumlahPilihan: pendaftaranSimpananTable.jumlahPilihan,
          })
          .from(pendaftaranSimpananTable)
          .innerJoin(
            settingPendaftaranSimpananTable,
            eq(
              pendaftaranSimpananTable.settingPendaftaranId,
              settingPendaftaranSimpananTable.idSettingPendaftaran,
            ),
          )
          .where(
            and(
              eq(pendaftaranSimpananTable.noAnggota, noAnggota),
              eq(
                settingPendaftaranSimpananTable.statusPendaftaranSimpanan,
                "OPEN",
              ),
            ),
          ),
      ]);

      const prof = profileRows[0];
      const pg = potongRows[0];

      const items: TDashboardAnggotaSummary["pending"]["items"] = [
        {
          key: "pinjaman",
          label: "Pengajuan Pinjaman",
          count: Number(pendingPinjRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(Number(pendingPinjRows[0]?.total ?? 0)),
        },
        {
          key: "pengambilan",
          label: "Pengambilan Simpanan",
          count: Number(pendingPengambilanRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(
            Number(pendingPengambilanRows[0]?.total ?? 0),
          ),
        },
        {
          key: "pelunasan",
          label: "Pelunasan Pinjaman",
          count: Number(pendingPelunasanRows[0]?.jumlah ?? 0),
          totalNominal: Math.round(Number(pendingPelunasanRows[0]?.total ?? 0)),
        },
      ];

      return {
        profile: prof
          ? {
              noAnggota: prof.noAnggota,
              namaAnggota: prof.namaAnggota,
              namaUnitKerja: prof.namaUnitKerja ?? "-",
              pilihanSukamana: Math.round(Number(prof.pilihanSukamana ?? 0)),
            }
          : null,
        potongGajiTerakhir: pg
          ? {
              tanggal: pg.tanggalPotongGaji,
              simpananWajib: Number(pg.simpananWajib ?? 0),
              simpananSukamana: Number(pg.simpananSukamana ?? 0),
              simpananBerjangka:
                Number(pg.simpananLebaran ?? 0) +
                Number(pg.simpananQurban ?? 0) +
                Number(pg.simpananUbar ?? 0),
              angsuranPinjaman:
                Math.round(Number(pg.jumlahAngsuranProduktif ?? 0)) +
                Math.round(Number(pg.jumlahAngsuranBarang ?? 0)),
              totalPotongan: Math.round(Number(pg.totalPotonganGaji ?? 0)),
            }
          : emptyAnggotaSummary().potongGajiTerakhir,
        pending: {
          totalCount: items.reduce((acc, item) => acc + item.count, 0),
          items,
        },
        pinjamanSelesaiCount: Number(completedPinjRows[0]?.jumlah ?? 0),
        simpananBerjangkaDiikuti: programRows.map((p) => ({
          nama: p.nama,
          jenis: p.jenis,
          jumlahPilihan: Math.round(Number(p.jumlahPilihan ?? 0)),
        })),
      };
    } catch (error) {
      console.error("error dashboard anggota summary:", error);
      return emptyAnggotaSummary();
    }
  },
  ["get-dashboard-anggota-summary"],
  {
    revalidate: 60,
    tags: [
      "get-profile",
      "get-simpanan",
      "get-pengambilan-simpanan",
      "get-pinjaman",
      "get-pelunasan-pinjaman",
      "get-history-potong-gaji",
      "get-pendaftar-simpanan",
    ],
  },
);
