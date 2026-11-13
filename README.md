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
* **Fiyatlandırma & Sistem Ayarları:** Paket fiyatlarını (Temel, Gelişmiş) yönetim panelinden anlık ayarlama.
* **WhatsApp Cloud API Durumu:** Sağlayıcı bağlantı durumunu, token ve telefon numarası ID yapılandırmasını denetleme.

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
  1. ☀️ **Aydınlık (Light Modern):** Zümrüt yeşili vurgular ve temiz açık yüzeyler.
  2. 🌙 **Karanlık (Dark Slate):** Göz yormayan koyu arduvaz ve canlı yeşil detaylar.
  3. 🌿 **Doğa (Forest Nature):** Derin orman tonları ve organik yeşiller.
  * *Tema tercihi `localStorage` üzerinden kalıcı olarak saklanır.*
* **PWA & Mobil Uyumluluk:** `manifest.webmanifest`, `sw.js` (Service Worker), mobil ana ekrana eklenebilme (Standalone mod), dokunmatik cihazlara tam uyumlu responsive grid.

---

## 💬 WhatsApp Business Cloud API Entegrasyonu

* Gerçek Meta Graph API (`https://graph.facebook.com/v19.0/{phone_id}/messages`) entegrasyonu hazırlandı (`api/whatsapp/send.js`).
* Güvenli sunucu ortam değişkenleri (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`).
* Randevudan 24 saat önce otomatik hatırlatma kuyruğu (`whatsapp_logs`).
* **Dürüst Durum Bildirimi:** API bilgileri tanımlanmadığında sistem mesaj gönderilmiş gibi yapmaz; "Yapılandırma Bekleniyor" durumunda kuyrukta tutar.
* **Zamanlanmış Görev (Cron):** Vercel Cron uyumlu `api/cron/whatsapp-reminders.js` ile iptal edilmiş randevular filtrelenir ve mükerrer gönderim önlenir.

---

## 🗄️ Veritabanı ve Supabase Kurulumu

Projede yer alan `supabase/migrations/20261113000000_smart_planner_core.sql` dosyası tüm şemayı içerir:

1. Supabase Dashboard'unuza gidin.
2. **SQL Editor** menüsünü açın.
3. `supabase/migrations/20261113000000_smart_planner_core.sql` dosyasının içeriğini yapıştırın ve **Run** butonuna basın.
4. Yönetici e-posta adresinizi tanımlamak için:
   ```sql
   INSERT INTO public.system_managers (email) 
   VALUES ('sizin_epostaniz@example.com') 
   ON CONFLICT DO NOTHING;
   ```

---

## 🚀 Yerel Geliştirme ve Test Çalıştırma

Sistem hem bağımsız yerel mock sunucusuyla hem de canlı Supabase bağlantısıyla çalışacak hibrit mimaridedir.

### 1. Testleri Çalıştırma (11 Kritik Senaryo)
```bash
npm test
```
*Tüm 11 senaryo (işletme kaydı, yönetici kontrolü, 15 gün deneme, veri izolasyonu, çakışma önleme, onay/ret, değerlendirme, raporlar, PWA, WhatsApp) otomatik test edilir.*

### 2. Yerel Sunucuyu Başlatma
```bash
npm start
```
Tarayıcınızdan `http://localhost:3000` adresini açarak uygulamayı kullanabilirsiniz.

---

## ☁️ Vercel Dağıtımı

Proje Vercel için tam yapılandırılmıştır (`vercel.json`):
* `api/` dizinindeki tüm sunucusuz (serverless) fonksiyonlar otomatik dağıtılır.
* Saatlik WhatsApp hatırlatıcı cron işi otomatik devreye girer.
* **Ortam Değişkenleri (Vercel Project Settings -> Environment Variables):**
  * `SUPABASE_URL`: Supabase proje adresiniz
  * `SUPABASE_SERVICE_ROLE_KEY`: Supabase gizli servis anahtarınız (sunucu tarafında çalışır)
  * `WHATSAPP_TOKEN`: Meta WhatsApp Cloud API erişim anahtarı (isteğe bağlı)
  * `WHATSAPP_PHONE_NUMBER_ID`: WhatsApp Business telefon ID (isteğe bağlı)
