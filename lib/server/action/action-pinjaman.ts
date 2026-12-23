"use server";

import { db } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { v4 as uuidv4 } from "uuid";
import {
  PengajuanPinjamanSchema,
  TambahPinjamanSchema,
  UpdateStatusPinjamanSchema,
} from "@/lib/schema/schema-pinjaman";
import {
  calculateAsuransi,
  calculateLoanInstallment,
  countReceive,
  formatToIDR,
  generateIdAngsuran,
  generateIdAsuransi,
  generateIdPinjaman,
  predictLoanBasedOnSalary,
} from "@/lib/helper";
import { ICalculateAsuransi } from "@/lib/types/pinjaman";
import { getTanggalLahirById } from "../data/data-anggota";
import {
  getLastIdAngsuran,
  getLastIdPinjaman,
  getLastPinjamanById,
  getMaxJumlahPinjamanById,
} from "../data/data-pinjaman";
import { uploadImage } from "./action-upload-image";
import { getLastIdAsuransi } from "../data/data-asuransi";
import { angsuranTable, asuransiTable, pinjamanTable } from "@/lib/db/schema";
import { revalidateTag } from "next/cache";
import {
  LABEL,
  tagsNotifikasiRevalidate,
  tagsPinjamanRevalidate,
  tagsPotonganRevalidate,
} from "@/lib/constan";
import { notifPinjaman } from "./action-notifikasi";
import { StatusAngsuranType, JenisPinjamanType } from "@/lib/types/helper";

const NET_RECEIVE_MIN_ERROR =
  "Jumlah pinjaman bersih yang diterima harus lebih dari Rp 0.";

async function resolveServerLoanLimit(
  noAnggota: string,
  jenisPinjaman: JenisPinjamanType,
) {
  const maxPinjamanRes = await getMaxJumlahPinjamanById(noAnggota);
  if (!maxPinjamanRes.ok) {
    return {
      ok: false as const,
      limit: 0,
      message: maxPinjamanRes.message || LABEL.ERROR.SERVER,
    };
  }

  const maxBaseLimit = maxPinjamanRes.maxPinjaman ?? 0;
  const limit =
    jenisPinjaman === "BARANG"
      ? maxBaseLimit > 0
        ? 750000
        : 0
      : maxBaseLimit;

  return { ok: true as const, limit, message: "" };
}

async function validateMemberLoanInput(values: unknown) {
  const session = await auth();

  if (!session?.user.noAnggota || !session?.user.role) {
    return {
      ok: false as const,
      message: LABEL.ERROR.NOT_LOGIN,
      data: null,
    };
  }

  const baseParsed = PengajuanPinjamanSchema(50000000).safeParse(values);
  if (!baseParsed.success) {
    return {
      ok: false as const,
      message: LABEL.ERROR.INVALID_FIELD,
      data: null,
    };
  }

  if (baseParsed.data.noAnggota !== session.user.noAnggota) {
    return {
      ok: false as const,
      message: LABEL.ERROR.NOT_ID_USER,
      data: null,
    };
  }

  const limitRes = await resolveServerLoanLimit(
    session.user.noAnggota,
    baseParsed.data.jenisPinjaman,
  );
  if (!limitRes.ok) {
    return {
      ok: false as const,
      message: limitRes.message,
      data: null,
    };
  }

  const parsed = PengajuanPinjamanSchema(limitRes.limit).safeParse(values);
  if (!parsed.success) {
    return {
      ok: false as const,
      message: parsed.error.issues[0]?.message || LABEL.ERROR.INVALID_FIELD,
      data: null,
    };
  }

  return { ok: true as const, message: "", data: parsed.data };
}

