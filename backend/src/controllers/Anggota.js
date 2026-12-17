const { Op, Sequelize } = require("sequelize");
const anggotaModel = require("../model/AnggotaModel.js");
const transPenjualanModel = require("../model/TransPenjualanModel.js");
const { idAnggotaCustomer } = require("../config/config.js");

// NIK opsional (kosong -> null), tetapi jika diisi harus unik. Mengembalikan pesan error atau null.
const bacaNik = async (body, data, idSendiri) => {
  if (body.nik === undefined) return null;
  const nik = String(body.nik || "").trim();
  data.nik = nik || null;
  if (!nik) return null;
  const where = { nik };
  if (idSendiri) where.id = { [Op.ne]: idSendiri };
  const pemilik = await anggotaModel.findOne({ where });
  return pemilik ? `NIK ${nik} sudah dipakai anggota "${pemilik.nama}"` : null;
};

// Jenis opsional (kosong -> null), tetapi jika diisi harus salah satu JENIS_ANGGOTA. Mengembalikan pesan error atau null.
const bacaJenis = (body, data) => {
  if (body.jenis === undefined) return null;
  const jenis = String(body.jenis || "").trim();
  data.jenis = jenis || null;
  if (!jenis || anggotaModel.JENIS_ANGGOTA.includes(jenis)) return null;
  return `Jenis anggota harus salah satu dari: ${anggotaModel.JENIS_ANGGOTA.join(", ")}`;
};

