import { templateBulk } from "./template-notif";

export interface ParsedCsvRecipient {
  noAnggotaLama: string;
  nama: string;
  noTelp: string;
}

export interface ParseCsvRecipientsResult {
  recipients: ParsedCsvRecipient[];
  skipped: { row: number; reason: string }[];
  totalRows: number;
}

export function formatCsvNotificationMessage(params: {
  useTemplate: boolean;
  title: string;
  nama: string;
  noAnggotaLama?: string;
  text: string;
}): string {
  const { useTemplate, title, nama, noAnggotaLama, text } = params;
  const pesan = text
    .replace(/\{\{?\s*nama\s*\}\}?/gi, nama)
    .replace(/\{\{?\s*no_anggota\s*\}\}?/gi, noAnggotaLama || "-");

  if (!useTemplate) {
    return pesan;
  }

  return templateBulk({
    title: title.trim(),
    nama,
    pesan,
  });
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s.-]+/g, "_");
}

export function normalizeWhatsappNumber(raw: string): string | null {
  let digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }
  if (!/^628\d{7,12}$/.test(digits)) {
    return null;
  }
  return digits;
}

function detectDelimiter(headerLine: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0, "|": 0 };
  let inQuotes = false;
  for (const ch of headerLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch] += 1;
  }
  return Object.entries(counts).reduce(
    (best, curr) => (curr[1] > best[1] ? curr : best),
    [",", 0] as [string, number],
  )[0];
}

export function parseCsvRows(text: string): string[][] {
  let clean = text.replace(/^\uFEFF/, "");
  let forcedDelimiter: string | null = null;
  const sepMatch = clean.match(/^sep=(.)\r?\n/i);
  if (sepMatch) {
    forcedDelimiter = sepMatch[1];
    clean = clean.slice(sepMatch[0].length);
  }

  const firstNewline = clean.search(/\r?\n/);
  const firstLine = firstNewline === -1 ? clean : clean.slice(0, firstNewline);
  const delimiter = forcedDelimiter ?? detectDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export function extractRecipientsFromMatrix(
  matrix: string[][],
): ParseCsvRecipientsResult {
  if (matrix.length < 2) {
    return {
      recipients: [],
      skipped: [{ row: 1, reason: "File kosong atau hanya berisi header" }],
      totalRows: 0,
    };
  }

  const headers = matrix[0].map(normalizeHeader);
  const phoneIdx = headers[0] === "no_telp" ? 0 : -1;
  const nameIdx = headers[1] === "nama" ? 1 : -1;
  const memberNoIdx = headers[2] === "no_anggota_lama" ? 2 : -1;

  if (phoneIdx === -1 || nameIdx === -1) {
    return {
      recipients: [],
      skipped: [
        {
          row: 1,
          reason:
            "Format kolom harus berurutan: kolom 1 'no_telp' dan kolom 2 'nama'",
        },
      ],
      totalRows: 0,
    };
  }

  const recipients: ParsedCsvRecipient[] = [];
  const skipped: { row: number; reason: string }[] = [];
  const seenPhones = new Set<string>();

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const rowNum = i + 1;
    const rawName = (row[nameIdx] ?? "").trim();
    const rawPhone = (row[phoneIdx] ?? "").trim();
    const rawMemberNo =
      memberNoIdx !== -1 ? (row[memberNoIdx] ?? "").trim() : "";

    if (!rawName && !rawPhone && !rawMemberNo) continue;

    if (!rawName) {
      skipped.push({ row: rowNum, reason: "Nama kosong" });
      continue;
    }

    const normalizedPhone = normalizeWhatsappNumber(rawPhone);
    if (!normalizedPhone) {
      skipped.push({
        row: rowNum,
        reason: `Nomor WA tidak valid (${rawPhone || "kosong"})`,
      });
      continue;
    }

    if (seenPhones.has(normalizedPhone)) {
      skipped.push({
        row: rowNum,
        reason: `Duplikat nomor WA (${normalizedPhone})`,
      });
      continue;
    }

    seenPhones.add(normalizedPhone);
    recipients.push({
      noAnggotaLama: rawMemberNo,
      nama: rawName,
      noTelp: normalizedPhone,
    });
  }

  return {
    recipients,
    skipped,
    totalRows: matrix.length - 1,
  };
}
