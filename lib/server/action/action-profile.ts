"use server";
import { auth } from "@/lib/auth";
import {
  LABEL,
  tagsAnggotaRevalidate,
  tagsMasterRevalidate,
  tagsNumberRevalidate,
  tagsPotonganRevalidate,
} from "@/lib/constan";
import { db } from "@/lib/db";
import { anggotaTable, masterTable } from "@/lib/db/schema";
import { ProfileSchema } from "@/lib/schema/schema-profile";
import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import * as z from "zod";

export const updateProfile = async (values: z.infer<typeof ProfileSchema>) => {
  try {
    const validateValues = ProfileSchema.safeParse(values);

    if (!validateValues.success) {
      return { ok: false, message: LABEL.ERROR.INVALID_FIELD };
    }

    const session = await auth();

    if (!session?.user.id || !session.user.noAnggota) {
      return {
        ok: false,
        message: LABEL.ERROR.NOT_LOGIN,
      };
    }

    const result = await db.transaction(async (tx) => {
      const [updatedAnggota] = await tx
        .update(anggotaTable)
        .set({
          nikAnggota: validateValues.data.nikAnggota,
          nipAnggota: validateValues.data.nipAnggota || null,
          namaAnggota: validateValues.data.namaAnggota,
          tanggalLahirAnggota: validateValues.data.tanggalLahirAnggota,
          tempatLahirAnggota: validateValues.data.tempatLahirAnggota,
          jenisKelaminAnggota: validateValues.data.jenisKelaminAnggota,
          alamatAnggota: validateValues.data.alamatAnggota,
          noTelpAnggota: validateValues.data.noTelpAnggota,
          statusPekerjaan: validateValues.data.statusPekerjaan,
          jabatanId: Number(validateValues.data.jabatanId),
          unitKerjaId: Number(validateValues.data.unitKerjaId),
          bankAnggota: validateValues.data.bankAnggota,
          rekeningAnggota: validateValues.data.rekeningAnggota,
          pilihanSukamana: validateValues.data.pilihanSukamana?.toString(),
        })
        .where(eq(anggotaTable.noAnggota, session.user.noAnggota!))
        .returning();

      if (!updatedAnggota) {
        return null;
      }

      await tx
        .update(masterTable)
        .set({
          nikMaster: validateValues.data.nikAnggota,
          nipMaster: validateValues.data.nipAnggota || null,
          namaMaster: validateValues.data.namaAnggota,
          tanggalLahirMaster: validateValues.data.tanggalLahirAnggota,
          tempatLahirMaster: validateValues.data.tempatLahirAnggota,
          jenisKelaminMaster: validateValues.data.jenisKelaminAnggota,
          alamatMaster: validateValues.data.alamatAnggota,
          statusPekerjaan: validateValues.data.statusPekerjaan,
          jabatanId: Number(validateValues.data.jabatanId),
          unitKerjaId: Number(validateValues.data.unitKerjaId),
        })
        .where(eq(masterTable.username, updatedAnggota.username));

      return updatedAnggota;
    });

    if (!result) {
      return {
        ok: false,
        message: LABEL.INPUT.FAILED.UPDATE,
      };
    }

    const tagsToRevalidate = Array.from(
      new Set([
        ...tagsNumberRevalidate,
        ...tagsAnggotaRevalidate,
        ...tagsPotonganRevalidate,
        ...tagsMasterRevalidate,
      ]),
    );

    tagsToRevalidate.forEach((tag) => revalidateTag(tag));

    return {
      ok: true,
      message: LABEL.INPUT.SUCCESS.UPDATE,
    };
  } catch (error) {
    console.error("error update profile : ", error);
    return {
      ok: false,
      message: LABEL.ERROR.SERVER,
    };
  }
};
