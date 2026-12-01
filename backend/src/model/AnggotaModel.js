const { DataTypes } = require('sequelize')
const db = require('../config/database.js')


const anggotaModel = db.define('anggota', {
    nama: {
        type: DataTypes.STRING
    },
    noHP: {
        type: DataTypes.STRING
    },
    nik: {
        type: DataTypes.STRING(50)
    }
}, {
    timestamps: false,
    freezeTableName: true
})

// Tabel anggota sudah ada di database lama: tambahkan kolom nik jika belum ada
// (tanpa sync alter, agar kolom/data lain tidak tersentuh)
const pastikanKolomNik = async () => {
    const qi = db.getQueryInterface()
    const kolom = await qi.describeTable('anggota')
    if (!kolom.nik) await qi.addColumn('anggota', 'nik', { type: DataTypes.STRING(50), allowNull: true })
}


module.exports = anggotaModel
module.exports.pastikanKolomNik = pastikanKolomNik
