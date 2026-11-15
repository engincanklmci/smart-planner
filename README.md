# Smart Planner | Çok İşletmeli Randevu, Müşteri İlişkileri ve Otomasyon SaaS Sistemi

Smart Planner; kuaför, güzellik merkezi, klinik, danışmanlık ve servis işletmelerinin randevularını, müşterilerini, çalışma saatlerini ve WhatsApp hatırlatma süreçlerini tek bir merkezden yönetebileceği, ticari olarak firmalara satılabilir, çok kiracılı (multi-tenant) gerçek bir SaaS platformudur.

---

## 🌟 Öne Çıkan Özellikler ve Alanlar

Sistem sunucu ve veritabanı düzeyinde kesin olarak ayrılmış 3 ana kullanım alanına sahiptir:

### A. Yönetim Portalı (Platform Sahibi)
* **Kapsam:** Yalnızca sistem yöneticisi (owner) hesabına açıktır. Kayıt formundan veya istemci tarafında değiştirilerek erişilemez (`is_manager()` sunucu kontrolü).
* **Göstergeler:** Toplam işletme, aktif işletme, denemedeki, denemesi dolan, temel ve gelişmiş lisanslı işletme sayıları.
* **İşletme Listesi:** Arama, filtreleme, randevu hacimleri, iletişim bilgileri ve son etkinlikler.
* **Lisans Yönetimi:** Güvenli lisans anahtarı üretimi (`SP-TR-XXXX-YYYY`, `SP-BS-...`, `SP-PR-...`), tek tıkla kopyalama, durum takibi (kullanılmamış, aktif, süresi dolmuş, iptal) ve iptal yetkisi.
* **Kişiselleştirilmiş Teklif & Takip E-postası Taslağı:** Seçilen işletmenin **gerçek randevu ve iptal verilerine dayalı** profesyonel Türkçe teklif taslağı oluşturur. Otomatik e-posta göndermez; kopyalanıp incelenebilir.
* **Business 360:** Her işletmeyi tek ekranda analiz etme; gerçek randevu/müşteri/yorum verisinden kurulum sağlığı, öncelik listesi ve hesap özeti.
* **İşletme Yönetimi:** Profil, kategori, iletişim, logo/kapak, özellikler, paket, lisans ve deneme tarihini düzenleme; hizmet ekleme/silme.
* **Tek Tık Kurulum:** Eksik çalışma saatlerini ve standart hizmeti tamamlama; mevcut ayarlara ve lisans durumuna dokunmama.
* **Destek Masası:** İşletmelerin açtığı talepleri öncelik/kategori/durum ile görme, yanıtlama ve çözüm durumunu güncelleme. Açık talep sayısı menüde canlı rozet olarak görünür.
* **Fiyatlandırma & Sistem Ayarları:** Paket fiyatlarını (Temel, Gelişmiş) yönetim panelinden anlık ayarlama.
* **WhatsApp Cloud API Yönetimi:** Sağlayıcı bağlantısı, telefon numarası ID, Business Account ID, şablon ve erişim anahtarı yalnızca yönetici panelinden yönetilir. Anahtar istemciye veya işletme paneline dönmez.

### B. İşletme Portalı (B2B Müşteriler)
1. **Genel Bakış:** Bugünkü randevular, bekleyen talepler, kayıtlı müşteri sayısı, ortalama değerlendirme puanı, hızlı bağlantı kopyalama ve QR kod görüntüleyici.
2. **Takvim (Google Calendar Benzeri):**
   * Ay, Hafta ve Gün görünümleri.
   * Mobil uyumlu grid ve zaman çizelgesi.
   * Randevu ekleme, düzenleme, silme ve durum güncelleme (Bekliyor, Onaylandı, Geldi, Tamamlandı, Gelmedi, İptal).
3. **Hizmet ve Müsaitlik Yönetimi:**
   * Hizmet adı, süresi (dakika) ve fiyatı (TL).
   * Haftanın 7 günü için açılış, kapanış ve kapalı gün ayarları.
   * Mola ve istisna saatleri (öğle molası vb.).
   * Türkiye saat dilimi (Europe/Istanbul) varsayılanı.
4. **Müşteri İlişkileri (CRM):**
   * Ad, telefon, iletişim izni durumu, özel notlar ve randevu geçmişi.
   * Arama, filtreleme ve detay kartı.
   * Tekrarlanan müşteri kayıtlarını telefon numarasıyla otomatik tekilleştirme.
5. **Müşteri Değerlendirmeleri:**
   * 1-5 yıldız dağılımı ve ortalama puan.
   * Yorum listesi ve işletme tarafından yanıt yazabilme.
   * Spam önleyici hız sınırlaması.
6. **Performans Analitiği & Büyüme Önerileri:**
   * Tamamlanma, iptal ve gelmeme oranları.
   * Açıklanabilir kural tabanlı yapay zeka büyüme önerileri (uydurma rakam içermez).
   * **Temel Lisans Koruması:** Temel lisanslı işletmelerde gelişmiş analizler kilitli görünür ve yükseltme bilgisi verilir.
