const { DataTypes } = require('sequelize')
const db = require('../config/database.js')


// Sama dengan kelompok di file acuan rekap belanja
const JENIS_ANGGOTA = ['Karyawan', 'Pensiunan', 'Anggota Luar Biasa']

const anggotaModel = db.define('anggota', {
    nama: {
        type: DataTypes.STRING
    },
    noHP: {
        type: DataTypes.STRING
    },
    nik: {
        type: DataTypes.STRING(50)
    },
    jenis: {
        type: DataTypes.STRING(50)
    }
}, {
    timestamps: false,
    freezeTableName: true
})

// Tabel anggota sudah ada di database lama: tambahkan kolom nik & jenis jika belum ada
// (tanpa sync alter, agar kolom/data lain tidak tersentuh)
const pastikanKolomAnggota = async () => {
    const qi = db.getQueryInterface()
    const kolom = await qi.describeTable('anggota')
    if (!kolom.nik) await qi.addColumn('anggota', 'nik', { type: DataTypes.STRING(50), allowNull: true })
    if (!kolom.jenis) await qi.addColumn('anggota', 'jenis', { type: DataTypes.STRING(50), allowNull: true })
}


module.exports = anggotaModel
module.exports.pastikanKolomAnggota = pastikanKolomAnggota
module.exports.JENIS_ANGGOTA = JENIS_ANGGOTA
