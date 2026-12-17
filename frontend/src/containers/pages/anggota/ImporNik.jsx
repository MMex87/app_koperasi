import React, { useState } from "react";
import ExcelJS from "exceljs";
import Swal from "sweetalert2";
import axios from "../../../api/axios.jsx";
import { JENIS_ANGGOTA } from "../../../utils/anggota/jenisAnggota";

const teks = (cell) => String(cell?.text ?? "").trim();

// Judul kelompok di file ("KARYAWAN", "PENSIUNAN", ...) -> jenis anggota; "LAINNYA" = jenis tidak diketahui
const JUDUL_KELOMPOK = new Map([...JENIS_ANGGOTA.map((j) => [j.toLowerCase(), j]), ["lainnya", ""]]);

/*
 * Baca file Excel (mis. "Rekap Belanja Tunai Cafe Th 2026") : cari baris header yang memuat "NIK" dan "Nama",
 * lalu ambil nama, NIK, dan jenis (dari judul kelompok di kolom pertama) di bawahnya.
 * NIK pensiunan memang berupa nomor 1, 2, 3, ... (sebagian rumus) dan dipakai apa adanya. Di kelompok lain, rumus atau
 * angka pendek hanya nomor urut: NIK-nya dikosongkan agar tidak bentrok dengan NIK pensiunan.
 */
export const bacaNikDariExcel = async (buffer) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  for (const ws of wb.worksheets) {
    let kolomNik = 0;
    let kolomNama = 0;
    let barisHeader = 0;
    ws.eachRow((row, r) => {
      if (barisHeader) return;
      row.eachCell((cell, c) => {
        const t = teks(cell).toLowerCase();
        if (t === "nik") kolomNik = c;
        if (t === "nama") kolomNama = c;
      });
      if (kolomNik && kolomNama) barisHeader = r;
      else kolomNik = kolomNama = 0;
    });
    if (!barisHeader) continue;

    const data = [];
    let bukanNik = 0;
    let jenis = "";
    // Mulai dari baris 1: judul kelompok pertama berada di atas header
    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const judul = teks(row.getCell(1)).toLowerCase();
      if (JUDUL_KELOMPOK.has(judul)) {
        jenis = JUDUL_KELOMPOK.get(judul);
        continue;
      }
      if (r <= barisHeader) continue;
      const nama = teks(row.getCell(kolomNama));
      const cellNik = row.getCell(kolomNik);
      let nik = teks(cellNik);
      if (!nama || /^(jumlah|total)\b/i.test(nama)) continue;
      if (nik && jenis !== "Pensiunan" && (cellNik.type === ExcelJS.ValueType.Formula || /^\d{1,3}$/.test(nik))) {
        bukanNik++;
        nik = "";
      }
      if (nik || jenis) data.push({ nama, nik, jenis });
    }
    return { data, bukanNik, sheet: ws.name };
  }
  throw new Error('Kolom "NIK" dan "Nama" tidak ditemukan di file');
};

const bacaFile = (file) =>
  new Promise((ok, gagal) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.onerror = () => gagal(fr.error);
    fr.readAsArrayBuffer(file);
  });

// Nilai lama -> baru; nilai baru kosong berarti data lama tidak diubah
const ubahan = (lama, baru) => (lama && baru && lama !== baru ? `${lama} → ${baru}` : baru || lama || "-");

