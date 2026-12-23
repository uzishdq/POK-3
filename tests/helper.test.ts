import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateAsuransi,
  calculateLoanInstallment,
  calculatePercentage,
  countReceive,
  generateIdAngsuran,
  generateIdAsuransi,
  generateIdPelunasanPinjaman,
  generateIdPengambilanSimpanan,
  generateIdPinjaman,
  generateIdSimpanan,
  generateIdUndurDiri,
  generatePotongGaji,
  toTerbilang,
  transformPembagianSimpanan,
} from "../lib/helper";

function todayCode(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}${pad(d.getMonth() + 1)}${String(d.getFullYear()).slice(-2)}`;
}

describe("ID generators", () => {
  it("generates sequential angsuran IDs without duplicates in batches", () => {
    const today = todayCode();
    const first = generateIdAngsuran(null);
    const second = generateIdAngsuran(first);
    const third = generateIdAngsuran(second);

    assert.equal(first, `AP-${today}-001`);
    assert.equal(second, `AP-${today}-002`);
    assert.equal(third, `AP-${today}-003`);
  });

  it("resets sequence to 001 when lastId belongs to a previous day", () => {
    const today = todayCode();
    assert.equal(
      generateIdSimpanan("S-WB-010120-042", "WAJIB"),
      `S-WB-${today}-001`,
    );
    assert.equal(
      generateIdAngsuran("AP-010120-099"),
      `AP-${today}-001`,
    );
    assert.equal(
      generateIdPengambilanSimpanan("PS-LB-010120-015", "LEBARAN"),
      `PS-LB-${today}-001`,
    );
  });

  it("increments from higher DB IDs statelessly", () => {
    const today = todayCode();
    assert.equal(
      generateIdSimpanan(`S-MA-${today}-009`, "SUKAMANA"),
      `S-MA-${today}-010`,
    );
    assert.equal(generateIdSimpanan(null, "SUKAMANA"), `S-MA-${today}-001`);
    assert.equal(
      generateIdPinjaman(`PR-${today}-004`, "PRODUKTIF"),
      `PR-${today}-005`,
    );
    assert.equal(
      generateIdAsuransi(`AS-${today}-007`),
      `AS-${today}-008`,
    );
    assert.equal(
      generateIdPelunasanPinjaman(`PP-TF-${today}-012`, "TRANSFER"),
      `PP-TF-${today}-013`,
    );
    assert.equal(
      generateIdUndurDiri(`PD-${today}-002`),
      `PD-${today}-003`,
    );
  });
});

describe("toTerbilang", () => {
  it("formats zero, positive, negative, and decimal numbers cleanly", () => {
    assert.equal(toTerbilang(0), "nol rupiah");
    assert.equal(toTerbilang(1000), "seribu rupiah");
    assert.equal(toTerbilang(1000.75), "seribu rupiah");
    assert.equal(toTerbilang(-5000), "minus lima ribu rupiah");
    assert.equal(toTerbilang(1250000), "satu juta dua ratus lima puluh ribu rupiah");
    assert.equal(toTerbilang(Number.NaN), "");
  });
});

describe("loan and insurance calculations", () => {
  it("computes loan installment eligibility against 35% take-home pay", () => {
    const eligible = calculateLoanInstallment(10000000, 12000000, 12);
    assert.equal(eligible.isEligible, true);
    assert.equal(eligible.admin, 120000);
    assert.equal(eligible.monthlyInstallment, 1120000);

    const ineligible = calculateLoanInstallment(2000000, 12000000, 12);
    assert.equal(ineligible.isEligible, false);
  });

  it("computes percentage, net received, and rejects underage insurance", () => {
    assert.equal(calculatePercentage(5000000, 1), 50000);
    assert.equal(countReceive(5000000, 50000, 100000, 200000), 4650000);

    const recentBirthDate = new Date();
    recentBirthDate.setFullYear(recentBirthDate.getFullYear() - 18);
    const underage = calculateAsuransi(recentBirthDate, 12, 5000000);
    assert.equal(underage.status, false);
  });
});

describe("transformPembagianSimpanan", () => {
  it("produces valid YYYY-MM-DD dates even when a month has only withdrawals", () => {
    const today = todayCode();
    const res = transformPembagianSimpanan({
      simpananData: [
        {
          anggota: {
            idPendaftar: "11111111-1111-4111-8111-111111111111",
            namaPendaftaran: "Lebaran 2025",
            noAnggota: "A-001",
            Simpanan: [
              {
                tanggalSimpanan: "2025-01-15",
                jenisSimpanan: "LEBARAN",
                jumlahSimpanan: "500000",
              },
            ],
            PengambilanSimpanan: [
              {
                tanggalPengambilanSimpanan: "2025-02-15",
                jenisPengambilanSimpanan: "LEBARAN",
                jumlahPengambilanSimpanan: "100000",
              },
            ],
          },
        },
        {
          anggota: {
            idPendaftar: "22222222-2222-4222-8222-222222222222",
            namaPendaftaran: "Lebaran 2025",
            noAnggota: "A-002",
            Simpanan: [
              {
                tanggalSimpanan: "2025-01-15",
                jenisSimpanan: "LEBARAN",
                jumlahSimpanan: "300000",
              },
            ],
            PengambilanSimpanan: [],
          },
        },
      ],
      lastId: {},
      setting: {
        startDate: "2025-01-01",
        endDate: "2025-03-31",
        jenisSimpanan: "LEBARAN",
      },
    });

    assert.equal(res.detailPembagianSimpanan.length, 3);
    for (const detail of res.detailPembagianSimpanan) {
      assert.match(detail.tanggalDetailPembagian, /^\d{4}-\d{2}-\d{2}$/);
    }
    assert.equal(res.pengambilanSimpanan.length, 2);
    assert.equal(
      res.pengambilanSimpanan[0]?.noPengambilanSimpanan,
      `PS-LB-${today}-001`,
    );
    assert.equal(
      res.pengambilanSimpanan[1]?.noPengambilanSimpanan,
      `PS-LB-${today}-002`,
    );
  });
});

describe("generatePotongGaji", () => {
  it("[Proof] only bills the first loan per type when a member has two APPROVED loans of the same type", () => {
    const result = generatePotongGaji(
      [
        {
          noAnggota: "A-001",
          namaAnggota: "Budi",
          namaUnitKerja: "SD",
          pilihanSukamana: "0",
        },
      ],
      null,
      null,
      null,
      null,
      [
        {
          noPinjaman: "PB-010126-001",
          noAnggota: "A-001",
          jenisPinjaman: "BARANG",
          angsuranKe: 6,
          angsuranDari: 10,
          jumlahAngsuran: "82500",
        },
        {
          noPinjaman: "PB-010226-002",
          noAnggota: "A-001",
          jenisPinjaman: "BARANG",
          angsuranKe: 0,
          angsuranDari: 10,
          jumlahAngsuran: "55000",
        },
      ],
    );

    assert.equal(result.length, 1);
    assert.equal(result[0]?.pinjamanBarang, "PB-010126-001");
    assert.equal(result[0]?.jumlahAngsuranBarang, 82500);
    // Pinjaman ke-2 (55.000) tidak ikut tertagih karena .find() hanya mengambil 1 item per jenis
    assert.equal(result[0]?.totalPotongan, 15000 + 82500);
  });
});
