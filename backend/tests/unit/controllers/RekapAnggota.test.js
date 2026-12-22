/**
 * Unit Test: periode bulanan laporan anggota/customer & rekap belanja anggota tahunan
 */
jest.mock("../../../src/config/database.js", () => ({ query: jest.fn(), transaction: jest.fn() }));
jest.mock("../../../src/config/config.js", () => ({ idSupplierLaporan: "1", idAnggotaCustomer: "354" }));
jest.mock("../../../src/model/AnggotaModel.js", () => ({ JENIS_ANGGOTA: ["Karyawan", "Pensiunan", "Anggota Luar Biasa"], findAll: jest.fn(), findOne: jest.fn(), create: jest.fn(), update: jest.fn() }));
jest.mock("../../../src/model/BarangModel.js", () => ({}));
jest.mock("../../../src/model/TransPenjualanModel.js", () => ({ findAll: jest.fn(), count: jest.fn() }));
jest.mock("../../../src/model/TransPembelianModel.js", () => ({}));

const anggotaModel = require("../../../src/model/AnggotaModel.js");
const transPenjualanModel = require("../../../src/model/TransPenjualanModel.js");
const { rekapBelanjaAnggota } = require("../../../src/controllers/Laporan");
const { rentangPeriode } = require("../../../src/utils/periode");
const { tambahAnggota, editAnggota, imporNik } = require("../../../src/controllers/Anggota");

