import type { Locale } from '@/lib/i18n/locale';
import { formatBytes, PLAN_DETAILS, TRIAL_DAYS, TRIAL_REMINDER_DAYS } from '@/lib/plans';

/**
 * E5: the help centre's articles. Plain content, rendered by /help and
 * /help/[slug]; prices, limits and the trial come from lib/plans.ts so the
 * help can't drift from the product.
 */

export interface HelpSection {
  heading: string;
  paragraphs?: string[];
  /** Numbered steps, when the section is a procedure. */
  steps?: string[];
}

export interface HelpArticle {
  slug: string;
  title: string;
  /** One sentence for the index and the page description. */
  summary: string;
  sections: HelpSection[];
}

const free = PLAN_DETAILS.free;
const pro = PLAN_DETAILS.pro;
const studio = PLAN_DETAILS.studio;

const proIdr = `Rp ${pro.priceMonthlyIdr.toLocaleString('id-ID')}`;
const studioIdr = `Rp ${studio.priceMonthlyIdr.toLocaleString('id-ID')}`;

export const HELP_UI: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    guidesAria: string;
    allGuides: string;
    moreGuides: string;
    stillStuck: string;
  }
> = {
  en: {
    title: 'Help',
    subtitle:
      'Short guides to the parts of Tide studios ask about most. In the app, the ? menu in the header has these too, and a way to send us feedback.',
    guidesAria: 'Guides',
    allGuides: 'All guides',
    moreGuides: 'More guides',
    stillStuck:
      'Still stuck? In the app, open the ? menu in the header and choose Send feedback. A person reads every message.',
  },
  id: {
    title: 'Bantuan',
    subtitle:
      'Panduan singkat tentang fitur Tide yang paling sering ditanyakan studio. Di dalam aplikasi, menu ? di bagian atas juga memuat panduan ini serta formulir kirim masukan.',
    guidesAria: 'Panduan',
    allGuides: 'Semua panduan',
    moreGuides: 'Panduan lainnya',
    stillStuck:
      'Masih butuh bantuan? Di dalam aplikasi, buka menu ? di header lalu pilih Send feedback. Tim kami membaca setiap pesan.',
  },
};

