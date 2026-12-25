import * as z from "zod";

export const BulkNotifFormSchema = z.object({
  title: z
    .string({ required_error: "Title wajib diisi" })
    .trim()
    .min(5, "Title minimal 5 karakter")
    .max(100, "Title maksimal 100 karakter"),
  text: z
    .string({ required_error: "Pesan wajib diisi" })
    .trim()
    .min(5, "Pesan minimal 5 karakter")
    .max(4000, "Pesan maksimal 4000 karakter"),
});

export const CsvNotifRecipientSchema = z.object({
  noAnggotaLama: z.string().trim().max(30),
  nama: z
    .string({ required_error: "Nama wajib diisi" })
    .trim()
    .min(1, "Nama wajib diisi")
    .max(255, "Nama maksimal 255 karakter"),
  noTelp: z
    .string({ required_error: "Nomor WA wajib diisi" })
    .trim()
    .refine(
      (val) => {
        const digits = val.replace(/[^\d]/g, "");
        return /^(08|62)\d{8,13}$/.test(digits);
      },
      {
        message: "Nomor WA tidak valid",
      },
    ),
});

export const CsvNotifFormSchema = z
  .object({
    useTemplate: z.boolean(),
    title: z.string().trim().max(100, "Title maksimal 100 karakter"),
    text: z
      .string({ required_error: "Pesan wajib diisi" })
      .trim()
      .min(5, "Pesan minimal 5 karakter")
      .max(4000, "Pesan maksimal 4000 karakter"),
    recipients: z
      .array(CsvNotifRecipientSchema)
      .min(1, "Unggah file CSV/Excel berisi minimal 1 penerima valid")
      .max(2000, "Maksimal 2000 penerima per upload"),
  })
  .superRefine((data, ctx) => {
    if (data.useTemplate && data.title.length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["title"],
        message: "Title minimal 5 karakter",
      });
    }
  });

export const SingleNotifFormSchema = z.object({
  noTelp: z
    .string({ required_error: "Nomor WA wajib diisi" })
    .trim()
    .refine(
      (val) => {
        const digits = val.replace(/[^\d]/g, "");
        return /^(08|62)\d{8,13}$/.test(digits);
      },
      {
        message:
          "Nomor WA tidak valid (contoh: 081234567890 atau 6281234567890)",
      },
    ),
  message: z
    .string({ required_error: "Pesan wajib diisi" })
    .trim()
    .min(5, "Pesan minimal 5 karakter")
    .max(4000, "Pesan maksimal 4000 karakter"),
});
