const moment = require("moment");

// Rentang waktu laporan: bulanan jika ?bulan diisi (tahun default tahun ini), selain itu harian dari ?date
const rentangPeriode = ({ date, bulan, tahun } = {}) => {
  if (bulan) {
    const awalBulan = moment(`${parseInt(tahun) || new Date().getFullYear()}-${String(parseInt(bulan)).padStart(2, "0")}`, "YYYY-MM");
    return { awal: awalBulan.clone().startOf("month").toDate(), akhir: awalBulan.clone().endOf("month").toDate() };
  }
  return { awal: moment(date).startOf("day").toDate(), akhir: moment(date).endOf("day").toDate() };
};

module.exports = { rentangPeriode };
