import type { MilestoneProgressMode, PlanCategory } from '@/types/database'

export interface TemplateMilestoneItem {
  item_type: 'task' | 'metric'
  title: string
  target_value?: number
  unit?: string
}

export interface TemplateMilestone {
  title: string
  description: string
  progress_mode: MilestoneProgressMode
  task_weight?: number
  metric_weight?: number
  manual_weight?: number
  items: TemplateMilestoneItem[]
}

export interface PlanTemplate {
  id: string
  name: string
  description: string
  category: PlanCategory
  suggestedDurationMonths: number
  milestones: TemplateMilestone[]
}

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'english-learning',
    name: 'English Learning',
    description: 'Membangun kebiasaan listening, kosakata, grammar, dan speaking Bahasa Inggris secara bertahap.',
    category: 'Learning & Skills',
    suggestedDurationMonths: 3,
    milestones: [
      {
        title: 'Fondasi Kosakata & Listening',
        description: 'Menguasai kosakata harian inti dan membiasakan telinga dengan konten Inggris sederhana.',
        progress_mode: 'combined',
        task_weight: 50,
        metric_weight: 50,
        manual_weight: 0,
        items: [
          { item_type: 'task', title: 'Buat daftar 150 kosakata kerja/harian' },
          { item_type: 'task', title: 'Rangkum 4 video/podcast pendek Bahasa Inggris' },
          { item_type: 'metric', title: 'Sesi listening selesai', target_value: 20, unit: 'sesi' },
          { item_type: 'metric', title: 'Kosakata dikuasai', target_value: 150, unit: 'kata' },
        ],
      },
      {
        title: 'Grammar Praktis & Menulis',
        description: 'Menerapkan pola kalimat utama dalam tulisan pendek yang terstruktur.',
        progress_mode: 'task',
        items: [
          { item_type: 'task', title: 'Review 5 tenses utama untuk komunikasi harian' },
          { item_type: 'task', title: 'Tulis 8 jurnal singkat dalam Bahasa Inggris' },
          { item_type: 'task', title: 'Koreksi kesalahan grammar umum dari tulisan' },
        ],
      },
      {
        title: 'Latihan Speaking & Kelancaran',
        description: 'Meningkatkan rasa percaya diri berbicara tentang topik kerja dan kehidupan sehari-hari.',
        progress_mode: 'metric',
        items: [
          { item_type: 'metric', title: 'Latihan shadowing / speaking', target_value: 15, unit: 'sesi' },
          { item_type: 'metric', title: 'Rekaman monolog 2 menit', target_value: 8, unit: 'rekaman' },
        ],
      },
    ],
  },
  {
    id: 'excel-learning',
    name: 'Excel Learning',
    description: 'Menguasai formula inti, pengolahan data, PivotTable, dan dashboard sederhana di Excel.',
    category: 'Career',
    suggestedDurationMonths: 3,
    milestones: [
      {
        title: 'Formula Dasar & Rapikan Data',
        description: 'Menggunakan formula pencarian, logika, dan teks dengan rapi.',
        progress_mode: 'task',
        items: [
          { item_type: 'task', title: 'Latihan SUMIFS, COUNTIFS, dan IF bertingkat' },
          { item_type: 'task', title: 'Latihan XLOOKUP / INDEX-MATCH' },
          { item_type: 'task', title: 'Bersihkan 1 dataset latihan dengan fungsi teks & tanggal' },
        ],
      },
      {
        title: 'PivotTable & Analisis Data',
        description: 'Meringkas data besar menjadi insight yang mudah dibaca.',
        progress_mode: 'combined',
        task_weight: 60,
        metric_weight: 40,
        manual_weight: 0,
        items: [
          { item_type: 'task', title: 'Bangun 3 laporan PivotTable berbeda' },
          { item_type: 'task', title: 'Tambahkan slicer dan conditional formatting' },
          { item_type: 'metric', title: 'Studi kasus Excel selesai', target_value: 5, unit: 'kasus' },
        ],
      },
      {
        title: 'Mini Dashboard Portofolio',
        description: 'Membuat satu workbook dashboard interaktif dari data mentah.',
        progress_mode: 'task',
        items: [
          { item_type: 'task', title: 'Tentukan KPI dan struktur sheet data/output' },
          { item_type: 'task', title: 'Susun grafik ringkasan & layout siap presentasi' },
          { item_type: 'task', title: 'Validasi rumus agar bebas error (#N/A, #REF!)' },
        ],
      },
    ],
  },
  {
    id: 'personal-finance',
    name: 'Personal Finance',
    description: 'Menata pencatatan arus kas, anggaran bulanan, dan disiplin dana darurat.',
    category: 'Financial',
    suggestedDurationMonths: 3,
    milestones: [
      {
        title: 'Audit Arus Kas & Kategori',
        description: 'Memetakan pemasukan dan pengeluaran aktual selama satu bulan penuh.',
        progress_mode: 'task',
        items: [
          { item_type: 'task', title: 'Kumpulkan seluruh transaksi 30 hari terakhir' },
          { item_type: 'task', title: 'Kelompokkan pengeluaran: wajib, kebutuhan, keinginan' },
          { item_type: 'task', title: 'Identifikasi 3 pos pengeluaran yang bisa dihemat' },
        ],
      },
      {
        title: 'Anggaran & Kontrol Kebiasaan',
        description: 'Menjalankan anggaran bulanan dengan evaluasi mingguan.',
        progress_mode: 'metric',
        items: [
          { item_type: 'metric', title: 'Review pengeluaran mingguan', target_value: 4, unit: 'kali' },
          { item_type: 'metric', title: 'Alokasi tabungan bulanan', target_value: 100, unit: '% target' },
        ],
      },
      {
        title: 'Penguatan Dana Darurat',
        description: 'Menjaga konsistensi setoran dana darurat sesuai kemampuan.',
        progress_mode: 'manual',
        items: [
          { item_type: 'task', title: 'Pisahkan rekening khusus dana darurat' },
        ],
      },
    ],
  },
  {
    id: 'personal-development',
    name: 'Personal Development',
    description: 'Membangun rutinitas pagi, fokus kerja dalam (deep work), dan refleksi diri.',
    category: 'Personal Development',
    suggestedDurationMonths: 3,
    milestones: [
      {
        title: 'Desain Rutinitas Harian',
        description: 'Menetapkan jadwal tidur, waktu fokus, dan batasan distraksi.',
        progress_mode: 'task',
        items: [
          { item_type: 'task', title: 'Tulis 3 prioritas harian utama di pagi hari' },
          { item_type: 'task', title: 'Atur notifikasi ponsel saat jam kerja fokus' },
          { item_type: 'task', title: 'Evaluasi rutinitas setelah 14 hari berjalan' },
        ],
      },
      {
        title: 'Konsistensi Deep Work & Membaca',
        description: 'Menambah jam fokus tanpa gangguan dan membaca buku pengembangan diri.',
        progress_mode: 'metric',
        items: [
          { item_type: 'metric', title: 'Sesi deep work 45+ menit', target_value: 20, unit: 'sesi' },
          { item_type: 'metric', title: 'Halaman buku dibaca', target_value: 200, unit: 'halaman' },
        ],
      },
      {
        title: 'Refleksi & Sistem Jangka Panjang',
        description: 'Mendokumentasikan pelajaran utama dan merancang siklus berikutnya.',
        progress_mode: 'task',
        items: [
          { item_type: 'task', title: 'Tulis ringkasan kebiasaan yang paling berdampak' },
          { item_type: 'task', title: 'Rancang rencana 3–6 bulan berikutnya' },
        ],
      },
    ],
  },
]
