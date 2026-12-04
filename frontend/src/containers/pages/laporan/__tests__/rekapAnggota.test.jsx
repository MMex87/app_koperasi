// Laporan anggota: mode bulanan & rekap belanja tahunan (format "Rekap Belanja Tunai Cafe Th YYYY")
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import axios from "../../../../api/axios";
import LaporanAnggota from "../LaporanAnggota";
import { susunRekap, exportRekapExcel } from "../rekapAnggotaExport";

jest.mock("../../../../api/axios", () => ({ get: jest.fn() }));
jest.mock("file-saver", () => ({ saveAs: jest.fn() }));
jest.mock("react-router-dom", () => ({ NavLink: () => null }), { virtual: true });

const nol = () => Array(12).fill(0);
const ANGGOTA = [
  { id: 1, nama: "Suliati", nik: "45 82 075", bulan: [5000, ...Array(11).fill(0)], total: 5000 },
  { id: 2, nama: "Alimah", nik: "45 83 090", bulan: [0, 2000, ...Array(10).fill(0)], total: 2000 },
  { id: 3, nama: "Antinah", nik: "", bulan: nol(), total: 0 },
];

const tunggu = () => act(() => new Promise((r) => setTimeout(r, 20)));

beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockImplementation(async (url) => {
    if (url === "/laporan/rekapBelanjaAnggota") return { data: { tahun: 2026, anggota: ANGGOTA } };
    return { data: { result: [] } };
  });
});

test("susunRekap: urut per NIK, jumlah per bulan & total", () => {
  const r = susunRekap(ANGGOTA);
  expect(r.anggota.map((a) => [a.urut, a.nama])).toEqual([
    [1, "Suliati"],
    [2, "Alimah"],
    [3, "Antinah"],
  ]);
  expect(r.bulan.slice(0, 2)).toEqual([5000, 2000]);
  expect(r.total).toBe(7000);
});

test("susunRekap: nomor NIK dibandingkan sebagai angka, bukan dua digit depan", () => {
  const a = (id, nik, nama = `A${id}`) => ({ id, nama, nik, bulan: nol(), total: 0 });
  const r = susunRekap([a(1, "11 18 393"), a(2, "22 87 155"), a(3, "45 82 075"), a(4, null, "Budi"), a(5, "23 18 1002"), a(6, "", "Ani")]);
  expect(r.anggota.map((x) => x.nik || x.nama)).toEqual(["45 82 075", "22 87 155", "11 18 393", "23 18 1002", "Ani", "Budi"]);
});

test("Excel rekap mengikuti format acuan: Urut | NIK | Nama | Januari..Desember | TOTAL", async () => {
  await exportRekapExcel({ tahun: 2026, pembayaran: "Tunai", rekap: susunRekap(ANGGOTA), namaFile: "rekap" });
  const blob = saveAs.mock.calls[0][0];
  const wb = new ExcelJS.Workbook();
  const buffer = await new Promise((ok) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.readAsArrayBuffer(blob);
  });
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];

  expect(ws.getCell("A1").value).toBe("REKAP BELANJA TUNAI ANGGOTA TH 2026");
  expect(ws.getRow(4).values.slice(1)).toEqual(["Urut", "NIK", "Nama", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember", "TOTAL"]);
  expect([ws.getCell("A5").value, ws.getCell("B5").value, ws.getCell("C5").value, ws.getCell("D5").value]).toEqual([1, "45 82 075", "Suliati", 5000]);
  expect(ws.getCell("P5").value.formula).toBe("SUM(D5:O5)");
  // baris TOTAL setelah 3 anggota
  expect(ws.getCell("C8").value).toBe("TOTAL");
  expect(ws.getCell("D8").value.formula).toBe("SUM(D5:D7)");
  expect(ws.getCell("P8").value.result).toBe(7000);
});

test("mode Bulanan mengirim bulan & tahun ke endpoint anggota dan customer", async () => {
  render(<LaporanAnggota />);
  await tunggu();
  fireEvent.click(screen.getByText("Bulanan"));
  await tunggu();
  const panggilan = axios.get.mock.calls.filter(([url]) => url === "/transPenjualanJoinSearchAnggota" || url === "/transPenjualanJoinSearchCustomer");
  const terakhir = panggilan.slice(-2).map(([, cfg]) => cfg.params);
  expect(terakhir).toHaveLength(2);
  terakhir.forEach((p) => {
    expect(p.bulan).toBe(String(new Date().getMonth() + 1).padStart(2, "0"));
    expect(p.tahun).toBe(new Date().getFullYear());
    expect(p.date).toBeUndefined();
  });
});

test("mode Rekap Tahunan menampilkan anggota per bulan dan total", async () => {
  render(<LaporanAnggota />);
  await tunggu();
  fireEvent.click(screen.getByText("Rekap Tahunan"));
  await tunggu();
  expect(axios.get).toHaveBeenCalledWith("/laporan/rekapBelanjaAnggota", { params: { tahun: new Date().getFullYear(), pembayaran: "" } });
  expect(screen.getByText("Suliati")).toBeInTheDocument();
  expect(screen.getByText("Antinah")).toBeInTheDocument();
  expect(screen.getByText("45 82 075")).toBeInTheDocument();
  expect(screen.getByText("TOTAL", { selector: "td" })).toBeInTheDocument();

  fireEvent.click(screen.getByLabelText("Hanya yang belanja"));
  expect(screen.queryByText("Antinah")).not.toBeInTheDocument();
});