async function validatePetugasLoanInput(values: unknown) {
  const session = await auth();

  if (!session?.user.id || !session?.user.role) {
    return {
      ok: false as const,
      message: LABEL.ERROR.NOT_LOGIN,
      data: null,
    };
  }

  if (session.user.role === "USER") {
    return {
      ok: false as const,
      message: LABEL.ERROR.UNAUTHORIZED,
      data: null,
    };
  }

  const baseParsed = TambahPinjamanSchema(50000000).safeParse(values);
  if (!baseParsed.success) {
    return {
      ok: false as const,
      message: LABEL.ERROR.INVALID_FIELD,
      data: null,
    };
  }

  const limitRes = await resolveServerLoanLimit(
    baseParsed.data.noAnggota,
    baseParsed.data.jenisPinjaman,
  );
  if (!limitRes.ok) {
    return {
      ok: false as const,
      message: limitRes.message,
      data: null,
    };
  }

  const parsed = TambahPinjamanSchema(limitRes.limit).safeParse(values);
  if (!parsed.success) {
    return {
      ok: false as const,
      message: parsed.error.issues[0]?.message || LABEL.ERROR.INVALID_FIELD,
      data: null,
    };
  }

  return { ok: true as const, message: "", data: parsed.data };
}

export const validasiPinjaman = async (_limit: number, values: unknown) => {
  try {
    const validated = await validateMemberLoanInput(values);
    if (!validated.ok || !validated.data) {
      return { ok: false, message: validated.message, data: null };
    }

    const {
      ajuanPinjaman,
      jumlahPenghasilan,
      waktuPengembalian,
      noAnggota,
      jenisPinjaman,
    } = validated.data;

    const angsuran = calculateLoanInstallment(
      jumlahPenghasilan,
      ajuanPinjaman,
      waktuPengembalian,
    );

    if (!angsuran.isEligible) {
      const prediksi = predictLoanBasedOnSalary(
        jumlahPenghasilan,
        ajuanPinjaman,
      );

      const monthlyLimit = prediksi.monthlyInstallment;

      if (prediksi.maxLoanAmount > 0) {
        return {
          ok: false,
          message: `Maaf, pengajuan pinjaman belum memenuhi persyaratan. 
      Rekomendasi: Ajukan pinjaman sebesar ${formatToIDR(prediksi.maxLoanAmount)} 
      dengan waktu pengembalian ${prediksi.maxRepaymentTime} bulan.
      Batas maksimal angsuran bulanan: ${formatToIDR(monthlyLimit)}.`,
          data: null,
        };
      }

      return {
        ok: false,
        message: `Maaf, pengajuan pinjaman belum memenuhi persyaratan. 
    Batas maksimal angsuran per bulan adalah 35% dari gaji Anda, yaitu ${formatToIDR(
      monthlyLimit,
    )}.`,
        data: null,
      };
    } else {
      const [tanggalLahir, lastPinjaman] = await Promise.all([
        getTanggalLahirById(noAnggota),
        getLastPinjamanById(noAnggota, jenisPinjaman, "APPROVED"),
      ]);

      if (tanggalLahir.data === null) {
        return {
          ok: false,
          message:
            "Tanggal lahir tidak valid. Silakan perbarui di profil Anda.",
          data: null,
        };
      }

      if (!lastPinjaman.ok) {
        return {
          ok: false,
          message: lastPinjaman.message,
          data: null,
        };
      }

      const pelunasanValue =
        lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN" && lastPinjaman.data
          ? lastPinjaman.data.pelunasan
          : 0;

      if (jenisPinjaman === "BARANG") {
        const netReceive = countReceive(
          ajuanPinjaman,
          angsuran.admin,
          0,
          pelunasanValue,
        );
        if (netReceive <= 0) {
          return {
            ok: false,
            message: NET_RECEIVE_MIN_ERROR,
            data: null,
          };
        }

        return {
          ok: true,
          message: "Validasi pinjaman berhasil.",
          data: {
            lastPinjaman: {
              ok: lastPinjaman.ok,
              message: lastPinjaman.message,
            },
            pinjamanId: lastPinjaman.data?.pinjamanId ?? "-",
            totalPremi: 0,
            admin: angsuran.admin,
            pelunasan: pelunasanValue,
            monthlyInstallment: angsuran.monthlyInstallment,
            receive: netReceive,
          },
        };
      }

      const asuransi = calculateAsuransi(
        tanggalLahir.data,
        waktuPengembalian,
        ajuanPinjaman,
      );

      if (!asuransi.status) {
        return { ok: false, message: asuransi.message, data: null };
      }

      const netReceive = countReceive(
        ajuanPinjaman,
        angsuran.admin,
        asuransi.totalPremi,
        pelunasanValue,
      );
      if (netReceive <= 0) {
        return {
          ok: false,
          message: NET_RECEIVE_MIN_ERROR,
          data: null,
        };
      }

      const dataAsuransi: ICalculateAsuransi = {
        lastPinjaman: {
          ok: lastPinjaman.ok,
          message: lastPinjaman.message,
        },
        pinjamanId: lastPinjaman.data?.pinjamanId ?? "-",
        totalPremi: asuransi.totalPremi,
        admin: angsuran.admin,
        pelunasan: pelunasanValue,
        monthlyInstallment: angsuran.monthlyInstallment,
        receive: netReceive,
      };

      return {
        ok: true,
        message: "Validasi pinjaman berhasil.",
        data: dataAsuransi as ICalculateAsuransi,
      };
    }
  } catch (error) {
    console.error("error validasi pinjaman : ", error);
    return {
      ok: false,
      message: LABEL.ERROR.SERVER,
      data: null,
    };
  }
};

