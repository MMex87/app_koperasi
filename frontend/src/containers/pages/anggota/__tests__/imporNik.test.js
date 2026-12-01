// Impor NIK: baca kolom NIK & Nama dari Excel, nomor urut/rumus di kolom NIK dilewati
import ExcelJS from "exceljs";
import { bacaNikDariExcel } from "../ImporNik";

jest.mock("../../../../api/axios.jsx", () => ({ post: jest.fn() }));

const buatFile = async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Rekap Hutang");
  ws.getCell("A1").value = "DAFTAR ANGGOTA";
  ws.getCell("A5").value = "KARYAWAN";
  ws.getRow(6).values = ["Urut", "NIK", "Nama", "Januari"];
  ws.getRow(7).values = [1, "45 82 075", "Suliati"];
  ws.getRow(8).values = [2, "45 83 090", "Alimah"];
  ws.getRow(9).values = [3, "", "Tanpa NIK"];
  ws.getCell("A10").value = "PENSIUNAN";
  ws.getRow(11).values = [4, 1, "Antinah"];
  ws.getRow(12).values = [5, { formula: "B11+1", result: 2 }, "Soewandi"];
  return wb.xlsx.writeBuffer();
};

test("membaca pasangan nama & NIK di bawah header, melewati nomor urut dan rumus", async () => {
  const hasil = await bacaNikDariExcel(await buatFile());
  expect(hasil.sheet).toBe("Rekap Hutang");
  expect(hasil.data).toEqual([
    { nama: "Suliati", nik: "45 82 075" },
    { nama: "Alimah", nik: "45 83 090" },
  ]);
  expect(hasil.bukanNik).toBe(2);
});

test("file tanpa kolom NIK ditolak", async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("A").getRow(1).values = ["Nama", "Total"];
  await expect(bacaNikDariExcel(await wb.xlsx.writeBuffer())).rejects.toThrow(/NIK/);
});
