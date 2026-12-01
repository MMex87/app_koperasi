import { FilterField } from "./ReportShell";

const MODE_PERIODE = [
  ["harian", "Harian"],
  ["bulanan", "Bulanan"],
  ["rekap", "Rekap Tahunan"],
];

// Pilihan periode: harian/bulanan = rincian transaksi anggota & customer, rekap = rekap belanja anggota per bulan
const PilihPeriode = ({ mode, onChange }) => (
  <FilterField label="Periode" width={280}>
    <div className="btn-group w-100">
      {MODE_PERIODE.map(([v, l]) => (
        <button key={v} type="button" className={`btn text-nowrap ${mode === v ? "btn-primary" : "btn-outline-primary"}`} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  </FilterField>
);

export default PilihPeriode;