export const insertPinjaman = async (_limit: number, values: unknown) => {
  try {
    const validated = await validateMemberLoanInput(values);
    if (!validated.ok || !validated.data) {
      return {
        ok: false,
        message: validated.message,
      };
    }

    const {
      tujuanPinjaman,
      noAnggota,
      waktuPengembalian,
      jenisPinjaman,
      ajuanPinjaman,
      jumlahPenghasilan,
      strukGaji,
    } = validated.data;

    const angsuran = calculateLoanInstallment(
      jumlahPenghasilan,
      ajuanPinjaman,
      waktuPengembalian,
    );

    if (!angsuran.isEligible) {
      return {
        ok: false,
        message: "Pengajuan pinjaman belum memenuhi syarat!",
      };
    }

    const [
      tanggalLahir,
      lastPinjaman,
      lastIdPinjaman,
      lastIdAngsuran,
      lastIdAsuransi,
    ] = await Promise.all([
      getTanggalLahirById(noAnggota),
      getLastPinjamanById(noAnggota, jenisPinjaman, "APPROVED"),
      getLastIdPinjaman(jenisPinjaman),
      getLastIdAngsuran(),
      getLastIdAsuransi(),
    ]);

    if (!tanggalLahir.data) {
      return {
        ok: false,
        message: "Tanggal lahir tidak valid. Silakan perbarui di profil Anda.",
      };
    }

    if (!lastPinjaman.ok) {
      return { ok: false, message: lastPinjaman.message };
    }

    const pelunasanValue =
      lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN" && lastPinjaman.data
        ? lastPinjaman.data.pelunasan
        : 0;

    const pinjamanId = generateIdPinjaman(lastIdPinjaman, jenisPinjaman);
    const angsuranId = generateIdAngsuran(lastIdAngsuran);

    let premi = 0;
    let asuransiData = null;

    if (jenisPinjaman === "PRODUKTIF") {
      const asuransi = calculateAsuransi(
        tanggalLahir.data,
        waktuPengembalian,
        ajuanPinjaman,
      );

      if (!asuransi.status) {
        return { ok: false, message: asuransi.message };
      }

      premi = asuransi.totalPremi;

      asuransiData = {
        noAsuransi: generateIdAsuransi(lastIdAsuransi),
        pinjamanId,
        usiaAsuransi: asuransi.umur,
        tanggalAkhirAsuransi: asuransi.tglSelesaiAsuransi!,
        masaAsuransiTH: asuransi.tenor,
        masaAsuransiBL: 0,
        masaAsuransiJK: asuransi.tenor,
        premi,
      };
    }

    const netReceive = countReceive(
      ajuanPinjaman,
      angsuran.admin,
      premi,
      pelunasanValue,
    );

    if (netReceive <= 0) {
      return { ok: false, message: NET_RECEIVE_MIN_ERROR };
    }

    const newUUID = uuidv4();
    const nameStruk = `${noAnggota}/${newUUID}-struk-gaji.jpg`;

    const struk = await uploadImage(strukGaji, nameStruk, "struk-gaji");

    if (!struk.imageUrl) {
      return { ok: false, message: "Gagal upload struk gaji" };
    }

    const dataPinjaman = {
      noPinjaman: pinjamanId,
      tujuanPinjaman,
      noAnggota,
      waktuPengembalian,
      jenisPinjman: jenisPinjaman,
      ajuanPinjaman: ajuanPinjaman.toString(),
      jumlahDiterima: netReceive.toString(),
      strukGaji: struk.imageUrl,
      jumlahPenghasilan: jumlahPenghasilan.toString(),
    };

    const dataAngsuran = {
      noAngsuran: angsuranId,
      pinjamanId,
      angsuranPinjamanKe: 0,
      angsuranPinjamanDari: waktuPengembalian,
      jumlahAngsuran: angsuran.monthlyInstallment.toString(),
    };

    const result = await db.transaction(async (tx) => {
      const [insertPinjaman] = await tx
        .insert(pinjamanTable)
        .values(dataPinjaman)
        .returning();

      if (!insertPinjaman) {
        return null;
      }

      await tx.insert(angsuranTable).values(dataAngsuran);

      if (asuransiData) {
        await tx.insert(asuransiTable).values(asuransiData);
      }

      return insertPinjaman;
    });

    if (!result) {
      return {
        ok: false,
        message: "Pengajuan pinjaman gagal.",
      };
    }

    try {
      await notifPinjaman({ data: result });
    } catch (notifError) {
      console.error("Gagal membuat notifikasi pinjaman:", notifError);
    }

    const tagsToRevalidate = Array.from(
      new Set([...tagsPinjamanRevalidate, ...tagsNotifikasiRevalidate]),
    );

    tagsToRevalidate.forEach((tag) => revalidateTag(tag));

    return {
      ok: true,
      message: "Pengajuan pinjaman berhasil.",
    };
  } catch (error) {
    console.error("Error insert pinjaman:", error);
    return {
      ok: false,
      message: LABEL.ERROR.SERVER,
    };
  }
};