// Pencocokan nama untuk impor: huruf kecil, gelar setelah koma dibuang, tanda baca & spasi dirapikan
const normalNama = (nama) =>
  String(nama || "")
    .toLowerCase()
    .replace(/[.'`]/g, "")
    .replace(/[^a-z0-9,]+/g, " ")
    .trim();
const namaInti = (nama) => normalNama(nama).split(",")[0].trim();

const getAnggota = async (req, res) => {
  try {
    const anggota = await anggotaModel.findAll({
      order: [["nama", "ASC"]],
      limit: 100,
    });

    const count = await anggotaModel.count({
      where: {
        [Sequelize.Op.or]: [{ nama: { [Sequelize.Op.not]: null } }],
      },
      limit: 100,
    });
    res.status(200).json({ anggota, count });
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Mengambil Data: " + error });
  }
};

const getAnggotaAuto = async (req, res) => {
  let search = req.query.search;
  let penjualan = "";
  try {
    if (search == "") {
      penjualan = await anggotaModel.findAll({
        order: [["id", "DESC"]],
        limit: 10,
      });
    } else {
      penjualan = await anggotaModel.findAll({
        order: [["id", "DESC"]],
        limit: 10,
        where: {
          nama: {
            [Op.like]: "%" + search + "%", // Ubah sesuai dengan nama field yang ingin Anda cari
          },
        },
      });
    }
    res.status(200).json(penjualan);
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Mengambil Data: " + error });
  }
};

const getAnggotaId = async (req, res) => {
  try {
    const anggota = await anggotaModel.findOne({
      order: [["nama", "ASC"]],
      where: {
        id: req.params.id,
      },
    });
    res.status(200).json(anggota);
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Mengambil Data: " + error });
  }
};

const getSearchAnggota = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 0;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || "";
    const offset = limit * page;
    const totalRows = await anggotaModel.count({
      where: {
        [Op.or]: [
          {
            nama: {
              [Op.like]: "%" + search + "%",
            },
          },
          {
            noHP: {
              [Op.like]: "%" + search + "%",
            },
          },
          {
            nik: {
              [Op.like]: "%" + search + "%",
            },
          },
        ],
      },
    });
    const totalPage = Math.ceil(totalRows / limit);
    const result = await anggotaModel.findAll({
      where: {
        [Op.or]: [
          {
            nama: {
              [Op.like]: "%" + search + "%",
            },
          },
          {
            noHP: {
              [Op.like]: "%" + search + "%",
            },
          },
          {
            nik: {
              [Op.like]: "%" + search + "%",
            },
          },
        ],
      },
      offset,
      limit,
      order: [["id", "DESC"]],
    });
    res.status(200).json({
      page,
      result,
      totalPage,
      totalRows,
      limit,
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Mengambil Data: " + error });
  }
};

const tambahAnggota = async (req, res) => {
  try {
    const { nama, noHP } = req.body;

    if (!nama || nama.trim() === "") {
      return res.status(400).json({ msg: "Nama tidak boleh kosong!" });
    }

    // Cek apakah nama sudah ada di database
    const existingAnggota = await anggotaModel.findOne({ where: { nama } });
    if (existingAnggota) {
      return res.status(400).json({ msg: "Nama sudah terdaftar, gunakan nama lain!" });
    }

    const data = { nama, noHP };
    const salahJenis = bacaJenis(req.body, data);
    if (salahJenis) return res.status(400).json({ msg: salahJenis });
    const salahNik = await bacaNik(req.body, data);
    if (salahNik) return res.status(400).json({ msg: salahNik });

    await anggotaModel.create(data);
    res.status(200).json({ msg: "Data Berhasil diTambahkan" });
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Menambah Data: " + error });
  }
};

const editAnggota = async (req, res) => {
  try {
    const { nama, noHP } = req.body;

    if (!nama || nama.trim() === "") {
      return res.status(400).json({ msg: "Nama tidak boleh kosong!" });
    }

    // nik & jenis hanya diubah jika dikirim
    const data = { nama, noHP };
    const salahJenis = bacaJenis(req.body, data);
    if (salahJenis) return res.status(400).json({ msg: salahJenis });
    const salahNik = await bacaNik(req.body, data, req.params.id);
    if (salahNik) return res.status(400).json({ msg: salahNik });

    await anggotaModel.update(
      data,
      {
        where: {
          id: req.params.id,
        },
      }
    );
    res.status(200).json({ msg: "Data Berhasil diUbah" });
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Mengubah Data: " + error });
  }
};

const hapusAnggota = async (req, res) => {
  try {
    // Tolak jika anggota masih punya riwayat transaksi, agar laporan tidak kehilangan data anggota
    const jumlahTransaksi = await transPenjualanModel.count({ where: { anggotaId: req.params.id } });
    if (jumlahTransaksi > 0) {
      return res.status(409).json({ msg: `Anggota tidak bisa dihapus: masih punya ${jumlahTransaksi} transaksi penjualan` });
    }

    await anggotaModel.destroy({
      where: {
        id: req.params.id,
      },
    });
    res.status(200).json({ msg: "Data Berhasil diHapus" });
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Menghapus Data: " + error });
  }
};

// Impor NIK dan/atau jenis dari daftar { nama, nik, jenis } (mis. file rekap Excel); yang kosong tidak mengubah data lama. Anggota dicocokkan lewat nama:
// persis (setelah dirapikan) atau nama tanpa gelar. Nama yang cocok ke lebih dari satu anggota, NIK ganda,
// atau NIK milik anggota lain dilewati. Anggota yang muncul dengan jenis berbeda: jenisnya tidak diisi. simpan=false hanya pratinjau.
const imporNik = async (req, res) => {
  try {
    const baris = Array.isArray(req.body.data) ? req.body.data : [];
    const simpan = req.body.simpan === true;
    if (baris.length === 0) return res.status(400).json({ msg: "Data impor kosong" });

    const semua = await anggotaModel.findAll({ attributes: ["id", "nama", "nik", "jenis"], where: { id: { [Op.ne]: idAnggotaCustomer } }, raw: true });
    const indeks = (fn) => {
      const peta = new Map();
      semua.forEach((a) => {
        const k = fn(a.nama);
        if (k) peta.set(k, [...(peta.get(k) || []), a]);
      });
      return peta;
    };
    const perNama = indeks(normalNama);
    const perInti = indeks(namaInti);
    const nikDipakai = new Map(semua.filter((a) => a.nik).map((a) => [a.nik, a]));

    const cocok = [];
    const tidakCocok = [];
    const dilewati = [];
    const nikDiFile = new Set();
    const anggotaTerisi = new Map(); // id anggota -> entri di cocok

    baris.forEach((r) => {
      const nama = String(r.nama || "").trim();
      const nik = String(r.nik || "").trim();
      const jenis = anggotaModel.JENIS_ANGGOTA.includes(r.jenis) ? r.jenis : "";
      if (!nama || (!nik && !jenis)) return;
      if (nik && nikDiFile.has(nik)) return dilewati.push({ nama, nik, jenis, alasan: "NIK muncul lebih dari sekali di file" });
      if (nik) nikDiFile.add(nik);

      const kandidat = perNama.get(normalNama(nama)) || perInti.get(namaInti(nama)) || [];
      if (kandidat.length === 0) return tidakCocok.push({ nama, nik, jenis });
      if (kandidat.length > 1) return dilewati.push({ nama, nik, jenis, alasan: `Nama cocok dengan ${kandidat.length} anggota` });
      const a = kandidat[0];
      const sebelumnya = anggotaTerisi.get(a.id);
      if (sebelumnya) {
        const bentrok = jenis && sebelumnya.jenisFile && jenis !== sebelumnya.jenisFile;
        if (bentrok) sebelumnya.jenis = "";
        const alasan = bentrok ? `Anggota "${a.nama}" juga tercatat sebagai ${sebelumnya.jenisFile}; jenis tidak diisi, cek manual` : `Anggota "${a.nama}" sudah dicocokkan dengan baris lain`;
        return dilewati.push({ nama, nik, jenis, alasan });
      }
      const pemilik = nik && nikDipakai.get(nik);
      if (pemilik && pemilik.id !== a.id) return dilewati.push({ nama, nik, jenis, alasan: `NIK sudah dipakai anggota "${pemilik.nama}"` });
      const entri = { id: a.id, nama: a.nama, namaFile: nama, nik, nikLama: a.nik || "", jenis, jenisFile: jenis, jenisLama: a.jenis || "" };
      anggotaTerisi.set(a.id, entri);
      cocok.push(entri);
    });

    const perubahan = (c) => ({
      ...(c.nik && c.nik !== c.nikLama ? { nik: c.nik } : {}),
      ...(c.jenis && c.jenis !== c.jenisLama ? { jenis: c.jenis } : {}),
    });
    cocok.forEach((c) => {
      c.berubah = Object.keys(perubahan(c)).length > 0;
    });

    let disimpan = 0;
    if (simpan) {
      for (const c of cocok.filter((c) => c.berubah)) {
        await anggotaModel.update(perubahan(c), { where: { id: c.id } });
        disimpan++;
      }
    }
    res.status(200).json({ cocok, tidakCocok, dilewati, disimpan });
  } catch (error) {
    console.error(error);
    res.status(400).json({ msg: "Gagal Mengimpor NIK & Jenis: " + error });
  }
};

module.exports = {
  imporNik,
  getAnggota,
  getAnggotaId,
  getSearchAnggota,
  tambahAnggota,
  editAnggota,
  hapusAnggota,
  getAnggotaAuto,
};
