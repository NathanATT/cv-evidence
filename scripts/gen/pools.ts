/**
 * Word pools for the synthetic dataset. Every person, school and employer is
 * assembled at random from these lists. They are invented; any resemblance to a
 * real person or organisation is coincidental.
 */

export const FIRST_NAMES = [
  "Adit",
  "Agus",
  "Ahmad",
  "Ayu",
  "Bayu",
  "Bunga",
  "Citra",
  "Dani",
  "Dewi",
  "Dimas",
  "Eka",
  "Fajar",
  "Fitri",
  "Gilang",
  "Hendra",
  "Indah",
  "Irfan",
  "Joko",
  "Kartika",
  "Lestari",
  "Maya",
  "Nanda",
  "Nur",
  "Oki",
  "Putri",
  "Rahmat",
  "Rina",
  "Rizky",
  "Sari",
  "Siti",
  "Taufik",
  "Tika",
  "Udin",
  "Vina",
  "Wahyu",
  "Wulan",
  "Yanti",
  "Yoga",
  "Yusuf",
  "Zahra",
];

export const LAST_NAMES = [
  "Ardiansyah",
  "Budiarto",
  "Cahyani",
  "Darmawan",
  "Fauziah",
  "Gunawan",
  "Hidayat",
  "Irawati",
  "Kusnadi",
  "Lukmana",
  "Maharani",
  "Nugraha",
  "Permana",
  "Purnamasari",
  "Rahayu",
  "Saputra",
  "Setiadi",
  "Suryani",
  "Triyono",
  "Utami",
  "Wibisono",
  "Wijayanti",
  "Yulianto",
  "Zulkarnain",
  "Hartanto",
  "Kurniasih",
  "Pratama",
  "Ramadhani",
  "Sembiring",
  "Siregar",
];

export const CITIES = [
  "Bekasi",
  "Depok",
  "Tangerang",
  "Bogor",
  "Jakarta Timur",
  "Jakarta Utara",
  "Cikarang",
  "Karawang",
  "Bandung",
  "Semarang",
  "Surabaya",
  "Medan",
  "Makassar",
  "Serang",
  "Cirebon",
  "Sidoarjo",
];

export const STREETS = [
  "Melati",
  "Kenanga",
  "Flamboyan",
  "Cempaka",
  "Mawar",
  "Anggrek",
  "Dahlia",
  "Seroja",
  "Kemuning",
  "Bougenville",
];

// Invented two-word name parts for schools and companies.
const WORD_A = [
  "Cahaya",
  "Lembayung",
  "Sinar",
  "Tirta",
  "Graha",
  "Bumi",
  "Puncak",
  "Sentosa",
  "Mitra",
  "Karya",
  "Duta",
  "Pelita",
  "Nusa",
  "Rimba",
  "Samudra",
  "Kencana",
];
const WORD_B = [
  "Lestari",
  "Makmur",
  "Jayaraya",
  "Abadi",
  "Sejahtera",
  "Persada",
  "Gemilang",
  "Utama",
  "Perkasa",
  "Mandala",
  "Wiguna",
  "Prakarsa",
  "Semesta",
  "Lumintu",
  "Dirgantara",
  "Bestari",
];
const WORD_C = ["Logistik", "Servis", "Kebersihan", "Pangan", "Niaga", "Keamanan", "Gudang", "Kuliner", "Retail", "Ekspres"];

export function companyName(pick: <T>(xs: readonly T[]) => T): string {
  return `PT ${pick(WORD_A)} ${pick(WORD_B)} ${pick(WORD_C)}`;
}

export function schoolName(prefix: string, pick: <T>(xs: readonly T[]) => T): string {
  return `${prefix} ${pick(WORD_A)} ${pick(WORD_B)}`;
}

export const ROLES = [
  { id: "Satpam", en: "Security Guard" },
  { id: "Petugas Kebersihan", en: "Cleaning Staff" },
  { id: "Staf Gudang", en: "Warehouse Staff" },
  { id: "Operator Forklift", en: "Forklift Operator" },
  { id: "Pramusaji", en: "Waiter" },
  { id: "Kasir", en: "Cashier" },
  { id: "Juru Masak", en: "Cook" },
  { id: "Barista", en: "Barista" },
  { id: "Pengemudi", en: "Driver" },
  { id: "Admin Gudang", en: "Warehouse Admin" },
  { id: "Helper Produksi", en: "Production Helper" },
  { id: "Kurir", en: "Courier" },
];

export const CERTS = [
  { id: "Sertifikat Gada Pratama", en: "Gada Pratama Security Training" },
  { id: "Sertifikat K3 Umum", en: "General Occupational Safety (K3) Certificate" },
  { id: "SIO Forklift Kelas II", en: "Forklift Operator Licence Class II" },
  { id: "Pelatihan Higiene Sanitasi Pangan", en: "Food Hygiene and Sanitation Training" },
  { id: "Sertifikat Barista Dasar", en: "Basic Barista Certificate" },
  { id: "Pelatihan Pertolongan Pertama", en: "First Aid Training" },
  { id: "Sertifikat Pelayanan Pelanggan", en: "Customer Service Certificate" },
];

export const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
export const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