export const validasiTambahPinjaman = async (
  _limit: number,
  values: unknown,
) => {
  try {
    const validated = await validatePetugasLoanInput(values);
    if (!validated.ok || !validated.data) {
      return { ok: false, message: validated.message, data: null };
    }

    const {
      ajuanPinjaman,
      jumlahPenghasilan,
      waktuPengembalian,
      noAnggota,
      jenisPinjaman,
    } = validated.data;

    const angsuran = calculateLoanInstallment(
      jumlahPenghasilan,
      ajuanPinjaman,
      waktuPengembalian,
    );

    if (!angsuran.isEligible) {
      const prediksi = predictLoanBasedOnSalary(
        jumlahPenghasilan,
        ajuanPinjaman,
      );

      const monthlyLimit = prediksi.monthlyInstallment;

      if (prediksi.maxLoanAmount > 0) {
        return {
          ok: false,
          message: `Maaf, pengajuan pinjaman belum memenuhi persyaratan. 
      Rekomendasi: Ajukan pinjaman sebesar ${formatToIDR(prediksi.maxLoanAmount)} 
      dengan waktu pengembalian ${prediksi.maxRepaymentTime} bulan.
      Batas maksimal angsuran bulanan: ${formatToIDR(monthlyLimit)}.`,
          data: null,
        };
      }

      return {
        ok: false,
        message: `Maaf, pengajuan pinjaman belum memenuhi persyaratan. 
    Batas maksimal angsuran per bulan adalah 35% dari gaji Anda, yaitu ${formatToIDR(
      monthlyLimit,
    )}.`,
        data: null,
      };
    } else {
      const [tanggalLahir, lastPinjaman] = await Promise.all([
        getTanggalLahirById(noAnggota),
        getLastPinjamanById(noAnggota, jenisPinjaman, "APPROVED"),
      ]);

      if (tanggalLahir.data === null) {
        return {
          ok: false,
          message: "Tanggal lahir anggota tidak valid. Silakan perbarui.",
          data: null,
        };
      }

      if (["ERROR", "PENDING", "BELUM_LUNAS"].includes(lastPinjaman.status)) {
        return {
          ok: false,
          message: lastPinjaman.message,
          data: null,
        };
      }

      const pelunasanValue =
        lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN" && lastPinjaman.data
          ? lastPinjaman.data.pelunasan
          : 0;

      if (jenisPinjaman === "BARANG") {
        const netReceive = countReceive(
          ajuanPinjaman,
          angsuran.admin,
          0,
          pelunasanValue,
        );
        if (netReceive <= 0) {
          return {
            ok: false,
            message: NET_RECEIVE_MIN_ERROR,
            data: null,
          };
        }

        return {
          ok: true,
          message: "Validasi pinjaman berhasil.",
          data: {
            lastPinjaman: {
              ok: lastPinjaman.ok,
              message: lastPinjaman.message,
            },
            pinjamanId: lastPinjaman.data?.pinjamanId ?? "-",
            totalPremi: 0,
            admin: angsuran.admin,
            pelunasan: pelunasanValue,
            monthlyInstallment: angsuran.monthlyInstallment,
            receive: netReceive,
          },
        };
      }

      const asuransi = calculateAsuransi(
        tanggalLahir.data,
        waktuPengembalian,
        ajuanPinjaman,
      );

      if (!asuransi.status) {
        return { ok: false, message: asuransi.message, data: null };
      }

      const netReceive = countReceive(
        ajuanPinjaman,
        angsuran.admin,
        asuransi.totalPremi,
        pelunasanValue,
      );
      if (netReceive <= 0) {
        return {
          ok: false,
          message: NET_RECEIVE_MIN_ERROR,
          data: null,
        };
      }

      const dataAsuransi: ICalculateAsuransi = {
        lastPinjaman: {
          ok: lastPinjaman.ok,
          message: lastPinjaman.message,
        },
        pinjamanId: lastPinjaman.data?.pinjamanId ?? "-",
        totalPremi: asuransi.totalPremi,
        admin: angsuran.admin,
        pelunasan: pelunasanValue,
        monthlyInstallment: angsuran.monthlyInstallment,
        receive: netReceive,
      };

      return {
        ok: true,
        message: "Validasi pinjaman berhasil.",
        data: dataAsuransi as ICalculateAsuransi,
      };
    }
  } catch (error) {
    console.error("error validasi pinjaman : ", error);
    return {
      ok: false,
      message: LABEL.ERROR.SERVER,
      data: null,
    };
  }
};

