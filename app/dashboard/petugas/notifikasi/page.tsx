import { columnNotifikasi } from "@/components/columns/column-notifikasi";
import {
  BulkNotifForm,
  CsvNotifForm,
  SingleNotifForm,
} from "@/components/form/notifikasi/form-notifikasi";
import TableDateWrapper from "@/components/table/table-date-wrapper";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RenderError } from "@/components/ui/render-error";
import { LABEL } from "@/lib/constan";
import { getNotifikasi } from "@/lib/server/data/data-notifikasi";
import { Bell, CheckCircle2, Clock, XCircle } from "lucide-react";
import React from "react";

export const dynamic = "force-dynamic";

export default async function Notifikasi() {
  const notifikasi = await getNotifikasi();

  if (!notifikasi.ok || !notifikasi.data) {
    return RenderError("Notifikasi", LABEL.ERROR.DESCRIPTION);
  }

  const rows = notifikasi.data;
  const counts = rows.reduce(
    (acc, item) => {
      if (item.statusNotification === "SENT") acc.sent += 1;
      else if (item.statusNotification === "PENDING") acc.pending += 1;
      else if (item.statusNotification === "FAILED") acc.failed += 1;

      const msg = item.messageNotification ?? "";
      if (msg.includes("Undangan RAT Tahun Buku 2026")) acc.rat += 1;
      if (msg.includes("Pemberitahuan Simpanan")) acc.simpanan += 1;
      if (msg.includes("Pemberitahuan Angsuran Pinjaman")) acc.angsuran += 1;
      return acc;
    },
    { sent: 0, pending: 0, failed: 0, rat: 0, simpanan: 0, angsuran: 0 },
  );

  const total = rows.length;
  const sentPct = total > 0 ? Math.round((counts.sent / total) * 100) : 0;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8 min-w-0">
      <div className="text-xl sm:text-2xl font-medium">Notifikasi</div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 md:gap-6">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Notifikasi
            </CardTitle>
            <Bell className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tabular-nums">{total}</div>
            <p className="text-xs text-muted-foreground">
              Seluruh antrean &amp; riwayat pesan
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Sudah Terkirim
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold text-green-600 tabular-nums">
              {counts.sent}
            </div>
            <p className="text-xs text-muted-foreground">
              {sentPct}% berstatus SENT
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Belum Terkirim
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold text-amber-600 tabular-nums">
              {counts.pending}
            </div>
            <p className="text-xs text-muted-foreground">
              Antrean PENDING menunggu kirim
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Gagal Kirim
            </CardTitle>
            <XCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold text-red-600 tabular-nums">
              {counts.failed}
            </div>
            <p className="text-xs text-muted-foreground">
              Berstatus FAILED
            </p>
          </CardContent>
        </Card>
      </div>

      <TableDateWrapper
        header="Data Notifikasi Anggota"
        description="Menampilkan semua notifikasi yang dikirim kepada anggota"
        searchBy="messageNotification"
        labelSearch="isi pesan, nama, atau no telp"
        filterDate="tanggalNotification"
        initialColumnVisibility={{ jenisPesan: false }}
        selectFilters={[
          {
            columnId: "jenisPesan",
            allLabel: "Semua Jenis Pesan",
            placeholder: "Filter Jenis Pesan",
            className: "w-full sm:w-[240px]",
            options: [
              {
                label: `Undangan RAT 2026 (${counts.rat})`,
                value: "Undangan RAT Tahun Buku 2026",
              },
              {
                label: `Pemberitahuan Simpanan (${counts.simpanan})`,
                value: "Pemberitahuan Simpanan",
              },
              {
                label: `Pemberitahuan Angsuran (${counts.angsuran})`,
                value: "Pemberitahuan Angsuran Pinjaman",
              },
            ],
          },
          {
            columnId: "statusNotification",
            allLabel: "Semua Status",
            placeholder: "Filter Status",
            className: "w-full sm:w-[170px]",
            options: [
              { label: `PENDING (${counts.pending})`, value: "PENDING" },
              { label: `SENT (${counts.sent})`, value: "SENT" },
              { label: `FAILED (${counts.failed})`, value: "FAILED" },
            ],
          },
        ]}
        data={rows}
        columns={columnNotifikasi}
      >
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <SingleNotifForm />
          <CsvNotifForm />
          <BulkNotifForm />
        </div>
      </TableDateWrapper>
    </div>
  );
}
