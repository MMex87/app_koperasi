import { Fragment, useEffect, useMemo, useState } from "react";
import axios from "../../../api/axios";
import convertRupiah from "rupiah-format";
import { BULAN, daftarTahun, FilterField } from "./ReportShell";
import PilihPeriode from "./PilihPeriode";
import { susunRekap, exportRekapExcel, exportRekapPdf, judulRekap } from "./rekapAnggotaExport";

const angka = (v) => (v ? Number(v).toLocaleString("id-ID") : "-");

// Rekap belanja anggota per bulan (acuan: "Rekap Belanja Tunai Cafe Th YYYY")
const RekapAnggota = ({ onMode }) => {
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [pembayaran, setPembayaran] = useState("");
  const [hanyaBelanja, setHanyaBelanja] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await axios.get("/laporan/rekapBelanjaAnggota", { params: { tahun, pembayaran } });
        setData(res.data.anggota || []);
      } catch (err) {
        console.error(err);
        setData([]);
        setError(err.response?.data?.msg || "Gagal memuat rekap belanja anggota");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [tahun, pembayaran]);

  const rekap = useMemo(() => {
    const cari = q.trim().toLowerCase();
    return susunRekap(data.filter((a) => (!hanyaBelanja || a.total > 0) && (!cari || a.nama.toLowerCase().includes(cari) || (a.nik || "").toLowerCase().includes(cari))));
  }, [data, hanyaBelanja, q]);

  const jumlahAnggota = rekap.anggota.length;
  const belanja = rekap.anggota.filter((a) => a.total > 0).length;
  const bulanTertinggi = rekap.bulan.reduce((m, v, i) => (v > rekap.bulan[m] ? i : m), 0);
  const kosong = !loading && jumlahAnggota === 0;

  const summary = [
    { label: "Total Belanja", value: convertRupiah.convert(rekap.total), icon: "bi-cash-stack", color: "primary" },
    { label: "Anggota Belanja", value: `${belanja} dari ${jumlahAnggota}`, icon: "bi-people", color: "success" },
    { label: "Rata-rata / Anggota Belanja", value: convertRupiah.convert(belanja ? Math.round(rekap.total / belanja) : 0), icon: "bi-person-check", color: "info" },
    { label: "Bulan Tertinggi", value: rekap.total ? `${BULAN[bulanTertinggi]}` : "-", icon: "bi-graph-up-arrow", color: "warning" },
  ];

  const meta = () => ({ tahun, pembayaran, rekap, namaFile: judulRekap(tahun, pembayaran).replace(/^REKAP/, "Rekap") });

  return (
    <main id="main" className="main app-page">
      <div className="pagetitle d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="fs-2 fw-bold mb-1">Laporan Anggota & Customer</h1>
          <small className="text-muted">
            Rekap belanja anggota per bulan · Tahun {tahun}
            {pembayaran ? ` · ${pembayaran}` : ""}
          </small>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-success" onClick={() => exportRekapExcel(meta())} disabled={loading || kosong}>
            <i className="bi bi-file-earmark-excel me-1" />
            Excel
          </button>
          <button className="btn btn-danger" onClick={() => exportRekapPdf(meta())} disabled={loading || kosong}>
            <i className="bi bi-file-earmark-pdf me-1" />
            Unduh PDF
          </button>
        </div>
      </div>

      <section className="section">
        <div className="card border-0 shadow-sm mb-4">
          <div className="card-body p-3 d-flex flex-wrap align-items-end gap-3">
            <PilihPeriode mode="rekap" onChange={onMode} />
            <FilterField label="Tahun" width={110}>
              <select className="form-select" value={tahun} onChange={(e) => setTahun(Number(e.target.value))}>
                {daftarTahun().map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Pembayaran" width={140}>
              <select className="form-select" value={pembayaran} onChange={(e) => setPembayaran(e.target.value)}>
                <option value="">Semua</option>
                <option value="Tunai">Tunai</option>
                <option value="QRIS">QRIS</option>
              </select>
            </FilterField>
            <div className="form-check mb-2">
              <input className="form-check-input" type="checkbox" id="hanyaBelanja" checked={hanyaBelanja} onChange={(e) => setHanyaBelanja(e.target.checked)} />
              <label className="form-check-label small" htmlFor="hanyaBelanja">
                Hanya yang belanja
              </label>
            </div>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger">
            <i className="bi bi-exclamation-triangle me-2" />
            {error}
          </div>
        )}

        <div className="row g-3 mb-4">
          {summary.map((s) => (
            <div key={s.label} className="col-6 col-xl">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body p-3 d-flex align-items-center gap-3">
                  <div className={`form-icon bg-${s.color} bg-opacity-10 text-${s.color}`} style={{ width: 44, height: 44, fontSize: "1.2rem" }}>
                    <i className={`bi ${s.icon}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-muted small">{s.label}</div>
                    {loading ? (
                      <span className="placeholder-glow">
                        <span className="placeholder col-8 rounded" />
                      </span>
                    ) : (
                      <div className="fw-bold fs-5 text-truncate">{s.value}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-body p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div className="input-group" style={{ maxWidth: "320px" }}>
                <span className="input-group-text bg-white">
                  <i className="bi bi-search" />
                </span>
                <input type="text" className="form-control" placeholder="Cari nama / NIK..." value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <span className="badge rounded-pill bg-primary bg-opacity-10 text-primary px-3 py-2">{jumlahAnggota} anggota</span>
            </div>

            <div className="table-responsive rekap-anggota" style={{ maxHeight: "65vh" }}>
              <table className="table table-sm table-hover align-middle mb-0 small">
                <thead className="table-light sticky-top">
                  <tr>
                    <th className="text-center">Urut</th>
                    <th>NIK</th>
                    <th>Nama</th>
                    {BULAN.map((b) => (
                      <th key={b} className="text-end">
                        {b.slice(0, 3)}
                      </th>
                    ))}
                    <th className="text-end">TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={16} className="text-center py-5">
                        <div className="spinner-border spinner-border-sm text-primary me-2" />
                        <span className="text-muted">Memuat data...</span>
                      </td>
                    </tr>
                  ) : kosong ? (
                    <tr>
                      <td colSpan={16} className="text-center text-muted py-5">
                        <i className="bi bi-inbox fs-1 d-block mb-2" />
                        Tidak ada anggota yang cocok
                      </td>
                    </tr>
                  ) : (
                    <>
                      {rekap.kelompok.map((k) => (
                        <Fragment key={k.nama}>
                          <tr className="table-secondary">
                            <td colSpan={16} className="fw-bold">
                              {k.nama} <span className="fw-normal text-muted">({k.anggota.length} anggota)</span>
                            </td>
                          </tr>
                          {k.anggota.map((a) => (
                            <tr key={a.id}>
                              <td className="text-center text-muted">{a.urut}</td>
                              <td className="text-nowrap">{a.nik || "-"}</td>
                              <td className="text-nowrap">{a.nama}</td>
                              {a.bulan.map((v, i) => (
                                <td key={i} className={`text-end ${v ? "" : "text-muted"}`}>
                                  {angka(v)}
                                </td>
                              ))}
                              <td className="text-end fw-semibold">{angka(a.total)}</td>
                            </tr>
                          ))}
                          <tr className="fw-bold">
                            <td colSpan={3}>JUMLAH {k.nama}</td>
                            {k.bulan.map((v, i) => (
                              <td key={i} className="text-end">
                                {angka(v)}
                              </td>
                            ))}
                            <td className="text-end">{angka(k.total)}</td>
                          </tr>
                        </Fragment>
                      ))}
                      <tr className="table-primary fw-bold">
                        <td colSpan={3}>TOTAL</td>
                        {rekap.bulan.map((v, i) => (
                          <td key={i} className="text-end">
                            {angka(v)}
                          </td>
                        ))}
                        <td className="text-end">{angka(rekap.total)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};

export default RekapAnggota;