export const tambahPinjaman = async (_limit: number, values: unknown) => {
  try {
    const validated = await validatePetugasLoanInput(values);
    if (!validated.ok || !validated.data) {
      return {
        ok: false,
        message: validated.message,
      };
    }

    const {
      tujuanPinjaman,
      tanggalPinjaman,
      noAnggota,
      waktuPengembalian,
      jenisPinjaman,
      ajuanPinjaman,
      jumlahPenghasilan,
      strukGaji,
      isAngsuran,
      angsuran,
    } = validated.data;

    const calculateAngsuran = calculateLoanInstallment(
      jumlahPenghasilan,
      ajuanPinjaman,
      waktuPengembalian,
    );

    if (!calculateAngsuran.isEligible) {
      return {
        ok: false,
        message: "Pengajuan pinjaman belum memenuhi syarat!",
      };
    }

    const [
      tanggalLahir,
      lastPinjaman,
      lastIdPinjaman,
      lastIdAngsuran,
      lastIdAsuransi,
    ] = await Promise.all([
      getTanggalLahirById(noAnggota),
      getLastPinjamanById(noAnggota, jenisPinjaman, "APPROVED"),
      getLastIdPinjaman(jenisPinjaman),
      getLastIdAngsuran(),
      getLastIdAsuransi(),
    ]);

    if (!tanggalLahir.data) {
      return {
        ok: false,
        message: "Tanggal lahir tidak valid. Silakan perbarui di profil Anda.",
      };
    }

    if (["ERROR", "PENDING", "BELUM_LUNAS"].includes(lastPinjaman.status)) {
      return {
        ok: false,
        message: lastPinjaman.message,
      };
    }

    const pelunasanValue =
      lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN" && lastPinjaman.data
        ? lastPinjaman.data.pelunasan
        : 0;

    const pinjamanId = generateIdPinjaman(lastIdPinjaman, jenisPinjaman);
    let currentAngsuranId = lastIdAngsuran;

    let premi = 0;
    let asuransiData = null;
    let updatePinjaman = null;
    let updateAngsuran = null;

    if (jenisPinjaman === "PRODUKTIF") {
      const asuransi = calculateAsuransi(
        tanggalLahir.data,
        waktuPengembalian,
        ajuanPinjaman,
      );

      if (!asuransi.status) {
        return { ok: false, message: asuransi.message };
      }

      premi = asuransi.totalPremi;

      asuransiData = {
        noAsuransi: generateIdAsuransi(lastIdAsuransi),
        pinjamanId,
        usiaAsuransi: asuransi.umur,
        tanggalAkhirAsuransi: asuransi.tglSelesaiAsuransi!,
        masaAsuransiTH: asuransi.tenor,
        masaAsuransiBL: 0,
        masaAsuransiJK: asuransi.tenor,
        premi,
      };
    }

    if (lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN") {
      if (
        !lastPinjaman.data?.angsuranKe ||
        !lastPinjaman.data?.angsuranDari
      ) {
        return {
          ok: false,
          message: "Data angsuran sebelumnya tidak ditemukan",
        };
      }

      updatePinjaman = true;
      currentAngsuranId = generateIdAngsuran(currentAngsuranId);
      updateAngsuran = {
        noAngsuran: currentAngsuranId,
        pinjamanId: lastPinjaman.data.pinjamanId,
        angsuranPinjamanKe: lastPinjaman.data.angsuranKe + 1,
        angsuranPinjamanDari: lastPinjaman.data.angsuranDari,
        jumlahAngsuran: lastPinjaman.data.pelunasan.toString(),
        statusAngsuran: "COMPLETED" as StatusAngsuranType,
      };
    }

    const netReceive = countReceive(
      ajuanPinjaman,
      calculateAngsuran.admin,
      premi,
      pelunasanValue,
    );

    if (netReceive <= 0) {
      return { ok: false, message: NET_RECEIVE_MIN_ERROR };
    }

    let strukUrl: string | null = null;

    if (strukGaji instanceof File) {
      const newUUID = uuidv4();
      const nameStruk = `${noAnggota}/${newUUID}-struk-gaji.jpg`;
      const struk = await uploadImage(strukGaji, nameStruk, "struk-gaji");
      if (!struk.imageUrl) {
        return { ok: false, message: "Gagal upload struk gaji" };
      }
      strukUrl = struk.imageUrl;
    }

    const dataPinjaman = {
      noPinjaman: pinjamanId,
      tujuanPinjaman,
      noAnggota,
      tanggalPinjaman,
      waktuPengembalian,
      jenisPinjman: jenisPinjaman,
      ajuanPinjaman: ajuanPinjaman.toString(),
      jumlahDiterima: netReceive.toString(),
      strukGaji: strukUrl ?? "none",
      jumlahPenghasilan: jumlahPenghasilan.toString(),
    };

    const dataAngsuran =
      isAngsuran && angsuran && angsuran.length > 0
        ? angsuran.map((item) => {
            currentAngsuranId = generateIdAngsuran(currentAngsuranId);
            return {
              noAngsuran: currentAngsuranId,
              tanggalAngsuran: item.tanggalAngsuran,
              pinjamanId,
              angsuranPinjamanKe: item.keAngsuran,
              angsuranPinjamanDari: waktuPengembalian,
              jumlahAngsuran: item.jumlahAngsuran.toString(),
              statusAngsuran: "ONPROGRESS" as StatusAngsuranType,
            };
          })
        : (() => {
            currentAngsuranId = generateIdAngsuran(currentAngsuranId);
            return [
              {
                noAngsuran: currentAngsuranId,
                pinjamanId,
                angsuranPinjamanKe: 0,
                angsuranPinjamanDari: waktuPengembalian,
                jumlahAngsuran: calculateAngsuran.monthlyInstallment.toString(),
                statusAngsuran: "ONPROGRESS" as StatusAngsuranType,
              },
            ];
          })();

    const result = await db.transaction(async (tx) => {
      try {
        if (updatePinjaman && updateAngsuran) {
          const [isCompleted] = await tx
            .update(pinjamanTable)
            .set({ statusPinjaman: "COMPLETED" })
            .where(eq(pinjamanTable.noPinjaman, updateAngsuran.pinjamanId))
            .returning();

          if (!isCompleted)
            throw new Error("Gagal menyelesaikan pinjaman sebelumnya");

          await tx.insert(angsuranTable).values(updateAngsuran);

          await tx
            .update(angsuranTable)
            .set({ statusAngsuran: "COMPLETED" })
            .where(eq(angsuranTable.pinjamanId, updateAngsuran.pinjamanId));
        }

        const [insertPinjaman] = await tx
          .insert(pinjamanTable)
          .values(dataPinjaman)
          .returning();

        if (!insertPinjaman) throw new Error("Gagal menyimpan data pinjaman");

        await tx.insert(angsuranTable).values(dataAngsuran);

        if (asuransiData) {
          await tx.insert(asuransiTable).values(asuransiData);
        }

        return insertPinjaman;
      } catch (err) {
        console.error("Error di dalam transaction:", err); // ← tambah ini
        throw err; // pastikan di-rethrow
      }
    });

    if (!result) {
      return {
        ok: false,
        message: "Pengajuan pinjaman gagal.",
      };
    }

    await notifPinjaman({ data: result }).catch((err) => {
      console.error("Gagal kirim notifikasi:", err); // gagal notif tidak gagalkan keseluruhan
    });

    const tagsToRevalidate = Array.from(
      new Set([...tagsPinjamanRevalidate, ...tagsNotifikasiRevalidate]),
    );

    tagsToRevalidate.forEach((tag) => revalidateTag(tag));

    return {
      ok: true,
      message: "Pengajuan pinjaman berhasil.",
    };
  } catch (error) {
    console.error("Error insert pinjaman:", error);
    return {
      ok: false,
      message: error instanceof Error ? error.message : LABEL.ERROR.SERVER,
    };
  }
};

