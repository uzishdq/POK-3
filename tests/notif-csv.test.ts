import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractRecipientsFromMatrix,
  formatCsvNotificationMessage,
  normalizeWhatsappNumber,
  parseCsvRows,
} from "@/lib/notif-csv";
import {
  BulkNotifFormSchema,
  CsvNotifFormSchema,
} from "@/lib/schema/schema-notifikasi";

describe("notif-csv parser & phone normalization", () => {
  it("normalizes 08, 8, +62, and formatted Indonesian WA numbers", () => {
    assert.equal(normalizeWhatsappNumber("0813-1300-6811"), "6281313006811");
    assert.equal(normalizeWhatsappNumber("+62 812 3456 7890"), "6281234567890");
    assert.equal(normalizeWhatsappNumber("85659053367"), "6285659053367");
    assert.equal(normalizeWhatsappNumber("12345"), null);
    assert.equal(normalizeWhatsappNumber("0215551234"), null);
  });

  it("parses strict column order (no_telp, nama) with BOM, semicolon, quoted commas, and deduplicates phones", () => {
    const csvSemicolon =
      '\uFEFFno_telp;nama\r\n081313006811;"Teni Pursina, S.E"\r\n6281313006811;Dimas Alifianto\r\n6285659053367;Non POK\r\n;Kosong Telp\r\n';
    const matrix = parseCsvRows(csvSemicolon);
    const result = extractRecipientsFromMatrix(matrix);

    assert.equal(result.recipients.length, 2);
    assert.deepEqual(result.recipients[0], {
      noAnggotaLama: "",
      nama: "Teni Pursina, S.E",
      noTelp: "6281313006811",
    });
    assert.deepEqual(result.recipients[1], {
      noAnggotaLama: "",
      nama: "Non POK",
      noTelp: "6285659053367",
    });
    assert.equal(result.skipped.length, 2);
  });

  it("supports tab, pipe, and Excel sep= directives flexibly", () => {
    const tabCsv = "no_telp\tnama\n081234567890\tBudi\n";
    const tabRes = extractRecipientsFromMatrix(parseCsvRows(tabCsv));
    assert.equal(tabRes.recipients.length, 1);
    assert.equal(tabRes.recipients[0]?.noTelp, "6281234567890");

    const sepCsv = "sep=|\nno_telp|nama\n6281234567891|Sari\n";
    const sepRes = extractRecipientsFromMatrix(parseCsvRows(sepCsv));
    assert.equal(sepRes.recipients.length, 1);
    assert.equal(sepRes.recipients[0]?.nama, "Sari");
  });

  it("rejects wrong column order or missing no_telp / nama headers", () => {
    const swapped = extractRecipientsFromMatrix(
      parseCsvRows("nama,no_telp\nBudi,081234567890"),
    );
    assert.equal(swapped.recipients.length, 0);
    assert.match(
      swapped.skipped[0]?.reason ?? "",
      /Format kolom harus berurutan/,
    );

    const invalid = extractRecipientsFromMatrix(
      parseCsvRows("id,full_name,email\n1,Budi,a@b.com"),
    );
    assert.equal(invalid.recipients.length, 0);
    assert.match(
      invalid.skipped[0]?.reason ?? "",
      /Format kolom harus berurutan/,
    );
  });
});

describe("notifikasi schemas with links, newlines, and emojis", () => {
  it("accepts long RAT announcement in BulkNotifFormSchema and CsvNotifFormSchema", () => {
    const ratText =
      "Bersama ini kami sampaikan Surat Undangan Rapat Anggota Tahunan (RAT) Tahun Buku 2026.\n\n📎 Dokumen: https://drive.google.com/file/d/1aCyVZ4QI4Mwv_Bp9DREAsr63wJC047k5/view?usp=sharing\n🔗 Formulir: https://bit.ly/LapTangKop-YAG\n\n" +
      "Mohon mencermati laporan.".repeat(25);

    const bulk = BulkNotifFormSchema.safeParse({
      title: "Undangan RAT Tahun Buku 2026",
      text: ratText,
    });
    assert.equal(bulk.success, true);

    const csvWithTemplate = CsvNotifFormSchema.safeParse({
      useTemplate: true,
      title: "Undangan RAT Tahun Buku 2026",
      text: ratText,
      recipients: [
        { noAnggotaLama: "1025567", nama: "Dimas", noTelp: "6281234567890" },
      ],
    });
    assert.equal(csvWithTemplate.success, true);

    const csvCustom = CsvNotifFormSchema.safeParse({
      useTemplate: false,
      title: "",
      text: "_Assalamualaikum_,\n{nama}\n\n" + ratText,
      recipients: [
        { noAnggotaLama: "", nama: "Raisa Amalia", noTelp: "6281234567890" },
      ],
    });
    assert.equal(csvCustom.success, true);
  });

  it("formats CSV notification with or without KOPKAR template and handles {nama} / {{nama}}", () => {
    const customMsg = formatCsvNotificationMessage({
      useTemplate: false,
      title: "Ignored Title",
      nama: "Raisa Amalia",
      text: "_Assalamualaikum_,\n{{nama}}\n\nMohon hadir rapat.",
    });
    assert.equal(
      customMsg,
      "_Assalamualaikum_,\nRaisa Amalia\n\nMohon hadir rapat.",
    );

    const templatedMsg = formatCsvNotificationMessage({
      useTemplate: true,
      title: "Undangan RAT",
      nama: "Raisa Amalia",
      text: "Mohon hadir rapat.",
    });
    assert.match(templatedMsg, /^\*Undangan RAT\*/);
    assert.match(templatedMsg, /_Assalamualaikum_, \nRaisa Amalia/);
    assert.match(templatedMsg, /Hormat kami,\nKOPKAR YAG/);
  });
});
