import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DataDiriSchema } from "../lib/schema/schema-data-diri";
import {
  createPelunasanPinjaman,
  UpdatePelunasanPinjamanSchema,
} from "../lib/schema/schema-pelunasan";
import { PengambilanSimpananSchema } from "../lib/schema/schema-pengambilan-simpanan";
import {
  PengajuanPinjamanSchema,
  TambahPinjamanSchema,
} from "../lib/schema/schema-pinjaman";
import { RowValidationSchema } from "../lib/schema/schema-potong-gaji";

describe("DataDiriSchema", () => {
  it("accepts bank names up to 50 characters and rejects over 50", () => {
    const valid = DataDiriSchema.safeParse({
      noTelp: "081234567890",
      namaBank: "BANK SYARIAH INDONESIA",
      noRek: "123456789012",
      pilManasuka: 50000,
    });
    assert.equal(valid.success, true);

    const tooLong = DataDiriSchema.safeParse({
      noTelp: "081234567890",
      namaBank: "A".repeat(51),
      noRek: "123456789012",
      pilManasuka: 50000,
    });
    assert.equal(tooLong.success, false);
  });
});

describe("Loan and payoff tenor alignment", () => {
  it("allows 48-month tenor in TambahPinjamanSchema and Pelunasan schemas", () => {
    const tambah = TambahPinjamanSchema(50000000).safeParse({
      noAnggota: "A-001",
      tujuanPinjaman: "Renovasi Rumah",
      tanggalPinjaman: "2026-12-21",
      waktuPengembalian: 48,
      jenisPinjaman: "PRODUKTIF",
      ajuanPinjaman: 10000000,
      strukGaji: undefined,
      jumlahPenghasilan: 8000000,
      isAngsuran: false,
      angsuran: [],
    });
    assert.equal(tambah.success, true);

    const updatePelunasan = UpdatePelunasanPinjamanSchema.safeParse({
      noPelunasanPinjaman: "PP-TF-211226-001",
      pinjamanId: "PR-211226-001",
      angsuranKePelunasanPinjaman: 48,
      jumlahPelunasanPinjaman: 500000,
      action: "APPROVED",
    });
    assert.equal(updatePelunasan.success, true);

    const overTenor = UpdatePelunasanPinjamanSchema.safeParse({
      noPelunasanPinjaman: "PP-TF-211226-001",
      pinjamanId: "PR-211226-001",
      angsuranKePelunasanPinjaman: 49,
      jumlahPelunasanPinjaman: 500000,
      action: "APPROVED",
    });
    assert.equal(overTenor.success, false);

    // Ensure createPelunasanPinjaman schema still exports properly
    assert.ok(createPelunasanPinjaman.shape.angsuranKePelunasanPinjaman);
  });

  it("enforces max loan limit in PengajuanPinjamanSchema", () => {
    const schema = PengajuanPinjamanSchema(750000);
    assert.equal(
      schema.shape.ajuanPinjaman.safeParse(750000).success,
      true,
    );
    assert.equal(
      schema.shape.ajuanPinjaman.safeParse(800000).success,
      false,
    );
  });
});

describe("RowValidationSchema (Potong Gaji)", () => {
  it("accepts short unit names like SD/SMP/SMA/-", () => {
    for (const unit of ["SD", "SMP", "SMA", "-"]) {
      const parsed = RowValidationSchema.safeParse({
        noAnggota: "A-001",
        namaAnggota: "Budi Santoso",
        namaUnitKerja: unit,
        simpananWajib: 50000,
        simpananSukamana: 0,
        simpananLebaran: 0,
        simpananQurban: 0,
        simpananUbar: 0,
        pinjamanProduktif: "-",
        angsuranKeProduktif: 0,
        angsuranDariProduktif: 0,
        jumlahAngsuranProduktif: 0,
        pinjamanBarang: "-",
        angsuranKeBarang: 0,
        angsuranDariBarang: 0,
        jumlahAngsuranBarang: 0,
        totalPotongan: 50000,
      });
      assert.equal(parsed.success, true, `Expected unit "${unit}" to pass`);
    }
  });
});

describe("PengambilanSimpananSchema", () => {
  it("rejects withdrawals exceeding computed server limit or when limit is 0", () => {
    const zeroLimit = PengambilanSimpananSchema(0, "sukamana");
    assert.equal(
      zeroLimit.safeParse({
        noAnggota: "A-001",
        jenisPengambilanSimpanan: "SUKAMANA",
        jumlahPengambilanSimpanan: 50000,
      }).success,
      false,
    );

    const boundedLimit = PengambilanSimpananSchema(150000, "sukamana");
    assert.equal(
      boundedLimit.safeParse({
        noAnggota: "A-001",
        jenisPengambilanSimpanan: "SUKAMANA",
        jumlahPengambilanSimpanan: 150000,
      }).success,
      true,
    );
    assert.equal(
      boundedLimit.safeParse({
        noAnggota: "A-001",
        jenisPengambilanSimpanan: "SUKAMANA",
        jumlahPengambilanSimpanan: 200000,
      }).success,
      false,
    );
  });
});