export const updateStatusPinjaman = async (values: unknown) => {
  try {
    const session = await auth();

    if (!session?.user.id || !session?.user.role) {
      return {
        ok: false,
        message: LABEL.ERROR.NOT_LOGIN,
      };
    }

    if (session.user.role === "USER") {
      return {
        ok: false,
        message: LABEL.ERROR.UNAUTHORIZED,
      };
    }

    const validateValues = UpdateStatusPinjamanSchema.safeParse(values);

    if (!validateValues.success) {
      return { ok: false, message: LABEL.ERROR.INVALID_FIELD };
    }

    const { pinjamanId, noAnggota, jenisPinjaman, action } =
      validateValues.data;

    const lastPinjaman =
      action === "APPROVED"
        ? await getLastPinjamanById(noAnggota, jenisPinjaman, "APPROVED")
        : null;
    const lastIdAngsuran =
      action === "APPROVED" &&
      lastPinjaman?.data &&
      lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN"
        ? await getLastIdAngsuran()
        : null;

    const txResult = await db.transaction(async (tx) => {
      const [target] = await tx
        .select({
          statusPinjaman: pinjamanTable.statusPinjaman,
          jumlahDiterima: pinjamanTable.jumlahDiterima,
        })
        .from(pinjamanTable)
        .where(eq(pinjamanTable.noPinjaman, pinjamanId))
        .for("update")
        .limit(1);

      if (!target || target.statusPinjaman !== "PENDING") {
        return { ok: false as const, reason: "NOT_PENDING" as const };
      }

      if (action === "APPROVED" && Number(target.jumlahDiterima) <= 0) {
        return { ok: false as const, reason: "INVALID_NET_RECEIVE" as const };
      }

      const [updated] = await tx
        .update(pinjamanTable)
        .set({ statusPinjaman: action })
        .where(
          and(
            eq(pinjamanTable.noPinjaman, pinjamanId),
            eq(pinjamanTable.statusPinjaman, "PENDING"),
          ),
        )
        .returning();

      if (!updated) {
        return { ok: false as const, reason: "NOT_PENDING" as const };
      }

      if (
        action === "APPROVED" &&
        lastPinjaman?.data &&
        lastPinjaman.status === "SUDAH_LUNAS_SEBAGIAN"
      ) {
        const {
          pinjamanId: oldPinjamanId,
          angsuranKe,
          angsuranDari,
          pelunasan,
        } = lastPinjaman.data;

        await tx
          .update(pinjamanTable)
          .set({ statusPinjaman: "COMPLETED" })
          .where(eq(pinjamanTable.noPinjaman, oldPinjamanId));

        await tx.insert(angsuranTable).values({
          noAngsuran: generateIdAngsuran(lastIdAngsuran),
          pinjamanId: oldPinjamanId,
          angsuranPinjamanKe: angsuranKe + 1,
          angsuranPinjamanDari: angsuranDari,
          jumlahAngsuran: pelunasan.toString(),
          statusAngsuran: "COMPLETED",
        });

        await tx
          .update(angsuranTable)
          .set({ statusAngsuran: "COMPLETED" })
          .where(eq(angsuranTable.pinjamanId, oldPinjamanId));
      }

      return { ok: true as const, data: updated };
    });

    if (txResult.ok) {
      await notifPinjaman({ data: txResult.data });

      const tagsToRevalidate = Array.from(
        new Set([
          ...tagsPinjamanRevalidate,
          ...tagsPotonganRevalidate,
          ...tagsNotifikasiRevalidate,
        ]),
      );

      tagsToRevalidate.forEach((tag) => revalidateTag(tag));

      return { ok: true, message: "update pinjaman berhasil" };
    }

    if (txResult.reason === "INVALID_NET_RECEIVE") {
      return {
        ok: false,
        message: NET_RECEIVE_MIN_ERROR,
      };
    }

    return {
      ok: false,
      message: "Pinjaman tidak ditemukan atau sudah diproses",
    };
  } catch (error) {
    console.error("error update status pinjaman : ", error);
    return {
      ok: false,
      message: LABEL.ERROR.SERVER,
    };
  }
};