describe("Rekap & laporan anggota", () => {
  let res;
  beforeEach(() => {
    jest.clearAllMocks();
    res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  });

  describe("NIK anggota", () => {
    it("✅ menyimpan NIK (dirapikan) saat tambah anggota", async () => {
      anggotaModel.findOne.mockResolvedValue(null);
      await tambahAnggota({ body: { nama: "Suliati", noHP: "", nik: " 45 82 075 " } }, res);
      expect(anggotaModel.create).toHaveBeenCalledWith({ nama: "Suliati", noHP: "", nik: "45 82 075" });
    });

    it("✅ NIK boleh sama dengan anggota lain", async () => {
      await editAnggota({ params: { id: 5 }, body: { nama: "Budi", nik: "45 83 090" } }, res);
      expect(anggotaModel.findOne).not.toHaveBeenCalled();
      expect(anggotaModel.update).toHaveBeenCalledWith({ nama: "Budi", noHP: undefined, nik: "45 83 090" }, { where: { id: 5 } });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("✅ edit tanpa field nik tidak menghapus NIK lama", async () => {
      await editAnggota({ params: { id: 5 }, body: { nama: "Budi", noHP: "08" } }, res);
      expect(anggotaModel.update).toHaveBeenCalledWith({ nama: "Budi", noHP: "08" }, { where: { id: 5 } });
    });

    it("✅ NIK kosong disimpan sebagai null", async () => {
      await editAnggota({ params: { id: 5 }, body: { nama: "Budi", nik: "" } }, res);
      expect(anggotaModel.update).toHaveBeenCalledWith({ nama: "Budi", noHP: undefined, nik: null }, { where: { id: 5 } });
    });
  });

  describe("Jenis anggota", () => {
    it("✅ menyimpan jenis saat tambah anggota", async () => {
      anggotaModel.findOne.mockResolvedValue(null);
      await tambahAnggota({ body: { nama: "Suliati", noHP: "", jenis: "Pensiunan" } }, res);
      expect(anggotaModel.create).toHaveBeenCalledWith({ nama: "Suliati", noHP: "", jenis: "Pensiunan" });
    });

    it("✅ jenis kosong disimpan sebagai null", async () => {
      await editAnggota({ params: { id: 5 }, body: { nama: "Budi", noHP: "08", jenis: "" } }, res);
      expect(anggotaModel.update).toHaveBeenCalledWith({ nama: "Budi", noHP: "08", jenis: null }, { where: { id: 5 } });
    });

    it("❌ menolak jenis di luar pilihan", async () => {
      await editAnggota({ params: { id: 5 }, body: { nama: "Budi", jenis: "Tamu" } }, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(anggotaModel.update).not.toHaveBeenCalled();
    });
  });

  describe("imporNik", () => {
    beforeEach(() => {
      anggotaModel.findAll.mockResolvedValue([
        { id: 1, nama: "Sih Rahayu", nik: null },
        { id: 2, nama: "Alimah", nik: "45 83 090" },
        { id: 3, nama: "Budi", nik: null },
        { id: 4, nama: "Budi", nik: null },
        { id: 5, nama: "Mulyanah", nik: "11 11 111" },
      ]);
    });

    const data = [
      { nama: "Sih Rahayu, SE.", nik: "45 84 109" }, // cocok lewat nama tanpa gelar
      { nama: "ALIMAH", nik: "45 83 090" }, // sudah sama, tidak berubah
      { nama: "Budi", nik: "1" }, // ambigu
      { nama: "Tidak Ada", nik: "2" }, // tidak cocok
      { nama: "Suliati", nik: "45 84 109" }, // NIK sama dengan baris lain, tapi nama tidak cocok
      { nama: "Mulyanah", nik: "45 83 090" }, // NIK sama dengan anggota lain: tetap diisi
      { nama: "Kosong", nik: "" }, // diabaikan
    ];

    it("pratinjau: mengelompokkan cocok, tidak cocok, dan dilewati tanpa menyimpan", async () => {
      await imporNik({ body: { data } }, res);
      const h = res.json.mock.calls[0][0];
      expect(h.cocok.map((c) => [c.id, c.nik, c.berubah])).toEqual([
        [1, "45 84 109", true],
        [2, "45 83 090", false],
        [5, "45 83 090", true],
      ]);
      expect(h.tidakCocok).toEqual([
        { nama: "Tidak Ada", nik: "2", jenis: "" },
        { nama: "Suliati", nik: "45 84 109", jenis: "" },
      ]);
      expect(h.dilewati.map((d) => d.nama)).toEqual(["Budi"]);
      expect(h.disimpan).toBe(0);
      expect(anggotaModel.update).not.toHaveBeenCalled();
    });

    it("simpan: hanya NIK yang berubah yang diperbarui", async () => {
      await imporNik({ body: { data, simpan: true } }, res);
      expect(anggotaModel.update.mock.calls).toEqual([
        [{ nik: "45 84 109" }, { where: { id: 1 } }],
        [{ nik: "45 83 090" }, { where: { id: 5 } }],
      ]);
      expect(res.json.mock.calls[0][0].disimpan).toBe(2);
    });
  });

  describe("imporNik: jenis", () => {
    beforeEach(() => {
      anggotaModel.findAll.mockResolvedValue([
        { id: 1, nama: "Antinah", nik: null, jenis: null },
        { id: 2, nama: "Sri Kinasih", nik: null, jenis: null },
        { id: 3, nama: "Alimah", nik: "45 83 090", jenis: "Karyawan" },
      ]);
    });

    it("mengisi jenis tanpa NIK, dan tidak mengisi jenis yang bentrok", async () => {
      const data = [
        { nama: "Antinah", nik: "", jenis: "Pensiunan" },
        { nama: "Sri Kinasih", nik: "45 85 111", jenis: "Karyawan" },
        { nama: "Sri Kinasih", nik: "", jenis: "Pensiunan" },
        { nama: "Alimah", nik: "45 83 090", jenis: "Karyawan" },
      ];
      await imporNik({ body: { data, simpan: true } }, res);
      expect(anggotaModel.update.mock.calls).toEqual([
        [{ jenis: "Pensiunan" }, { where: { id: 1 } }],
        [{ nik: "45 85 111" }, { where: { id: 2 } }],
      ]);
      const h = res.json.mock.calls[0][0];
      expect(h.dilewati).toHaveLength(1);
      expect(h.dilewati[0].alasan).toMatch(/Karyawan; jenis tidak diisi/);
    });

    it("jenis tidak dikenal diabaikan", async () => {
      await imporNik({ body: { data: [{ nama: "Antinah", nik: "", jenis: "Tamu" }], simpan: true } }, res);
      expect(anggotaModel.update).not.toHaveBeenCalled();
    });
  });

  describe("rentangPeriode", () => {
    it("bulanan: awal sampai akhir bulan", () => {
      const { awal, akhir } = rentangPeriode({ bulan: "2", tahun: "2026" });
      expect(awal).toEqual(new Date(2026, 1, 1, 0, 0, 0, 0));
      expect(akhir).toEqual(new Date(2026, 1, 28, 23, 59, 59, 999));
    });

    it("harian: satu hari", () => {
      const { awal, akhir } = rentangPeriode({ date: "2026-03-15" });
      expect(awal).toEqual(new Date(2026, 2, 15, 0, 0, 0, 0));
      expect(akhir).toEqual(new Date(2026, 2, 15, 23, 59, 59, 999));
    });
  });

  describe("rekapBelanjaAnggota", () => {
    it("✅ menjumlah per anggota per bulan dan tetap menampilkan anggota yang belum belanja", async () => {
      anggotaModel.findAll.mockResolvedValue([
        { id: 1, nama: "Suliati ", nik: "45 82 075", jenis: "Karyawan" },
        { id: 2, nama: "Antinah", nik: "1" },
      ]);
      transPenjualanModel.findAll.mockResolvedValue([
        { anggotaId: 1, harga: 5000, createdAt: new Date(2026, 0, 10) },
        { anggotaId: 1, harga: "3000", createdAt: new Date(2026, 0, 20) },
        { anggotaId: 1, harga: 2000, createdAt: new Date(2026, 11, 31, 23) },
      ]);

      await rekapBelanjaAnggota({ query: { tahun: "2026", pembayaran: "Tunai" } }, res);

      expect(transPenjualanModel.findAll.mock.calls[0][0].where.typePembayaran).toBe("Tunai");
      const hasil = res.json.mock.calls[0][0];
      expect(hasil.tahun).toBe(2026);
      const suliati = hasil.anggota.find((a) => a.id === 1);
      expect(suliati).toEqual({ id: 1, nama: "Suliati", nik: "45 82 075", jenis: "Karyawan", bulan: [8000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2000], total: 10000 });
      expect(hasil.anggota.find((a) => a.id === 2).total).toBe(0);
    });

    it("anggota tanpa NIK tidak ikut rekap, begitu juga transaksinya", async () => {
      anggotaModel.findAll.mockResolvedValue([
        { id: 1, nama: "Suliati", nik: "45 82 075" },
        { id: 3, nama: "Tanpa NIK", nik: "  " },
      ]);
      transPenjualanModel.findAll.mockResolvedValue([
        { anggotaId: 1, harga: 5000, createdAt: new Date(2026, 0, 10) },
        { anggotaId: 3, harga: 4000, createdAt: new Date(2026, 0, 10) },
        { anggotaId: 9, harga: 7000, createdAt: new Date(2026, 0, 10) }, // tidak ada di daftar (tanpa NIK)
      ]);

      await rekapBelanjaAnggota({ query: { tahun: "2026" } }, res);

      expect(anggotaModel.findAll.mock.calls[0][0].where.nik).toBeDefined();
      expect(res.json.mock.calls[0][0].anggota.map((a) => [a.id, a.total])).toEqual([[1, 5000]]);
    });

    it("tanpa filter pembayaran tidak membatasi typePembayaran", async () => {
      anggotaModel.findAll.mockResolvedValue([]);
      transPenjualanModel.findAll.mockResolvedValue([]);
      await rekapBelanjaAnggota({ query: { tahun: "2026" } }, res);
      expect(transPenjualanModel.findAll.mock.calls[0][0].where.typePembayaran).toBeUndefined();
    });
  });
});
