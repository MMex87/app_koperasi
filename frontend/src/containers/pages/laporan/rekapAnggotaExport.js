import { jsPDF } from "jspdf";
import "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { BULAN } from "./ReportShell";
import { NAMA_KOPERASI } from "./exportLaporan";
import { JENIS_ANGGOTA } from "../../../utils/anggota/jenisAnggota";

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

// Kelompok mengikuti file acuan, diambil dari jenis anggota. Jika jenis belum diisi: NIK berformat
// "45 82 075" dianggap KARYAWAN, sisanya masuk LAINNYA.
const NIK_KARYAWAN = /^\d+\s+\d+\s+\d+$/;
export const KELOMPOK = [...JENIS_ANGGOTA.map((j) => j.toUpperCase()), "LAINNYA"];
export const kelompokAnggota = (a) => {
  if (JENIS_ANGGOTA.includes(a.jenis)) return a.jenis.toUpperCase();
  return NIK_KARYAWAN.test(String(a.nik || "").trim()) ? "KARYAWAN" : "LAINNYA";
};

const ringkas = (list) => {
  const bulan = jumlahBulan(list);
  return { bulan, total: bulan.reduce((s, v) => s + v, 0) };
};

// anggota: [{ id, nama, nik, jenis, bulan: [12 angka], total }] ->
// { kelompok: [{ nama, anggota, bulan, total }], anggota (semua, berurutan), bulan, total }
// Tiap kelompok urut per NIK; nomor urut berlanjut antar kelompok seperti di file acuan.
export const susunRekap = (anggota) => {
  let urut = 0;
  const kelompok = KELOMPOK.map((nama) => {
    const list = anggota
      .filter((a) => kelompokAnggota(a) === nama)
      .sort(bandingAnggota)
      .map((a) => ({ ...a, urut: ++urut }));
    return { nama, anggota: list, ...ringkas(list) };
  }).filter((k) => k.anggota.length);
  const semua = kelompok.flatMap((k) => k.anggota);
  return { kelompok, anggota: semua, ...ringkas(semua) };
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

  // Baris jumlah: rumus per kolom bulan & TOTAL, hasilnya ikut disimpan agar terbaca tanpa dihitung ulang
  const barisJumlah = (row, label, ringkasan, rumus) => {
    row.getCell(3).value = label;
    for (let k = KOLOM_BULAN; k <= KOLOM_TOTAL; k++) {
      row.getCell(k).value = { formula: rumus(kolom(k)), result: k === KOLOM_TOTAL ? ringkasan.total : ringkasan.bulan[k - KOLOM_BULAN] };
      row.getCell(k).border = { top: tipis, bottom: { style: "double" } };
    }
    row.font = { bold: true };
  };

  // Per kelompok: judul kelompok, baris anggota, jumlah kelompok, baris kosong
  let baris = 5;
  const barisSubtotal = [];
  rekap.kelompok.forEach((k) => {
    ws.getCell(`A${baris}`).value = k.nama;
    ws.getCell(`A${baris}`).font = { bold: true };
    baris++;
    const awal = baris;
    k.anggota.forEach((a) => {
      const row = ws.getRow(baris);
      row.values = [a.urut, a.nik || "", a.nama, ...a.bulan.map((v) => v || 0)];
      row.getCell(KOLOM_TOTAL).value = { formula: `SUM(${awalBulan}${baris}:${akhirBulan}${baris})`, result: a.total };
      row.getCell(1).alignment = { horizontal: "center" };
      baris++;
    });
    const akhir = baris - 1;
    barisJumlah(ws.getRow(baris), `JUMLAH ${k.nama}`, k, (h) => `SUM(${h}${awal}:${h}${akhir})`);
    barisSubtotal.push(baris);
    baris += 2;
  });

  barisJumlah(ws.getRow(baris), "TOTAL", rekap, (h) => (barisSubtotal.length ? barisSubtotal.map((b) => `${h}${b}`).join("+") : "0"));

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
  const barisJumlah = (label, r) => [{ content: label, colSpan: 3, styles: { fontStyle: "bold" } }, ...r.bulan.map((v) => tebal(angka(v))), tebal(angka(r.total))];
  const body = [];
  rekap.kelompok.forEach((k) => {
    body.push([{ content: k.nama, colSpan: 16, styles: { fontStyle: "bold", fillColor: [233, 236, 239] } }]);
    k.anggota.forEach((a) => body.push([a.urut, a.nik || "", a.nama, ...a.bulan.map(angka), angka(a.total)]));
    body.push(barisJumlah(`JUMLAH ${k.nama}`, k));
  });
  body.push(barisJumlah("TOTAL", rekap));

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