export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: 'getting-started',
    title: 'Getting started',
    summary: 'Set up a workspace, start your first project and bring your team in.',
    sections: [
      {
        heading: 'Your workspace',
        paragraphs: [
          'A workspace is your studio’s space in Tide: its people, projects and plan. You create one when you sign up, and it starts with a short “Getting started” project that shows you around. Delete it whenever you like.',
          `Every new workspace begins with ${TRIAL_DAYS} days of Studio, so you can try working with clients before deciding on a plan.`,
        ],
      },
      {
        heading: 'Start a project',
        steps: [
          'Click + next to Projects in the sidebar.',
          'Give it a name. To skip the setup, choose a template under Start from and pick a start date.',
          'Click Create project. Add tasks at the bottom of any column, and drag cards between columns as work moves.',
        ],
        paragraphs: [
          'Every project can be viewed as a Board, List, Table, Calendar or Timeline: switch from the toolbar under the project header. Every task also gets a short identifier (like NP-1) that you can copy in one click.',
        ],
      },
      {
        heading: 'Bring in your team',
        steps: [
          'Open Settings, then Members.',
          'Enter a teammate’s email, choose Member or Admin, and click Send invite.',
          'They get an email with a link that works for 7 days. You can also copy the link and send it yourself.',
        ],
        paragraphs: [
          'Members work on every project. Admins can also invite and remove people, and manage share links. Only the owner handles billing.',
        ],
      },
      {
        heading: 'Find your way around',
        paragraphs: [
          'Home shows what’s overdue and due this week across every project, which projects need a look and what clients said recently. My tasks lists everything assigned to you.',
          'Press ⌘K (Ctrl K on Windows) to search task IDs, titles, projects and comments. Open any task to see its details beside the board, and copy its link to share exactly that task.',
        ],
      },
    ],
  },
  {
    slug: 'clients',
    title: 'Working with clients',
    summary: 'Invite clients to their projects, decide what they see, and get work approved.',
    sections: [
      {
        heading: 'Invite a client',
        steps: [
          'Open Settings, then Members.',
          'Enter the client’s email and choose Guest (client) as the role.',
          'Tick the projects that are theirs, and click Send invite.',
        ],
        paragraphs: [
          'Clients are free: they never count as team members. You can change which projects a client sees later from the member list. Inviting clients is part of Studio.',
        ],
      },
      {
        heading: 'What a client sees',
        paragraphs: [
          'Only the projects shared with them. On those, they see the board and the tasks, the comments and files you’ve shared, approval requests, and anything they add themselves.',
          'They never see your other clients, other projects, your internal tasks, internal comments or files, the activity log, or your team’s settings.',
        ],
      },
      {
        heading: 'Internal or shared with the client',
        paragraphs: [
          'Once a project has a client, your team’s comments start internal. When you post one meant for the client, choose Client can see above the comment box. To change a comment later, use its Share comment with client or Make comment internal button.',
          'Files work the same way: they start internal, and the eye button next to a file shares it with the client. Anything the client posts or uploads is always visible to them.',
        ],
      },
      {
        heading: 'Ask for approval',
        steps: [
          'Open the task and click Request approval.',
          'Add a short note about what to look at, and click Send to client.',
          'The client gets an email, and can approve or request changes, with a note, from the task.',
        ],
        paragraphs: [
          'The card shows “Awaiting approval” until they answer, then “Approved” or “Changes requested”. You can withdraw a request while it’s waiting, and every round stays in the task’s history.',
        ],
      },
      {
        heading: 'Share a read-only link',
        paragraphs: [
          'For people who won’t sign in, open the project’s ⋯ menu, choose Share link… and click Create link. Anyone with the link can see the board, but not comments, files or who’s assigned. Owners and admins can replace the link or turn it off at any time.',
        ],
      },
    ],
  },
  {
    slug: 'templates',
    title: 'Project templates',
    summary: 'Start each job from a template, or save one of your own.',
    sections: [
      {
        heading: 'Start from a template',
        steps: [
          'Click + next to Projects, and name the project.',
          'Under Start from, pick Website build, Brand identity, Content calendar or one of your own.',
          'Choose a start date. The first due date lands on that day, and the rest keep their spacing.',
        ],
        paragraphs: [
          'The new project gets the template’s columns, tasks, checklists, priorities and labels. Labels are matched to your workspace’s by name, and missing ones are created.',
        ],
      },
      {
        heading: 'Save your own',
        paragraphs: [
          'When a project works well, open its ⋯ menu and choose Save as template…. Assignees, comments, approvals and files aren’t copied, only the shape of the work. Saving your own templates is part of Pro and Studio; the built-in ones are free.',
          'Your templates are listed under Settings, then Templates. The person who saved one, or an owner or admin, can delete it; projects already started from it don’t change.',
        ],
      },
    ],
  },
  {
    slug: 'billing',
    title: 'Plans, billing and the trial',
    summary: `What Free, Pro and Studio include, how the ${TRIAL_DAYS}-day trial works, and how flat workspace billing works.`,
    sections: [
      {
        heading: 'Free, Pro and Studio',
        paragraphs: [
          `Free is for a team of up to ${free.maxMembers} with unlimited projects and tasks, boards, lists, tables, timelines, labels, checklists, the built-in templates and ${formatBytes(free.storageBytes)} of files.`,
          `Pro is $${pro.priceMonthly} per workspace per month (flat, no per-seat fees). It covers up to ${pro.maxMembers} team members, ${formatBytes(pro.storageBytes)} of files, milestones, the workspace timeline, Calendar view, custom templates and read-only share links.`,
          `Studio is $${studio.priceMonthly} per workspace per month (flat). It adds unlimited team members, ${formatBytes(studio.storageBytes)} of files, free client guests, client approvals and Workload view.`,
        ],
      },
      {
        heading: 'The free trial',
        paragraphs: [
          `A new workspace gets ${TRIAL_DAYS} days of Studio, with no card. The sidebar counts down, and the owner gets an email ${TRIAL_REMINDER_DAYS} days before it ends and another when it does. Each person gets one trial.`,
          'If you don’t upgrade, the workspace moves to Free and nothing is deleted. Clients you invited keep their access, share links keep working and open approvals can still be answered; you just can’t add new paid features until you upgrade.',
        ],
      },
      {
        heading: 'Upgrade',
        steps: [
          'Open Settings, then Billing. Only the workspace owner can upgrade.',
          'Choose Pro or Studio and pay through Polar.',
          'You pay one flat monthly price per workspace with no per-seat fees. Switching from Pro to Studio immediately charges the prorated difference to your saved payment method.',
        ],
      },
      {
        heading: 'Change or cancel',
        paragraphs: [
          'The owner can update the payment method, download invoices or cancel from Settings, then Billing, then Manage billing. Cancelling keeps your paid plan until the end of the paid month, then the workspace moves to Free, with nothing deleted.',
        ],
      },
    ],
  },
  {
    slug: 'mcp',
    title: 'Connect AI agents with MCP',
    summary: 'Connect Claude, Gemini CLI, Cursor or Antigravity directly to Tide over OAuth 2.1.',
    sections: [
      {
        heading: 'How Tide MCP works',
        paragraphs: [
          'Tide includes a hosted OAuth 2.1 Remote MCP server at /api/mcp using Streamable HTTP. Your AI client opens Tide in your browser: sign in, check what the app will be able to do, and choose Allow. You never have to copy static API keys.',
          'All 24 built-in tools run with your exact Tide workspace permissions and respect client guest boundaries and internal tasks.',
        ],
      },
      {
        heading: 'Connect your MCP client',
        steps: [
          'Add your Tide server URL (https://your-tide-domain/api/mcp) as an HTTP MCP server in Claude, Gemini CLI, Cursor or Antigravity.',
          'Trigger the first connection. Your browser opens Tide’s sign-in and OAuth approval screen.',
          'Approve access. Your agent can immediately list workspaces and projects, create or bulk-import tasks, update statuses, post comments and manage checklists.',
        ],
      },
      {
        heading: 'Disconnect an app',
        steps: [
          'Open the menu under your profile photo and choose Account.',
          'Under Connected apps, click Disconnect next to the app, then confirm. It loses access right away.',
        ],
      },
      {
        heading: 'What agents can do',
        paragraphs: [
          'Agents can read and filter tasks by status, priority, assignee, label, milestone or text, reference tasks by human-readable IDs (like NP-4), bulk-create full project plans, group tasks into milestones, post implementation notes as comments, and toggle checklist items as work ships.',
        ],
      },
    ],
  },
];