7. **Bildirimler & Web Push:**
   * Tarayıcı Web Push bildirim desteği (`Notification API` + `Service Worker`).
   * WhatsApp mesaj kuyruğu izleme.
8. **Lisans & Paket Durumu:**
   * 15 günlük deneme süresi geri sayımı (sunucu zamanına göre, sıfırlanamaz).
   * Lisans anahtarı aktivasyon formu.
9. **Destek Masası:**
   * İşletme portalinden her zaman yeni destek talebi oluşturma (konu, kategori, öncelik, mesaj).
   * Kendi taleplerini, durumlarını ve yönetici yanıtlarını görme.
   * Talep oluşturulduğunda yöneticiye canlı bildirim düşer.

### C. Müşteriye Açık Randevu & Değerlendirme Sayfası
* **Erişim:** İşletmeye özel benzersiz bağlantı (`/?r=<booking_link>`) veya QR kod ile açılır. Müşterinin hesap açması gerekmez.
* **Dinamik Müsaitlik Hesabı:** İşletmenin çalışma saatlerini, seçilen hizmetin süresini, mola saatlerini ve mevcut randevuları hesaplayarak yalnızca gerçekten boş saatleri gösterir.
* **Çift Rezervasyon Önleme:** Eşzamanlı gelen taleplerde veritabanı/sunucu düzeyinde çakışma kontrolü uygular.
* **Rezervasyon Takip Kodu:** Müşteriye anında takip kodu verilir (`SP-XXXXXX`).
* **Randevu Durumu Sorgulama:** Müşteri takip koduyla randevusunun durumunu (Onaylandı, Reddedildi, Karar Notu) canlı görebilir.
* **Değerlendirme Formu:** Hizmet alan müşteri puan ve yorum bırakabilir.

---

## 🎨 Marka ve Kullanıcı Arayüzü

* **Marka:** **Smart Planner** (kesinlikle "Prime" adı kullanılmamıştır).
* **3 Farklı Tema:**
  1. ☀️ **Aydınlık (Light Modern):** Beyaz yüzeyler, lacivert metin ve tek mavi vurgu.
  2. 🌙 **Karanlık (Dark Slate):** Göz yormayan lacivert zemin ve yumuşak mavi detaylar.
  3. 🩶 **Titanyum (Titanium):** Gri-mavi yüzeyler ve sakin mavi vurgular.
  * *Tema tercihi `localStorage` üzerinden kalıcı olarak saklanır.*
* **Nötr Marka Varlıkları:** `assets/logo-business.svg`, `assets/logo-admin.svg`, `favicon.svg` ve `logo.svg`; üç temada da okunabilen tek renk mavi/lacivert zemin ve beyaz glyph kullanır. İşletme ve yönetici markaları ayrı kalır.
* **PWA & Mobil Uyumluluk:** `manifest.webmanifest`, `sw.js` (Service Worker), mobil ana ekrana eklenebilme (Standalone mod), dokunmatik cihazlara tam uyumlu responsive grid.

---

## 💬 WhatsApp Business Cloud API Entegrasyonu

* Gerçek Meta Graph API (`https://graph.facebook.com/v19.0/{phone_id}/messages`) entegrasyonu hazırlandı (`api/whatsapp/send.js`).
* Sağlayıcı ayarları öncelikle yönetici panelinden `whatsapp_settings` tablosuna yazılır; ortam değişkenleri (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) yalnızca yedek/ilk kurulum içindir.
* Erişim anahtarı hiçbir zaman işletme paneline veya tarayıcıya gönderilmez; işletme yalnızca bağlantının etkin olup olmadığını görür.
* Randevudan 24 saat önce otomatik hatırlatma kuyruğu (`whatsapp_logs`).
* **Dürüst Durum Bildirimi:** API bilgileri tanımlanmadığında sistem mesaj gönderilmiş gibi yapmaz; "Yapılandırma Bekleniyor" durumunda kuyrukta tutar.
* **Zamanlanmış Görev (Cron):** Vercel Cron uyumlu `api/cron/whatsapp-reminders.js` ile iptal edilmiş randevular filtrelenir ve mükerrer gönderim önlenir.

---

## 🗄️ Veritabanı ve Supabase Kurulumu

Supabase şeması üç migration dosyasından oluşur ve **bu sırayla** çalıştırılmalıdır:

1. `supabase/migrations/20261113000000_smart_planner_core.sql` — tablolar, temel RLS, keşfet rehberi ve resmi yönetici e-postası.
2. `supabase/migrations/20261114000000_complete_rpc_and_rls.sql` — uygulamanın çağırdığı tüm RPC'ler (randevu, takip, yorum yanıtı, lisans, yönetici metrikleri), tenant RLS politikaları ve otomatik müşteri/bildirim tetikleyicileri.
3. `supabase/migrations/20261115000000_manager_ops_support_whatsapp.sql` — Business 360 detay/düzenleme/kurulum RPC'leri, destek talepleri ve RLS'i, yöneticiye özel WhatsApp ayarları.

Adımlar:

