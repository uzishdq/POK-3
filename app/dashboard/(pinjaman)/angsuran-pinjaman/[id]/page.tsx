import { columnAngsuran } from "@/components/columns/column-pinjaman";
import TableDateWrapper from "@/components/table/table-date-wrapper";
import { RenderError } from "@/components/ui/render-error";
import { auth } from "@/lib/auth";
import { LABEL } from "@/lib/constan";
import { isPinjamanIdValid } from "@/lib/helper";
import {
  getAngsuranById,
  getPinjamanOwnerByNo,
} from "@/lib/server/data/data-pinjaman";
import React from "react";

export default async function AngsuranPinjaman({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!isPinjamanIdValid(id)) {
    return RenderError("Angsuran Pinjaman", "Data Tidak ditemukan.");
  }

  const session = await auth();
  const noAnggota = session?.user.noAnggota;
  const role = session?.user.role;

  if (!noAnggota || !role) {
    return RenderError(
      "Angsuran Pinjaman",
      "Sesi Anda telah berakhir. Silakan login kembali."
    );
  }

  const [angsuran, owner] = await Promise.all([
    getAngsuranById(id),
    role === "USER" ? getPinjamanOwnerByNo(id) : Promise.resolve(null),
  ]);

  if (!angsuran.ok || !angsuran.data) {
    return RenderError("Angsuran Pinjaman", LABEL.ERROR.DESCRIPTION);
  }

  if (role === "USER") {
    if (!owner?.ok || owner.noAnggota !== noAnggota) {
      return RenderError("Angsuran Pinjaman", "Data Tidak ditemukan.");
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-8">
      <div className="text-2xl font-medium">Angsuran Pinjaman</div>
      <TableDateWrapper
        header="Detail Angsuran"
        description={`Data Angsuran Pinjaman : ${id}`}
        searchBy="noAngsuran"
        labelSearch="no angsuran"
        filterDate="tanggalAngsuran"
        data={angsuran.data}
        columns={columnAngsuran}
      />
    </div>
  );
}