const HELP_ARTICLES_ID: HelpArticle[] = [
  {
    slug: 'getting-started',
    title: 'Memulai dengan Tide',
    summary: 'Siapkan workspace, buat proyek pertama Anda, dan undang anggota tim.',
    sections: [
      {
        heading: 'Workspace Anda',
        paragraphs: [
          'Workspace adalah ruang kerja studio Anda di Tide: mencakup anggota tim, proyek, dan paket langganan. Saat pertama kali mendaftar, Anda akan membuat workspace baru lengkap dengan proyek contoh “Getting started” yang dapat dihapus kapan saja.',
          `Setiap workspace baru otomatis mendapatkan masa coba ${TRIAL_DAYS} hari paket Studio agar Anda bisa mencoba kolaborasi klien sebelum memilih paket.`,
        ],
      },
      {
        heading: 'Memulai proyek',
        steps: [
          'Klik tombol + di sebelah Projects pada sidebar.',
          'Beri nama proyek. Untuk menghemat waktu, pilih template di bawah Start from lalu tentukan tanggal mulai.',
          'Klik Create project. Tambahkan tugas di bagian bawah kolom mana pun, lalu seret kartu antar kolom saat progres berjalan.',
        ],
        paragraphs: [
          'Setiap proyek bisa dilihat dalam tampilan Board, List, Table, Kalender, atau Timeline dari toolbar di bawah header proyek. Setiap tugas juga otomatis mendapat kode singkat (seperti NP-1) yang bisa disalin dalam satu klik.',
        ],
      },
      {
        heading: 'Mengundang tim',
        steps: [
          'Buka Settings, lalu pilih tab Members.',
          'Masukkan email rekan tim, pilih peran Member atau Admin, lalu klik Send invite.',
          'Mereka akan menerima email berisi tautan undangan yang berlaku selama 7 hari. Anda juga dapat menyalin tautannya langsung.',
        ],
        paragraphs: [
          'Member dapat bekerja di semua proyek. Admin juga dapat mengundang atau menghapus anggota serta mengelola tautan bagikan. Hanya pemilik (Owner) yang mengelola billing.',
        ],
      },
      {
        heading: 'Navigasi cepat',
        paragraphs: [
          'Halaman Home menampilkan tugas terlambat dan tenggat minggu ini di seluruh proyek, proyek yang butuh perhatian, serta masukan klien terbaru. My tasks merangkum semua tugas yang ditugaskan kepada Anda.',
          'Tekan ⌘K (Ctrl K di Windows) untuk mencari kode tugas, judul, proyek, dan komentar secara instan. Buka tugas mana pun untuk melihat detailnya dan salin tautan langsung ke tugas tersebut.',
        ],
      },
    ],
  },
  {
    slug: 'clients',
    title: 'Bekerja bersama klien',
    summary: 'Undang klien ke proyek mereka, atur apa yang terlihat, dan dapatkan persetujuan kerja.',
    sections: [
      {
        heading: 'Mengundang klien',
        steps: [
          'Buka Settings, lalu pilih tab Members.',
          'Masukkan email klien dan pilih peran Guest (client).',
          'Centang proyek yang menjadi milik mereka, lalu klik Send invite.',
        ],
        paragraphs: [
          'Klien bergabung secara gratis dan tidak pernah dihitung ke batas anggota tim. Anda bisa mengubah daftar proyek yang dilihat klien kapan saja. Mengundang klien tersedia di paket Studio.',
        ],
      },
      {
        heading: 'Apa yang dilihat klien',
        paragraphs: [
          'Hanya proyek yang dibagikan kepada mereka. Di dalamnya, klien melihat board dan tugas, komentar serta file yang Anda tandai terlihat oleh klien, permintaan persetujuan, dan komentar yang mereka tambahkan sendiri.',
          'Mereka tidak pernah melihat klien lain, proyek lain, tugas internal, komentar atau file internal, log aktivitas, maupun pengaturan tim Anda.',
        ],
      },
      {
        heading: 'Internal atau dibagikan ke klien',
        paragraphs: [
          'Saat sebuah proyek memiliki klien, komentar tim Anda bersifat internal secara bawaan. Jika komentar ditujukan untuk klien, pilih opsi Client can see sebelum mengirim. Anda juga bisa mengubah visibilitas komentar kapan saja.',
          'Lampiran file bekerja dengan cara yang sama: bersifat internal secara bawaan, dan ikon mata di sebelah file membagikannya kepada klien. Apa pun yang ditulis atau diunggah klien selalu terlihat oleh mereka.',
        ],
      },
      {
        heading: 'Meminta persetujuan (Approval)',
        steps: [
          'Buka tugas lalu klik Request approval.',
          'Tambahkan catatan singkat mengenai hal yang perlu ditinjau, lalu klik Send to client.',
          'Klien menerima email dan dapat menyetujui atau meminta revisi disertai catatan langsung dari tugas tersebut.',
        ],
        paragraphs: [
          'Kartu tugas akan menampilkan status “Awaiting approval” sampai klien menjawab, lalu berubah menjadi “Approved” atau “Changes requested”. Setiap putaran tersimpan lengkap di riwayat tugas.',
        ],
      },
      {
        heading: 'Tautan bagikan read-only',
        paragraphs: [
          'Untuk stakeholder yang tidak ingin login, buka menu ⋯ di proyek, pilih Share link…, lalu klik Create link. Siapa pun dengan tautan itu dapat melihat board tanpa melihat komentar, file, atau penanggung jawab. Owner dan Admin bisa mengganti atau mematikan tautan kapan saja.',
        ],
      },
    ],
  },
  {
    slug: 'templates',
    title: 'Template proyek',
    summary: 'Mulai setiap proyek baru dari template bawaan atau simpan template milik studio Anda.',
    sections: [
      {
        heading: 'Memulai dari template',
        steps: [
          'Klik + di sebelah Projects lalu beri nama proyek.',
          'Di bawah Start from, pilih Website build, Brand identity, Content calendar, atau template buatan Anda sendiri.',
          'Pilih tanggal mulai. Tenggat pertama jatuh pada tanggal tersebut, dan tugas berikutnya mengikuti jarak harinya secara otomatis.',
        ],
        paragraphs: [
          'Proyek baru langsung mewarisi kolom, tugas, checklist, prioritas, dan label dari template. Label dicocokkan berdasarkan nama di workspace Anda.',
        ],
      },
      {
        heading: 'Menyimpan template sendiri',
        paragraphs: [
          'Ketika struktur sebuah proyek terasa pas, buka menu ⋯ proyek lalu pilih Save as template…. Penanggung jawab, komentar, approval, dan file tidak ikut disalin, hanya kerangka kerjanya saja. Menyimpan template sendiri tersedia di paket Pro dan Studio, sedangkan template bawaan gratis untuk semua.',
          'Daftar template Anda ada di Settings → Templates. Pembuat template, Owner, atau Admin dapat menghapusnya tanpa memengaruhi proyek yang sudah berjalan.',
        ],
      },
    ],
  },
  {
    slug: 'billing',
    title: 'Paket, billing, dan masa coba',
    summary: `Isi paket Free, Pro, dan Studio, cara kerja masa coba ${TRIAL_DAYS} hari, serta harga flat per workspace.`,
    sections: [
      {
        heading: 'Free, Pro, dan Studio',
        paragraphs: [
          `Paket Free gratis selamanya untuk tim hingga ${free.maxMembers} anggota dengan proyek dan tugas tanpa batas, Board, List, Table, Timeline, label, checklist, template bawaan, dan ${formatBytes(free.storageBytes)} penyimpanan file.`,
          `Paket Pro berharga ${proIdr} ($${pro.priceMonthly}) per workspace per bulan (flat, tanpa biaya per seat). Mencakup hingga ${pro.maxMembers} anggota tim, ${formatBytes(pro.storageBytes)} penyimpanan file, milestone, timeline workspace, tampilan Kalender, template kustom, dan tautan bagikan read-only.`,
          `Paket Studio berharga ${studioIdr} ($${studio.priceMonthly}) per workspace per bulan (flat). Membuka anggota tim tanpa batas, ${formatBytes(studio.storageBytes)} penyimpanan file, tamu klien gratis, persetujuan klien, dan tampilan Workload.`,
        ],
      },
      {
        heading: 'Masa coba gratis',
        paragraphs: [
          `Workspace baru otomatis mendapatkan ${TRIAL_DAYS} hari Studio gratis tanpa kartu kredit. Sidebar menampilkan sisa hari, dan pemilik workspace menerima pengingat email ${TRIAL_REMINDER_DAYS} hari sebelum berakhir serta saat berakhir. Setiap pemilik mendapat satu kali masa coba.`,
          'Jika tidak upgrade, workspace otomatis kembali ke Free tanpa menghapus data apa pun. Klien yang sudah diundang tetap bisa mengakses proyeknya, tautan bagikan tetap aktif, dan approval terbuka tetap bisa dijawab.',
        ],
      },
      {
        heading: 'Cara upgrade',
        steps: [
          'Buka Settings, lalu pilih tab Billing. Hanya pemilik workspace yang bisa melakukan upgrade.',
          'Pilih paket Pro atau Studio lalu selesaikan pembayaran melalui Polar.',
          'Anda membayar satu harga bulanan flat per workspace tanpa biaya per orang. Upgrade dari Pro ke Studio langsung menagihkan selisih prorata ke metode pembayaran tersimpan Anda setelah konfirmasi.',
        ],
      },
      {
        heading: 'Mengubah atau membatalkan langganan',
        paragraphs: [
          'Pemilik workspace dapat mengganti kartu, mengunduh invoice, atau membatalkan langganan lewat Settings → Billing → Manage billing. Setelah dibatalkan, paket berbayar tetap aktif hingga akhir periode berjalan, lalu beralih ke Free tanpa menghapus data.',
        ],
      },
    ],
  },
  {
    slug: 'mcp',
    title: 'Hubungkan agen AI lewat MCP',
    summary: 'Hubungkan Claude, Gemini CLI, Cursor, atau Antigravity langsung ke Tide melalui OAuth 2.1.',
    sections: [
      {
        heading: 'Cara kerja Tide MCP',
        paragraphs: [
          'Tide menyediakan server Remote MCP OAuth 2.1 bawaan di /api/mcp menggunakan Streamable HTTP. Klien AI Anda akan membuka Tide di browser: masuk, periksa apa yang bisa dilakukan aplikasi itu, lalu pilih Allow. Anda tidak perlu menyalin API key statis.',
          'Seluruh 24 tool bawaan berjalan sesuai hak akses workspace Anda dan tetap mematuhi batasan tamu klien serta tugas internal.',
        ],
      },
      {
        heading: 'Menghubungkan klien MCP Anda',
        steps: [
          'Tambahkan URL server Tide Anda (https://domain-tide-anda/api/mcp) sebagai server MCP HTTP di Claude, Gemini CLI, Cursor, atau Antigravity.',
          'Jalankan koneksi pertama. Browser akan membuka halaman masuk dan persetujuan OAuth Tide.',
          'Setujui akses. Agen AI Anda langsung dapat membaca workspace dan proyek, membuat atau mengimpor tugas secara massal, mengubah status, menulis komentar, dan mengelola checklist.',
        ],
      },
      {
        heading: 'Memutuskan aplikasi',
        steps: [
          'Buka menu di foto profil Anda, lalu pilih Account.',
          'Di bagian Connected apps, klik Disconnect di sebelah aplikasinya, lalu konfirmasi. Aksesnya langsung berhenti.',
        ],
      },
      {
        heading: 'Yang bisa dilakukan agen AI',
        paragraphs: [
          'Agen dapat menyaring tugas menurut status, prioritas, PIC, label, milestone, atau teks, merujuk tugas lewat kode ID (seperti NP-4), mengimpor rencana proyek sekaligus, mengelompokkan tugas ke milestone, menulis catatan implementasi di komentar, dan mencentang item checklist saat fitur selesai.',
        ],
      },
    ],
  },
];

export const HELP_ARTICLES_BY_LOCALE: Record<Locale, HelpArticle[]> = {
  en: HELP_ARTICLES,
  id: HELP_ARTICLES_ID,
};

export function helpArticle(slug: string, locale: Locale = 'en'): HelpArticle | undefined {
  return HELP_ARTICLES_BY_LOCALE[locale].find((a) => a.slug === slug);
}
