# SmartPlanner: Yapay zekâ ve Vercel bağlantısı

Bu dosyayı projeyle çalışan yapay zekâ aracına okutun.

- Vercel proje adı: `smart-planner`
- Proje kimliği: `prj_xyJtZStU1drowDUXykKf6HsdE3Mi`
- Takım adı: `Engincan Kelemci's projects`
- Takım kısa adı: `engincan-kelemcis-projects`
- Takım kimliği: `team_OpVodzdo4WQxbewyVFemA8XQ`
- Üretim adresi: https://smart-planner-five-eta.vercel.app
- Vercel paneli: https://vercel.com/engincan-kelemcis-projects/smart-planner

## Bağlantı

1. Kullandığınız yapay zekâ uygulamasının Vercel bağlantısını açıp bu hesaba yetki verin. Alternatif olarak bu bilgisayarda terminalden `vercel login` ile giriş yapın.
2. Proje kökünde `vercel link` çalıştırıp yukarıdaki takım ve projeyi seçin. Ardından `vercel project inspect` ile hedefi doğrulayın.
3. `npm test` ile testleri çalıştırın. Önizleme için `vercel deploy`, canlı yayın için kullanıcı talep ettiğinde `vercel deploy --prod` kullanın.
4. Dağıtımdan sonra Vercel durumunu ve temel kullanıcı akışlarını kontrol edin. Bu testlerin yerel test sunucusunu kullandığını, canlı Supabase entegrasyonunu kanıtlamadığını unutmayın.

Bu dosya yalnızca proje kimliklerini içerir; tek başına başka bir araca hesap erişimi vermez. Her aracın kendi yetkilendirmesi gerekir. Parolaları, API anahtarlarını ve Vercel tokenlarını bu dosyaya veya Git deposuna koymayın. Otomasyon gerekiyorsa anahtarı ilgili platformun gizli değişkenlerinde saklayın.

## Proje notları

- Ön yüz: `index.html`, `app.js`, `styles.css`; Vercel işlevleri `api/` içinde.
- `server.js` yerel test sunucusudur ve üretimde herkese açık dosya olarak yayımlanmamalıdır.
- Canlı veri ve kimlik doğrulama Supabase yapılandırmasına bağlıdır. WhatsApp ve zamanlanmış hatırlatmaların çalışması için ayrıca yapılandırma ve doğrulama gerekir.
