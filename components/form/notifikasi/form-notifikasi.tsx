"use client";
import * as z from "zod";
import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import FormModal from "../form-modal";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  BulkNotifFormSchema,
  CsvNotifFormSchema,
  SingleNotifFormSchema,
} from "@/lib/schema/schema-notifikasi";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  cekKoneksiWa,
  kirimNotifCsv,
  kirimNotifTunggal,
  notifAnggotaAll,
} from "@/lib/server/action/action-notifikasi";
import {
  extractRecipientsFromMatrix,
  formatCsvNotificationMessage,
  ParseCsvRecipientsResult,
  parseCsvRows,
} from "@/lib/notif-csv";
import ExcelJS from "exceljs";
import { Download, FileSpreadsheet, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

function BulkNotifForm() {
  const [isPending, startTranssition] = React.useTransition();
  const [test, setTest] = React.useState(false);

  const form = useForm<z.infer<typeof BulkNotifFormSchema>>({
    resolver: zodResolver(BulkNotifFormSchema),
    defaultValues: {
      title: "",
      text: "",
    },
    mode: "onChange",
  });

  const onSubmit = (values: z.infer<typeof BulkNotifFormSchema>) => {
    startTranssition(() => {
      notifAnggotaAll(values).then((data) => {
        if (data.ok) {
          form.reset();
          toast.success(data.message);
        } else {
          toast.error(data.message);
        }
      });
    });
  };

  const onTest = async () => {
    setTest(true);
    try {
      const data = await cekKoneksiWa();
      if (data.ok) {
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Gagal memeriksa koneksi WhatsApp.");
    } finally {
      setTest(false);
    }
  };

  return (
    <FormModal
      buttonLabel="Kirim Pesan"
      title="Kirim Notifikasi"
      desc="Notifikasi dikirim ke seluruh Anggota Koperasi"
      className="h-fit"
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input {...field} type="text" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Pesan</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Tuliskan pesan yang ingin dikirim"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending} className="w-full">
              {isPending ? "Loading..." : "Kirim"}
            </Button>
          </DialogFooter>
        </form>
      </Form>
      <Button variant="secondary" disabled={test} onClick={onTest}>
        {test ? "Loading..." : "Test"}
      </Button>
    </FormModal>
  );
}

function SingleNotifForm() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const form = useForm<z.infer<typeof SingleNotifFormSchema>>({
    resolver: zodResolver(SingleNotifFormSchema),
    defaultValues: {
      noTelp: "",
      message:
        "Tes koneksi WhatsApp Fonnte dari Koperasi Karyawan Yayasan Al Ghifari.",
    },
    mode: "onChange",
  });

  const onSubmit = (values: z.infer<typeof SingleNotifFormSchema>) => {
    startTransition(() => {
      kirimNotifTunggal(values).then((data) => {
        if (data.ok) {
          toast.success(data.message);
          form.reset({
            noTelp: "",
            message:
              "Tes koneksi WhatsApp Fonnte dari Koperasi Karyawan Yayasan Al Ghifari.",
          });
          setOpen(false);
          router.refresh();
        } else {
          toast.error(data.message);
          router.refresh();
        }
      });
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <Send className="h-4 w-4" />
          <span>Kirim ke No. Tertentu</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="overflow-auto sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Test Kirim ke Nomor Tertentu</DialogTitle>
          <DialogDescription>
            Kirim pesan WhatsApp langsung via Fonnte ke 1 nomor tujuan untuk
            pengujian.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="noTelp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nomor WhatsApp</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="tel"
                      placeholder="081234567890 atau 6281234567890"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Pesan</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={4}
                      placeholder="Tuliskan pesan uji coba"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Mengirim..." : "Kirim Sekarang"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function CsvNotifForm() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [fileName, setFileName] = React.useState("");
  const [parseResult, setParseResult] =
    React.useState<ParseCsvRecipientsResult | null>(null);
  const [previewIdx, setPreviewIdx] = React.useState(0);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const form = useForm<z.infer<typeof CsvNotifFormSchema>>({
    resolver: zodResolver(CsvNotifFormSchema),
    defaultValues: {
      useTemplate: true,
      title: "",
      text: "",
      recipients: [],
    },
    mode: "onChange",
  });

  const recipients = form.watch("recipients");
  const useTemplate = form.watch("useTemplate");
  const titleValue = form.watch("title") ?? "";
  const textValue = form.watch("text") ?? "";
  const activeRecipient = recipients[previewIdx] ?? recipients[0];
  const previewName = activeRecipient?.nama || "Raisa Amalia";
  const previewPhone = activeRecipient?.noTelp || "6281234567890";
  const previewMessage = formatCsvNotificationMessage({
    useTemplate,
    title: titleValue || "Judul Notifikasi",
    nama: previewName,
    noAnggotaLama: activeRecipient?.noAnggotaLama,
    text: textValue || "Isi pesan notifikasi...",
  });

  const handleDownloadTemplate = () => {
    const sample = [
      "no_telp,nama",
      "6281234567890,Dimas Alifianto",
      "081234567891,Rd. H. Yudi Suryadi",
      "085612345678,Karyawan Non POK",
    ].join("\n");
    const blob = new Blob([`\uFEFF${sample}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "template_notifikasi_anggota.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setFileName("");
      setParseResult(null);
      form.setValue("recipients", [], { shouldValidate: true });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ukuran file maksimal 5MB.");
      return;
    }

    try {
      let matrix: string[][] = [];
      const lower = file.name.toLowerCase();

      if (lower.endsWith(".csv") || file.type === "text/csv") {
        const text = await file.text();
        matrix = parseCsvRows(text);
      } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const buffer = await file.arrayBuffer();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer);
        const sheet = workbook.worksheets[0];
        if (!sheet) {
          toast.error("Worksheet tidak ditemukan di dalam file.");
          return;
        }
        sheet.eachRow((row) => {
          const vals = row.values as (string | number | null | undefined)[];
          matrix.push(
            vals
              .slice(1)
              .map((cell) => (cell === null || cell === undefined ? "" : String(cell).trim())),
          );
        });
      } else {
        toast.error("Format file harus .csv atau .xlsx/.xls");
        return;
      }

      const parsed = extractRecipientsFromMatrix(matrix);
      setFileName(file.name);
      setParseResult(parsed);
      setPreviewIdx(0);
      form.setValue("recipients", parsed.recipients, { shouldValidate: true });

      if (parsed.recipients.length === 0) {
        toast.error(
          parsed.skipped[0]?.reason ?? "Tidak ada penerima valid di file.",
        );
      } else {
        toast.success(`${parsed.recipients.length} penerima valid terbaca.`);
      }
    } catch {
      toast.error("Gagal membaca file. Pastikan format CSV/Excel valid.");
    }
  };

  const onSubmit = (values: z.infer<typeof CsvNotifFormSchema>) => {
    startTransition(() => {
      kirimNotifCsv(values).then((data) => {
        if (data.ok) {
          toast.success(data.message);
          form.reset({ useTemplate: true, title: "", text: "", recipients: [] });
          setFileName("");
          setParseResult(null);
          setPreviewIdx(0);
          if (fileInputRef.current) fileInputRef.current.value = "";
          setOpen(false);
          router.refresh();
        } else {
          toast.error(data.message);
        }
      });
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <FileSpreadsheet className="h-4 w-4" />
          <span>Kirim via CSV</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle>Kirim Notifikasi via CSV / Excel</DialogTitle>
          <DialogDescription>
            Kirim notifikasi ke semua daftar nomor (termasuk yang belum
            terdaftar di POK). Pesan masuk antrean PENDING untuk diproses cron.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2 rounded-md border bg-muted/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Format kolom (berurutan): Kolom 1 <code>no_telp</code>, Kolom 2{" "}
                  <code>nama</code>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={handleDownloadTemplate}
                >
                  <Download className="h-3.5 w-3.5" />
                  Contoh CSV
                </Button>
              </div>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
              />
              {parseResult ? (
                <div className="space-y-1 text-xs">
                  <p className="font-medium text-green-700">
                    {fileName}: {parseResult.recipients.length} penerima siap
                    dikirim
                    {parseResult.skipped.length > 0 ? (
                      <span className="ml-2 text-amber-700">
                        • {parseResult.skipped.length} baris dilewati
                      </span>
                    ) : null}
                  </p>
                  {parseResult.recipients.length > 0 ? (
                    <div className="space-y-1">
                      <div className="max-h-36 overflow-y-auto rounded border bg-background">
                        <table className="w-full text-left text-[11px]">
                          <thead className="sticky top-0 bg-muted/90 text-muted-foreground">
                            <tr>
                              <th className="w-10 px-2 py-1 font-medium">#</th>
                              <th className="px-2 py-1 font-medium">No. Telp</th>
                              <th className="px-2 py-1 font-medium">Nama</th>
                            </tr>
                          </thead>
                          <tbody>
                            {parseResult.recipients
                              .slice(0, 50)
                              .map((item, idx) => {
                                const isSelected = idx === previewIdx;
                                return (
                                  <tr
                                    key={`${item.noTelp}-${idx}`}
                                    onClick={() => setPreviewIdx(idx)}
                                    className={`cursor-pointer border-t transition-colors ${
                                      isSelected
                                        ? "bg-primary/10 font-medium"
                                        : "hover:bg-muted/40"
                                    }`}
                                  >
                                    <td className="px-2 py-1 text-muted-foreground">
                                      {idx + 1}
                                    </td>
                                    <td className="px-2 py-1 font-mono">
                                      {item.noTelp}
                                    </td>
                                    <td className="px-2 py-1">{item.nama}</td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Klik baris untuk melihat pratinjau pesan penerima
                        tersebut
                        {parseResult.recipients.length > 50
                          ? ` (menampilkan 50 dari ${parseResult.recipients.length} data)`
                          : "."}
                      </p>
                    </div>
                  ) : null}
                  {parseResult.skipped.length > 0 ? (
                    <div className="max-h-20 overflow-y-auto rounded bg-amber-50 p-2 text-[11px] text-amber-800">
                      {parseResult.skipped.slice(0, 5).map((item, idx) => (
                        <div key={`${item.row}-${idx}`}>
                          Baris {item.row}: {item.reason}
                        </div>
                      ))}
                      {parseResult.skipped.length > 5 ? (
                        <div>
                          ...dan {parseResult.skipped.length - 5} baris lainnya
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {form.formState.errors.recipients?.message ? (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.recipients.message}
                </p>
              ) : null}
            </div>

            <FormField
              control={form.control}
              name="useTemplate"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel>Format Pesan</FormLabel>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={field.value ? "default" : "outline"}
                      className="h-auto justify-start px-3 py-2 text-left"
                      onClick={() => {
                        field.onChange(true);
                        form.trigger("title");
                      }}
                    >
                      <div>
                        <div className="text-xs font-semibold">
                          Template KOPKAR
                        </div>
                        <div className="text-[11px] font-normal opacity-80">
                          Otomatis Title, _Assalamualaikum_, &amp; Penutup
                        </div>
                      </div>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={!field.value ? "default" : "outline"}
                      className="h-auto justify-start px-3 py-2 text-left"
                      onClick={() => {
                        field.onChange(false);
                        form.clearErrors("title");
                      }}
                    >
                      <div>
                        <div className="text-xs font-semibold">
                          Pesan Bebas (Custom)
                        </div>
                        <div className="text-[11px] font-normal opacity-80">
                          Kirim apa adanya (bisa pakai {"{nama}"})
                        </div>
                      </div>
                    </Button>
                  </div>
                </FormItem>
              )}
            />

            {useTemplate ? (
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="text"
                        placeholder="Contoh: Undangan RAT Tahun Buku 2026"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="text"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>Pesan</FormLabel>
                    <span className="text-xs text-muted-foreground">
                      {textValue.length}/4000
                    </span>
                  </div>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={5}
                      placeholder={
                        useTemplate
                          ? "Tuliskan isi pesan saja (salam _Assalamualaikum_, nama penerima, dan penutup otomatis ditambahkan template)"
                          : "Tuliskan pesan lengkap Anda apa adanya (gunakan {nama} jika ingin menyisipkan nama penerima)"
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-1.5 rounded-md border bg-muted/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                <span>Pratinjau Pesan WA sebelum generate:</span>
                <span>
                  {previewName} ({previewPhone})
                </span>
              </div>
              <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs text-foreground">
                {previewMessage}
              </pre>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={isPending || recipients.length === 0}
                className="w-full"
              >
                {isPending
                  ? "Menyimpan Antrean..."
                  : `Masukkan Antrean (${recipients.length} Penerima)`}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export { BulkNotifForm, CsvNotifForm, SingleNotifForm };
