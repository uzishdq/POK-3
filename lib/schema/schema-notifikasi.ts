import * as z from "zod";
import { validatedStringSchema } from "./schema-helper";

export const BulkNotifFormSchema = z.object({
  title: validatedStringSchema(5, 50),
  text: validatedStringSchema(5, 500),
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
    .max(500, "Pesan maksimal 500 karakter"),
});
