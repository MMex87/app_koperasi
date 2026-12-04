import { jsPDF } from "jspdf";
import "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { BULAN } from "./ReportShell";
import { NAMA_KOPERASI } from "./exportLaporan";

/*
 * Rekap belanja anggota per bulan dalam satu tahun, mengikuti format "Rekap Belanja Tunai Cafe Th YYYY":
 * Urut | NIK | Nama | Januari..Desember | TOTAL, dengan total keseluruhan di baris akhir.
 */

const jumlahBulan = (list) => Array.from({ length: 12 }, (_, i) => list.reduce((s, a) => s + (a.bulan[i] || 0), 0));

// Nomor urut NIK = angka terakhir ("45 82 075" -> 75); tanpa NIK -> null
const nomorNik = (nik) => {
  const m = String(nik || "").match(/(\d+)\D*$/);
  return m ? parseInt(m[1], 10) : null;
};

// Urut per nomor terakhir NIK (075, 090, 105, ...); anggota tanpa NIK di akhir, urut per nama
const bandingAnggota = (a, b) => {
  const na = nomorNik(a.nik);
  const nb = nomorNik(b.nik);
  if (na !== nb) {
    if (na === null) return 1;
    if (nb === null) return -1;
    return na - nb;
  }
  return (a.nik || "").localeCompare(b.nik || "") || a.nama.localeCompare(b.nama, "id");
};

// anggota: [{ id, nama, nik, bulan: [12 angka], total }] -> urut per NIK + jumlah per bulan & total
export const susunRekap = (anggota) => {
  const list = [...anggota].sort(bandingAnggota).map((a, i) => ({ ...a, urut: i + 1 }));
  const bulan = jumlahBulan(list);
  return { anggota: list, bulan, total: bulan.reduce((s, v) => s + v, 0) };
};

export const judulRekap = (tahun, pembayaran) => `REKAP BELANJA ${pembayaran ? pembayaran.toUpperCase() + " " : ""}ANGGOTA TH ${tahun}`;

const FORMAT_ANGKA = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
const kolom = (n) => String.fromCharCode(64 + n); // cukup sampai kolom Z

export const exportRekapExcel = async ({ tahun, pembayaran, rekap, namaFile }) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Rekap Belanja", {
    views: [{ state: "frozen", xSplit: 3, ySplit: 4 }],
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const tipis = { style: "thin" };
  const KOLOM_BULAN = 4; // D
  const KOLOM_TOTAL = KOLOM_BULAN + 12; // P
  const awalBulan = kolom(KOLOM_BULAN);
  const akhirBulan = kolom(KOLOM_TOTAL - 1);

  ws.getCell("A1").value = judulRekap(tahun, pembayaran);
  ws.getCell("A1").font = { bold: true, size: 12 };
  ws.getCell("A2").value = NAMA_KOPERASI.toUpperCase();
  ws.getCell("A2").font = { bold: true };

  const header = ws.getRow(4);
  header.values = ["Urut", "NIK", "Nama", ...BULAN, "TOTAL"];
  header.eachCell((c) => {
    c.font = { bold: true };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = { left: tipis, right: tipis, top: { style: "double" }, bottom: { style: "medium" } };
  });

  const awal = 5;
  let baris = awal;
  rekap.anggota.forEach((a) => {
    const row = ws.getRow(baris);
    row.values = [a.urut, a.nik || "", a.nama, ...a.bulan.map((v) => v || 0)];
    row.getCell(KOLOM_TOTAL).value = { formula: `SUM(${awalBulan}${baris}:${akhirBulan}${baris})`, result: a.total };
    row.getCell(1).alignment = { horizontal: "center" };
    baris++;
  });
  const akhir = baris - 1;

  const total = ws.getRow(baris);
  total.getCell(3).value = "TOTAL";
  for (let k = KOLOM_BULAN; k <= KOLOM_TOTAL; k++) {
    const h = kolom(k);
    total.getCell(k).value = { formula: akhir >= awal ? `SUM(${h}${awal}:${h}${akhir})` : "0", result: k === KOLOM_TOTAL ? rekap.total : rekap.bulan[k - KOLOM_BULAN] };
    total.getCell(k).border = { top: tipis, bottom: { style: "double" } };
  }
  total.font = { bold: true };

  ws.getColumn(1).width = 7;
  ws.getColumn(2).width = 13;
  ws.getColumn(3).width = 40;
  for (let k = KOLOM_BULAN; k <= KOLOM_TOTAL; k++) {
    ws.getColumn(k).width = k === KOLOM_TOTAL ? 15 : 13;
    ws.getColumn(k).numFmt = FORMAT_ANGKA;
  }

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `${namaFile}.xlsx`);
};

const angka = (v) => (v ? Number(v).toLocaleString("id-ID") : "-");

export const exportRekapPdf = ({ tahun, pembayaran, rekap, namaFile }) => {
  const doc = new jsPDF("l", "pt", "a4");
  const lebar = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(NAMA_KOPERASI, lebar / 2, 30, { align: "center" });
  doc.setFontSize(11);
  doc.text(judulRekap(tahun, pembayaran), lebar / 2, 46, { align: "center" });

  const tebal = (content) => ({ content, styles: { fontStyle: "bold" } });
  const body = rekap.anggota.map((a) => [a.urut, a.nik || "", a.nama, ...a.bulan.map(angka), angka(a.total)]);
  body.push([{ content: "TOTAL", colSpan: 3, styles: { fontStyle: "bold" } }, ...rekap.bulan.map((v) => tebal(angka(v))), tebal(angka(rekap.total))]);

  const columnStyles = { 0: { halign: "center", cellWidth: 26 }, 1: { cellWidth: 50 }, 2: { cellWidth: 120 } };
  for (let i = 3; i < 16; i++) columnStyles[i] = { halign: "right" };

  doc.autoTable({
    head: [["Urut", "NIK", "Nama", ...BULAN.map((b) => b.slice(0, 3)), "TOTAL"]],
    body,
    startY: 58,
    styles: { fontSize: 6.5, cellPadding: 2 },
    headStyles: { fillColor: [13, 110, 253], halign: "center" },
    columnStyles,
    margin: { left: 20, right: 20 },
    didDrawPage: () => {
      const tinggi = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Dicetak ${new Date().toLocaleString("id-ID")}`, 20, tinggi - 12);
      doc.text(`Halaman ${doc.internal.getNumberOfPages()}`, lebar - 20, tinggi - 12, { align: "right" });
      doc.setTextColor(0);
    },
  });
  doc.save(`${namaFile}.pdf`);
};