const Daftar = ({ judul, warna, items, kolom, kosong }) => (
  <div className="mb-3">
    <div className={`fw-semibold text-${warna} mb-1`}>
      {judul} ({items.length})
    </div>
    {items.length === 0 ? (
      <div className="small text-muted">{kosong}</div>
    ) : (
      <div className="table-responsive border rounded" style={{ maxHeight: 200 }}>
        <table className="table table-sm small mb-0">
          <thead className="table-light sticky-top">
            <tr>
              {kolom.map(([l]) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                {kolom.map(([l, get]) => (
                  <td key={l}>{get(it)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);

// Dialog impor NIK & jenis anggota dari Excel: pratinjau pencocokan nama dulu, baru simpan
const ImporNik = ({ onTutup }) => {
  const [proses, setProses] = useState(false);
  const [file, setFile] = useState(null);
  const [hasil, setHasil] = useState(null);

  const pilihFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setProses(true);
    setHasil(null);
    try {
      const terbaca = await bacaNikDariExcel(await bacaFile(f));
      if (terbaca.data.length === 0) throw new Error("Tidak ada nama dengan NIK atau jenis yang terbaca");
      const res = await axios.post("/anggota/imporNik", { data: terbaca.data, simpan: false });
      setFile({ nama: f.name, ...terbaca });
      setHasil(res.data);
    } catch (err) {
      console.error(err);
      setFile(null);
      Swal.fire("Gagal membaca file", err.response?.data?.msg || err.message, "error");
    } finally {
      setProses(false);
      e.target.value = "";
    }
  };

  const berubah = hasil ? hasil.cocok.filter((c) => c.berubah) : [];

  const simpan = async () => {
    setProses(true);
    try {
      const res = await axios.post("/anggota/imporNik", { data: file.data, simpan: true });
      await Swal.fire("Berhasil", `${res.data.disimpan} data anggota diperbarui.`, "success");
      onTutup(true);
    } catch (err) {
      console.error(err);
      Swal.fire("Gagal", err.response?.data?.msg || "Data gagal disimpan", "error");
      setProses(false);
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog" aria-modal="true">
        <div className="modal-dialog modal-lg modal-dialog-scrollable modal-dialog-centered">
          <div className="modal-content border-0">
            <div className="modal-header">
              <div>
                <h1 className="modal-title fs-5 fw-bold">Impor NIK & Jenis Anggota</h1>
                <small className="text-muted">Dari file Excel yang punya kolom "NIK" dan "Nama", mis. Rekap Belanja Tunai Cafe</small>
              </div>
              <button type="button" className="btn-close" onClick={() => onTutup(false)} disabled={proses} />
            </div>
            <div className="modal-body">
              <label className="form-label fw-semibold" htmlFor="fileNik">
                File Excel (.xlsx)
              </label>
              <input id="fileNik" type="file" className="form-control mb-3" accept=".xlsx" onChange={pilihFile} disabled={proses} />
              {proses && !hasil && (
                <div className="text-muted small">
                  <span className="spinner-border spinner-border-sm me-2" />
                  Membaca file...
                </div>
              )}

              {hasil && (
                <>
                  <div className="alert alert-info small py-2">
                    <b>{file.nama}</b> · sheet {file.sheet}: {file.data.length} anggota terbaca
                    {file.bukanNik > 0 && `, ${file.bukanNik} di antaranya tanpa NIK (kolom NIK berisi nomor urut/rumus)`}. Jenis diambil dari judul kelompok (Karyawan, Pensiunan, Anggota Luar Biasa). Anggota dicocokkan lewat nama (gelar setelah koma diabaikan).
                  </div>
                  <Daftar
                    judul="Akan diisi / diperbarui"
                    warna="success"
                    items={berubah}
                    kosong="Tidak ada data baru"
                    kolom={[
                      ["Nama di aplikasi", (c) => c.nama],
                      ["Nama di file", (c) => c.namaFile],
                      ["NIK", (c) => ubahan(c.nikLama, c.nik)],
                      ["Jenis", (c) => ubahan(c.jenisLama, c.jenis)],
                    ]}
                  />
                  {hasil.cocok.length > berubah.length && <div className="small text-muted mb-3">{hasil.cocok.length - berubah.length} anggota datanya sudah sama, tidak diubah.</div>}
                  <Daftar
                    judul="Nama tidak ditemukan"
                    warna="warning"
                    items={hasil.tidakCocok}
                    kosong="Semua nama ditemukan"
                    kolom={[
                      ["Nama di file", (c) => c.nama],
                      ["NIK", (c) => c.nik || "-"],
                      ["Jenis", (c) => c.jenis || "-"],
                    ]}
                  />
                  <Daftar
                    judul="Dilewati"
                    warna="danger"
                    items={hasil.dilewati}
                    kosong="Tidak ada"
                    kolom={[
                      ["Nama di file", (c) => c.nama],
                      ["NIK", (c) => c.nik || "-"],
                      ["Jenis", (c) => c.jenis || "-"],
                      ["Alasan", (c) => c.alasan],
                    ]}
                  />
                  <small className="text-muted">Nama yang tidak ditemukan atau dilewati bisa diisi manual lewat tombol Edit di Data Anggota.</small>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-light border" onClick={() => onTutup(false)} disabled={proses}>
                Batal
              </button>
              <button type="button" className="btn btn-success px-4" onClick={simpan} disabled={proses || berubah.length === 0}>
                {proses && hasil ? <span className="spinner-border spinner-border-sm me-2" /> : <i className="bi bi-save me-2" />}
                Simpan {berubah.length} Anggota
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show" />
    </>
  );
};

export default ImporNik;