1. Supabase Dashboard'unuza gidin.
2. **SQL Editor** menüsünü açın.
3. Migration dosyalarını sırayla yapıştırıp **Run** butonuna basın.
4. Supabase **Authentication → Users** altında resmi yönetici hesabını (`kelemciengincan@gmail.com`) oluşturun. Aynı e-posta core migration içinde `system_managers` tablosuna eklenir; `is_manager()` yetkisi bu tablodan doğrulanır.
5. İşletmelerin destek talebi oluşturabilmesi ve yöneticiye WhatsApp ayarlarının yazılabilmesi için üçüncü migration'ın uygulandığını doğrulayın.

---

## 🚀 Yerel Geliştirme ve Test Çalıştırma

Sistem hem bağımsız yerel mock sunucusuyla hem de canlı Supabase bağlantısıyla çalışacak hibrit mimaridedir.

### 1. Testleri Çalıştırma (11 Kritik Senaryo)
```bash
npm test
```
*Tüm 11 senaryo (işletme kaydı, yönetici kontrolü, 15 gün deneme, veri izolasyonu, çakışma önleme, onay/ret, değerlendirme, raporlar, PWA, Business 360, destek masası, yöneticiye özel WhatsApp ve lisans anahtarı üretimi/etkinleştirmesi) otomatik test edilir.*

### Lisans anahtarı akışı

1. **Yönetim Paneli → Lisanslar** ekranından firma adı ve paket seçilerek anahtar üretilir (`SP-TR/BS/PR-XXXX-YYYY`). Anahtar tabloda tam olarak görünür ve tek tuşla kopyalanır.
2. İşletme, **Lisans & paket** ekranından anahtarı girer; anahtar büyük/küçük harf ve boşluk duyarsız olarak doğrulanır.
3. Bir anahtar yalnızca tek işletmeye bağlanır. İptal edilmiş, süresi dolmuş veya başka işletmede kullanılmış anahtarlar açıklayıcı hata mesajıyla reddedilir.
4. Etkinleştirme sonrası işletmenin paketi, lisans durumu ve deneme bitiş tarihi anında güncellenir.

### 2. Yerel Sunucuyu Başlatma
```bash
npm start
```
Tarayıcınızdan `http://localhost:3000` adresini açarak uygulamayı kullanabilirsiniz.

---

## ☁️ Vercel Dağıtımı

### GitHub → Vercel akışı

1. Bu depoyu kendi GitHub hesabınıza aktarın (depo: `smart-planner`).
2. Vercel panelinde **Add New → Project → Import Git Repository** ile depoyu seçin.
3. Framework Preset: **Other**. Build komutu ve çıktı dizini gerekmez; `api/` altındaki dosyalar otomatik olarak Serverless Function olarak yayımlanır.
4. **Environment Variables** bölümüne aşağıdaki değişkenleri ekleyin (Production + Preview).
5. İlk dağıtımdan sonra Supabase **Authentication → URL Configuration** içinde Site URL ve redirect adreslerini Vercel alan adınıza göre güncelleyin.

Proje Vercel için tam yapılandırılmıştır (`vercel.json`):
* `api/` dizinindeki tüm sunucusuz (serverless) fonksiyonlar otomatik dağıtılır.
* WhatsApp hatırlatıcı uç noktası mevcuttur; cron zamanlaması otomatik etkin değildir. Kuyruk işlemenin eşzamanlı çağrılara karşı güvenli hale getirilmesi ve gerçek sağlayıcıyla doğrulanması gerekir.
* **Ortam Değişkenleri (Vercel Project Settings -> Environment Variables):**
  * `SUPABASE_URL`: Supabase proje adresiniz
  * `SUPABASE_ANON_KEY`: Supabase anon (public) anahtarı; `api/` fonksiyonları oturum doğrulamasında kullanır
  * `SUPABASE_SERVICE_ROLE_KEY`: Supabase gizli servis anahtarınız (sunucu tarafında çalışır; WhatsApp ayarlarını okur/yazar)
  * `CRON_SECRET`: Hatırlatıcı uç noktasını koruyan gizli anahtar; tanımlanmamışsa uç nokta çalışmaz.
  * `WHATSAPP_TOKEN`: Meta WhatsApp Cloud API erişim anahtarı (isteğe bağlı yedek; kalıcı ayar yönetici panelinden yapılır)
  * `WHATSAPP_PHONE_NUMBER_ID`: WhatsApp Business telefon ID (isteğe bağlı yedek)

> Yönetici panelindeki WhatsApp ayarları için üçüncü migration uygulanmış olmalıdır. Canlı Supabase projesi eski şemadaysa Business 360, destek masası ve WhatsApp yönetimi çalışmaz; önce migration'ı uygulayın.

> Mevcut `npm test` senaryoları yerel, bellekte çalışan örnek sunucuyu sınar; canlı Supabase, Meta veya Vercel üzerinde uçtan uca doğrulama yapmaz. Web Push aboneliklerini sunucuda saklama ve gerçek bildirim gönderimi henüz uygulanmamıştır. Üretime almadan önce bu özellikleri ve tüm veritabanı izinlerini gerçek ortamda ayrıca doğrulayın.
