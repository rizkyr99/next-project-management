'use client';

import { useLocale } from '@/components/locale-provider';
import { STUDIO_NAME, STUDIO_URL } from '@/lib/site';
import Link from 'next/link';
import { ContactLine, LegalPage } from './legal-page';

export function TermsContent() {
  const { locale } = useLocale();

  if (locale === 'id') {
    return (
      <LegalPage title='Ketentuan layanan'>
        <p>
          Ketentuan ini berlaku saat Anda menggunakan Tide, layanan yang dibuat dan dioperasikan oleh{' '}
          <a
            href={STUDIO_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='underline underline-offset-4'>
            {STUDIO_NAME}
          </a>
          . Dengan membuat akun, Anda menyetujuinya. Jika ada pertanyaan, hubungi <ContactLine />.
        </p>

        <h2>Akun Anda</h2>
        <ul>
          <li>Berikan informasi yang akurat, jaga kerahasiaan kata sandi Anda, dan beri tahu kami jika Anda menduga ada akses tidak sah.</li>
          <li>Anda bertanggung jawab atas aktivitas di workspace yang Anda miliki, termasuk siapa saja yang Anda undang.</li>
        </ul>

        <h2>Konten Anda</h2>
        <p>
          Anda tetap menjadi pemilik penuh atas seluruh data dan file yang Anda masukkan ke Tide. Anda memberi kami izin
          untuk menyimpan dan menampilkannya kepada anggota workspace Anda hanya untuk menjalankan layanan. Anda dapat
          menghapusnya kapan saja.
        </p>

        <h2>Penggunaan yang wajar</h2>
        <p>Jangan gunakan Tide untuk:</p>
        <ul>
          <li>melanggar hukum atau hak pihak lain;</li>
          <li>mengirim spam, termasuk melalui undangan atau @mention;</li>
          <li>mencoba mengakses workspace atau akun milik orang lain, atau mengganggu layanan.</li>
        </ul>
        <p>Kami dapat menangguhkan akun yang melanggar ketentuan ini.</p>

        <h2>Paket dan pembayaran</h2>
        <ul>
          <li>
            Paket Free gratis selamanya. Paket berbayar (Pro dan Studio) menggunakan harga flat bulanan per workspace
            yang dibayar di muka melalui <strong>Polar</strong> sebagai Merchant of Record kami, sesuai harga pada{' '}
            <Link href='/pricing' className='underline underline-offset-4'>
              halaman harga
            </Link>
            .
          </li>
          <li>
            Upgrade antar paket berbayar (misalnya Pro ke Studio) berlaku langsung dan menagihkan selisih prorata secara
            langsung ke metode pembayaran tersimpan Anda setelah konfirmasi.
          </li>
          <li>
            Anda dapat membatalkan langganan kapan saja dari Pengaturan Billing. Paket berbayar tetap aktif hingga akhir
            periode berjalan; kami tidak mengembalikan biaya sebagian bulan kecuali diwajibkan hukum.
          </li>
          <li>Jika kami mengubah harga, kami akan memberi tahu Anda minimal 30 hari sebelum perpanjangan berikutnya.</li>
        </ul>

        <h2>Integrasi AI dan MCP</h2>
        <p>
          Jika Anda menghubungkan agen AI eksternal ke Tide menggunakan OAuth 2.1 MCP, agen tersebut bertindak atas nama
          Anda dengan hak akses workspace yang sama. Anda bertanggung jawab atas tindakan yang dijalankan agen yang Anda
          setujui.
        </p>

        <h2>Ketersediaan layanan</h2>
        <p>
          Kami berupaya menjaga Tide tetap berjalan andal dan data Anda tetap aman, namun layanan disediakan “sebagaimana
          adanya” tanpa jaminan ketersediaan tanpa gangguan. Sejauh diizinkan hukum, kami tidak bertanggung jawab atas
          kerugian tidak langsung, dan total tanggung jawab kami dibatasi sebesar jumlah yang Anda bayarkan kepada kami
          dalam 12 bulan sebelum klaim.
        </p>

        <h2>Pengakhiran</h2>
        <p>
          Anda dapat berhenti menggunakan Tide dan menghapus akun Anda kapan saja. Kami dapat menghentikan layanan atau
          sebuah akun dengan pemberitahuan, kecuali dalam kasus penyalahgunaan. Jika layanan dihentikan, kami akan
          memberikan kesempatan yang wajar bagi Anda untuk mengekspor data.
        </p>

        <h2>Perubahan ketentuan</h2>
        <p>
          Kami dapat memperbarui ketentuan ini sewaktu-waktu. Jika ada perubahan penting, kami akan memperbarui tanggal
          di atas dan memberi tahu pengguna yang masuk di dalam aplikasi sebelum berlaku.
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage title='Terms of service'>
      <p>
        These terms apply when you use Tide, a product built and operated by{' '}
        <a
          href={STUDIO_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='underline underline-offset-4'>
          {STUDIO_NAME}
        </a>
        . By creating an account you agree to them. Questions go to <ContactLine />.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate details, keep your password safe, and tell us if you think someone else has access.</li>
        <li>You’re responsible for what happens in workspaces you own, including who you invite.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        You own what you put into Tide. You give us permission to store and display it to the people in your
        workspace, only so we can run the service. You can delete it at any time.
      </p>

      <h2>Acceptable use</h2>
      <p>Don’t use Tide to:</p>
      <ul>
        <li>break the law or infringe anyone else’s rights;</li>
        <li>send spam, including through invites or @mentions;</li>
        <li>try to access workspaces or accounts that aren’t yours, or disrupt the service.</li>
      </ul>
      <p>We may suspend accounts that do.</p>

      <h2>Plans and payment</h2>
      <ul>
        <li>
          The Free plan costs nothing. Paid workspace plans (Pro and Studio) are flat monthly subscriptions billed in
          advance through <strong>Polar</strong> as our Merchant of Record, at the prices shown on the{' '}
          <Link href='/pricing' className='underline underline-offset-4'>
            pricing page
          </Link>
          .
        </li>
        <li>
          Upgrading between paid tiers (for example, Pro to Studio) takes effect immediately and charges the prorated
          difference to your saved payment method after your confirmation.
        </li>
        <li>
          You can cancel from Billing at any time. You keep the paid plan until the end of the period you’ve
          paid for; we don’t refund partial months unless the law requires it.
        </li>
        <li>If we change prices, we’ll tell you at least 30 days before your next renewal.</li>
      </ul>

      <h2>AI and MCP integrations</h2>
      <p>
        If you connect an external AI agent to Tide via OAuth 2.1 MCP, that agent acts under your account and workspace
        permissions. You’re responsible for the actions performed by agents you authorize.
      </p>

      <h2>Availability</h2>
      <p>
        We work to keep Tide running and your data safe, but the service is provided “as is”, without
        guarantees of uninterrupted availability. To the extent the law allows, we aren’t liable for indirect
        losses, and our total liability is limited to what you paid us in the 12 months before a claim.
      </p>

      <h2>Ending</h2>
      <p>
        You can stop using Tide and delete your account whenever you like. We may end the service or an
        account with notice, except in cases of abuse. We’ll give you a reasonable chance to export your data
        if we shut the service down.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. If a change matters, we’ll update the date above and tell signed-in users in
        the app before it takes effect.
      </p>
    </LegalPage>
  );
}
