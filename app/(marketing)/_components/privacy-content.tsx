'use client';

import { useLocale } from '@/components/locale-provider';
import { STUDIO_NAME, STUDIO_URL } from '@/lib/site';
import { ContactLine, LegalPage } from './legal-page';

export function PrivacyContent() {
  const { locale } = useLocale();

  if (locale === 'id') {
    return (
      <LegalPage title='Kebijakan privasi'>
        <p>
          Kebijakan ini menjelaskan data apa yang dikumpulkan Tide (dibuat dan dioperasikan oleh{' '}
          <a
            href={STUDIO_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='underline underline-offset-4'>
            {STUDIO_NAME}
          </a>
          ) saat Anda menggunakannya, alasannya, pihak yang membantu memprosesnya, dan pilihan yang Anda miliki. Jika
          ada bagian yang belum jelas, hubungi <ContactLine />.
        </p>

        <h2>Data yang kami kumpulkan</h2>
        <ul>
          <li>
            <strong>Detail akun:</strong> nama, alamat email, foto profil jika Anda masuk dengan Google atau
            mengunggahnya, serta kata sandi yang di-hash secara aman jika Anda menggunakannya.
          </li>
          <li>
            <strong>Data yang Anda masukkan ke Tide:</strong> workspace, proyek, kolom, tugas, deskripsi, checklist,
            komentar, lampiran file, persetujuan klien, jadwal, dan log aktivitas perubahannya.
          </li>
          <li>
            <strong>Billing:</strong> saat Anda upgrade, <strong>Polar</strong> (Merchant of Record kami) mengumpulkan
            dan memproses detail pembayaran, alamat penagihan, serta pajak terkait. Kami hanya menyimpan ID pelanggan
            Polar, ID langganan, paket, dan tanggal perpanjangan, tidak pernah nomor kartu Anda.
          </li>
          <li>
            <strong>Data teknis:</strong> cookie sesi agar Anda tetap masuk, preferensi bahasa dan tema, alamat IP
            (untuk membatasi penyalahgunaan seperti tebak kata sandi), laporan error, dan metrik performa anonim.
          </li>
          <li>
            <strong>Rekaman sesi error:</strong> untuk menemukan dan memperbaiki bug, kami merekam sampel kunjungan
            (sekitar 1 dari 10, dan setiap kunjungan yang mengalami error). Teks yang Anda ketik dan isi halaman
            disamarkan secara otomatis.
          </li>
        </ul>

        <h2>Bagaimana kami menggunakannya</h2>
        <ul>
          <li>Menjalankan Tide: menampilkan workspace Anda kepada Anda dan anggota yang Anda undang.</li>
          <li>
            Mengirim email yang Anda minta atau butuhkan: undangan, reset kata sandi, verifikasi email, permintaan
            approval klien, dan notifikasi yang bisa dimatikan di preferensi email.
          </li>
          <li>Menjaga keamanan dan keandalan Tide: pembatasan laju (rate limiting), perbaikan error, dan performa.</li>
        </ul>
        <p>
          Kami tidak menjual data Anda, tidak menampilkan iklan, dan tidak menggunakan konten workspace Anda untuk
          melatih model AI. Jika Anda secara sadar menghubungkan agen AI eksternal melalui OAuth 2.1 MCP, agen
          tersebut hanya mengakses data sesuai izin akun Tide Anda di bawah kebijakan privasi penyedia AI pilihan Anda.
        </p>

        <h2>Pihak yang memproses data untuk kami</h2>
        <ul>
          <li>Vercel: hosting aplikasi, penyimpanan file privat (Blob), dan metrik performa anonim.</li>
          <li>Neon: database Postgres yang menyimpan akun dan data workspace Anda.</li>
          <li>Resend: pengiriman email transaksional dan notifikasi.</li>
          <li>Polar: Merchant of Record, pembayaran, invoice, dan pajak untuk paket berbayar.</li>
          <li>Upstash: penghitung rate-limit sementara berdasarkan alamat IP atau akun.</li>
          <li>Sentry: laporan error dan rekaman sesi yang disamarkan.</li>
          <li>Google: layanan masuk jika Anda memilih “Continue with Google”.</li>
          <li>Cloudflare: relay TURN opsional untuk panggilan audio/video proyek di balik firewall ketat.</li>
        </ul>
        <p>Masing-masing hanya memproses data untuk menyediakan layanannya bagi kami.</p>

        <h2>Siapa yang bisa melihat workspace Anda</h2>
        <p>
          Hanya anggota workspace yang dapat melihat proyek, tugas, dan komentarnya. Tamu klien hanya melihat proyek
          yang dibagikan kepada mereka beserta komentar dan file yang ditandai terlihat oleh klien. Undangan dikirim ke
          alamat email tertentu dan kedaluwarsa setelah tujuh hari.
        </p>

        <h2>Berapa lama kami menyimpannya</h2>
        <ul>
          <li>Data akun, file, dan workspace Anda: hingga Anda menghapusnya.</li>
          <li>Notifikasi: 90 hari.</li>
          <li>Tautan reset kata sandi: satu jam. Tautan verifikasi email: 24 jam.</li>
        </ul>

        <h2>Pilihan Anda</h2>
        <ul>
          <li>Atur email apa saja yang Anda terima di preferensi email.</li>
          <li>Ubah nama dan kata sandi Anda di Pengaturan Akun.</li>
          <li>
            Hapus akun Anda di Pengaturan Akun. Tindakan ini menghapus permanen akun, komentar, dan workspace yang hanya
            Anda miliki. Workspace bersama harus dialihkan kepemilikannya terlebih dahulu agar pekerjaan tim tetap aman.
          </li>
          <li>
            Minta salinan data atau ajukan pertanyaan privasi lainnya dengan menulis ke <ContactLine />.
          </li>
        </ul>

        <h2>Perubahan kebijakan</h2>
        <p>
          Jika kami mengubah kebijakan ini secara signifikan, kami akan memperbarui tanggal di atas dan memberi tahu
          pengguna yang masuk di dalam aplikasi sebelum berlaku.
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage title='Privacy policy'>
      <p>
        This policy explains what information Tide (built and operated by{' '}
        <a
          href={STUDIO_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='underline underline-offset-4'>
          {STUDIO_NAME}
        </a>
        ) collects when you use it, why, who helps us process it, and the choices you have. If anything here is
        unclear, write to <ContactLine />.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your name, email address, profile picture if you sign in with
          Google or upload one, and a securely hashed password if you use one.
        </li>
        <li>
          <strong>What you put into Tide:</strong> workspaces, projects, columns, tasks, descriptions, checklists,
          comments, uploaded files, client approvals, assignments and due dates, and the activity log of changes to
          them.
        </li>
        <li>
          <strong>Billing:</strong> if you upgrade, <strong>Polar</strong> (our Merchant of Record) collects and
          processes your payment details, billing address and applicable taxes. We store only your Polar customer
          reference, subscription ID, plan and renewal date, never your card number.
        </li>
        <li>
          <strong>Technical data:</strong> session cookies that keep you signed in, language and theme preferences,
          your IP address (used to limit abuse such as password guessing), error reports, and anonymous page
          performance metrics.
        </li>
        <li>
          <strong>Session recordings:</strong> to find and fix bugs, we record a sample of visits (about 1 in
          10, and any visit where an error happens) as a replay of what was shown and clicked on the page. Text
          you type and the content of pages are masked in these recordings.
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run Tide: show your workspaces to you and the people you invite, and keep them in sync.</li>
        <li>
          To send email you asked for or need: invites, password resets, email verification, client approval requests,
          and the notification emails you can switch off in your email preferences.
        </li>
        <li>To keep Tide secure and working: rate limiting, fixing errors and improving performance.</li>
      </ul>
      <p>
        We don’t sell your information, show ads, or use your content to train AI models. If you explicitly connect an
        external AI agent using Tide’s OAuth 2.1 MCP server, that agent can access only what your Tide account can
        access, under your chosen AI provider’s privacy policy.
      </p>

      <h2>Who processes it for us</h2>
      <ul>
        <li>Vercel: hosting, private file storage (Blob), and anonymous performance metrics.</li>
        <li>Neon: the Postgres database that stores your account and workspace data.</li>
        <li>Resend: sending transactional and notification email.</li>
        <li>Polar: Merchant of Record, payments, invoicing and tax handling for paid plans.</li>
        <li>Upstash: short-lived rate-limit counters keyed by IP address or account.</li>
        <li>
          Sentry: error reports and masked session recordings, which can include the page and account involved.
        </li>
        <li>Google: sign-in, if you choose “Continue with Google”.</li>
        <li>Cloudflare: optional TURN relay for project calls behind strict firewalls.</li>
      </ul>
      <p>Each processes data only to provide its service to us.</p>

      <h2>Who can see your workspace</h2>
      <p>
        Only members of a workspace can see its projects, tasks and comments. Client guests see only the projects
        shared with them, plus comments and files explicitly shared with them. Invites are sent to a specific email
        address and expire after seven days.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account, uploaded files and workspace data: until you delete them.</li>
        <li>Notifications: 90 days.</li>
        <li>Password reset links: one hour. Email verification links: 24 hours.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li>Change which emails you get in your email preferences.</li>
        <li>Edit your name and password in Account settings.</li>
        <li>
          Delete your account in Account settings. This permanently deletes your account, your comments,
          and the workspaces only you belong to. Workspaces you share must be handed to someone else first,
          so your team keeps its work.
        </li>
        <li>
          Ask for a copy of your data or for anything else about your information by writing to{' '}
          <ContactLine />.
        </li>
      </ul>

      <h2>Changes</h2>
      <p>
        If we change this policy in a way that matters, we’ll update the date above and tell signed-in users
        in the app before the change takes effect.
      </p>
    </LegalPage>
  );
}
