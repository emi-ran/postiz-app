# Postiz kişisel kurulum

Bu sürüm tek kullanıcı ve tek backend süreci için hazırlandı. İki Instagram profesyonel hesabı aynı Instagram uygulamasını kullanabilir. Her hesap Postiz içinde ayrı kanal olarak eklenir. YouTube ve ileride TikTok için ayrı uygulama kimlikleri kullanılır. Takvim, taslaklar, zamanlama, medya kütüphanesi, kapak görselleri, analizler, Public API ve MCP korunur.

Instagram bağlantısı başarısız olursa backend günlüğünde Meta hata kodu ve alt kodu yer alır. Kimlik bilgileri ve Meta yanıtının metni kaydedilmez. Unified Login kod değişiminde girişte kullanılan dönüş adresi de gönderilir. Meta girişi sonrasında Instagram hesap seçimi tamamlanmalıdır.

## Yeni kurulum

1. Windows üzerinde `Copy-Item .env.example .env` komutuyla yeni ayar dosyası oluşturun. Mevcut bir .env dosyasını ezmeyin. POSTGRES_PASSWORD için rastgele uzun bir harf ve rakam dizisi, JWT_SECRET için farklı ve güçlü bir sır kullanın. Sırları Git'e eklemeyin.
2. MAIN_URL değerini dışarıdan erişilen HTTPS adresine ayarlayın. Sonuna eğik çizgi eklemeyin. Compose frontend ve API adreslerini bundan türetir. POSTIZ_PORT değişirse MAIN_URL adresini de güncelleyin. Dış proxy sunucuda 127.0.0.1:5000 adresine bağlanır. Ayrı container içindeki proxy aynı Docker ağında postiz:5000 adresine ulaşmalıdır. PostgreSQL ve Temporal portlarını dışarı açmayın.
3. Yerel imaj için aşağıdaki komutları depo kökünde çalıştırın. Yeni imajı VDS üzerinde derlemek istemiyorsanız GitHub Actions içindeki **Build slim image** işini elle çalıştırın. İş başarılı olunca varsayılan GHCR etiketi kullanılabilir. Depo paketi özel ise sunucuya paket okuma erişimi verin.

~~~sh
docker build -f Dockerfile.slim -t postiz-local:slim .
~~~

Yerel derleme kullanıyorsanız .env içine POSTIZ_IMAGE=postiz-local:slim ekleyin. Hazır GHCR imajı için bu satırı atlayın. Üretimde belirli bir sürümü sabitlemek için POSTIZ_IMAGE alanına imajın digest adresini yazabilirsiniz.

~~~sh
docker compose config --quiet
docker compose up -d
~~~

İlk hesabı sunucuyu herkese açmadan önce oluşturun. DISABLE_REGISTRATION=true ile ilk organizasyon oluşturulduktan sonra normal kayıt kapanır. Telefon tarayıcısında aynı HTTPS adresini kullanın. Resmî Android istemcisinin özel sunucu desteği doğrulanmadı.

## Kanallar ve MCP

- Yeni Meta uygulamalarında [Unified Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started) yapılandırmasını seçin. INSTAGRAM_APP_ID ve INSTAGRAM_APP_SECRET için Meta uygulamasının Temel ayarlarındaki değerleri, INSTAGRAM_CONFIG_ID için Facebook Login for Business yapılandırma kimliğini girin. Dokploy Raw kullanıyorsanız uygulamanın environment bölümüne de `INSTAGRAM_CONFIG_ID: ${INSTAGRAM_CONFIG_ID:-}` satırını ekleyin. POSTIZ_HOST yalnız alan adıdır. Meta dönüş adresi HTTPS olmalı ve /integrations/social/instagram-standalone ile bitmelidir.
- Instagram hesapları için instagram_basic ve instagram_content_publish gerekir. Analizler için instagram_manage_insights, yorumlar için instagram_manage_comments gerekir. Süresiz sistem kullanıcısı anahtarını seçin. Erişim kaldırılırsa yeniden bağlanın. Standart erişimde Meta uygulama rolü veya test daveti gerekir. Add Channel → Instagram (Unified Login) ile izin verdiğiniz profesyonel hesapları seçin. Kullanıcılar paylaşımları yayımlamak için içerik erişimi, istatistikleri görmek için analiz erişimi verir. Reklam özellikleri kullanılmaz.
- INSTAGRAM_CONFIG_ID boşsa eski Instagram Standalone akışı kullanılır. Bu modda Instagram uygulama anahtarları gerekir. Mod değişiminde eski hesapları yeniden yetkilendirin.
- YouTube için YOUTUBE_CLIENT_ID ve YOUTUBE_CLIENT_SECRET değerlerini girin. Google OAuth web istemcisinde redirect yolu /integrations/social/youtube. Videonun Shorts sınıflandırmasını YouTube yapar. Özel kapak uygulaması kanal izinlerine bağlıdır.
- TikTok hazır olunca TIKTOK_CLIENT_ID ve TIKTOK_CLIENT_SECRET girin. Redirect yolu /integrations/social/tiktok. Business seçeneği ayrı kimlik bilgileri kullanır.
- Kişisel kurulumun İngilizce gizlilik ve kullanım koşulları sayfaları `/privacy.html` ve `/terms.html` adreslerindedir. İşletmeci iletişimi ve gerçek veri işleme uygulamaları değişirse bu sayfaları güncelleyin.
- Her redirect yolunun önüne MAIN_URL ekleyin. Ayar değişiklikleri sonrasında ilgili container'ı yeniden oluşturun.
- MCP istemcisinde Streamable HTTP adresi olarak MAIN_URL sonuna /api/mcp ekleyin. Authorization başlığına Bearer ile Postiz API anahtarını koyun. Anahtarı URL içine yazmayın. Harici proxy akış yanıtlarını tamponlamamalı ve video yükleme sınırı yeterli olmalı. API anahtarı yayınlama ve silme yetkisi de verebilir. Yalnız taslak istediğinizde ajanın araç izinlerini de buna göre sınırlayın.
- Özel kapak için video eki üzerindeki thumbnail görsel adresini veya Instagram için thumbnailTimestamp değerini milisaniye olarak kullanın. İlk paylaşım öncesinde doğru kanal, video, kapak, saat ve saat dilimini kontrol edin.

## Disk ve veriler

STORAGE_PROVIDER=local varsayılandır. Medya /uploads altında kalıcı volume içinde durur. Instagram'ın videoyu ve kapak görselini dışarıdan okuyabilmesi gerekir. R2 kullanmak için STORAGE_PROVIDER=cloudflare seçin ve örnekteki altı CLOUDFLARE alanını doldurun. CLOUDFLARE_BUCKET_URL herkese açık medya adresidir. Eski medya otomatik taşınmaz. Herkese açık dosyalara özel içerik yüklemeyin.

Üç servis çalışır. Tek PostgreSQL sunucusunda postiz, temporal ve temporal_visibility ayrı veritabanlarıdır. Temporal SQL görünürlüğü için Elasticsearch gerekmez. Geçici OAuth kayıtları ve kilitler PostgreSQL TransientStore tablosunda tutulur. Süresi dolan satırlar sorgularda yok sayılır ve saatlik temizlenir. İstek sınırı tek backend belleğindedir, yeniden başlatmada sıfırlanır. Bu düzen çoklu backend replikası için tasarlanmadı.

**Mevcut kurulumlar** için yeni volume adları kullanılır. Bu bir veri taşıma işlemi değildir. Eski kurulumun üzerine doğrudan uygulamayın. Önce veritabanı ve medya yedeklerini alın, Temporal geçmişini ve planlanmış gönderileri ayrıca değerlendirin. Eski ve yeni yayın işçilerini aynı işlerde eşzamanlı çalıştırmayın. Redis içindeki geçici bağlantılar taşınmadığından açık OAuth işlemlerini yeniden başlatın. İlk açılış Prisma db push çalıştırır. Veri kaybı uyarılarını zorla kabul etmez.

## Kapsam ve geliştirme

Üretim imajı ayrı derleme ve çalışma aşamaları kullanır. Next.js standalone çıktısı, Nest backend ve orchestrator ile yerel Prisma CLI dahildir. Derleme önbelleği, TypeScript kaynak ağacı ve geliştirme bağımlılıkları üretim katmanına topluca taşınmaz. Derleme makinesindeki Docker önbelleği ayrıca disk kullanır.

Bu fork yalnız kayıtlı dört sosyal bağlantı tipini sunar. Ödeme, Copilot ve klip düzenleyicisi için panel controller kayıtları, yapay zekâ medya üretim araçları ve harici URL kısaltıcılar devre dışıdır. Ortak MCP ve medya kodu ile bazı upstream arayüz bileşenleri depoda kalır. Eski kanalları olan bir veritabanını içe aktarmadan önce sağlayıcı listesini inceleyin.

Geliştirme için docker-compose.dev.yaml yalnız PostgreSQL ve Temporal başlatır. Uygulamaları host üzerinde çalıştırırken .env içindeki MAIN_URL değerini http://localhost:4200 yapın ve ortak bir mutlak UPLOAD_DIRECTORY kullanın. Node 22.23.4 ve pnpm 10.6.1 ile bağımlılıkları kurun. Boş geliştirme veritabanında pnpm run prisma-db-push sonrasında frontend, backend ve orchestrator süreçlerini başlatın.

[Postiz MCP](https://docs.postiz.com/mcp/introduction) · [Instagram](https://docs.postiz.com/self-host/providers/instagram) · [YouTube](https://docs.postiz.com/self-host/providers/youtube) · [R2](https://docs.postiz.com/self-host/configuration/r2) · [Temporal SQL](https://docs.temporal.io/self-hosted-guide/visibility)

## Dokploy ve GHCR

Temporal SQL kurulumunda `SKIP_ADD_CUSTOM_SEARCH_ATTRIBUTES=true` örnek alanları kapatır. Postiz, organizationId ve postId için iki Text alanına ihtiyaç duyar. Eski örnek alanlar otomatik kaldırılmaz. İlk kurulumda bu sınıra takılırsanız Temporal DEFAULT_NAMESPACE ve Postiz TEMPORAL_NAMESPACE değerlerine aynı yeni adı verin. Mevcut zamanlanmış işlerin olduğu kurulumlarda namespace değişikliği eski işleri taşımaz.

Temporal sağlık kontrolü Docker ağı içinde `temporal:7233` adresini kullanır. Eski Raw şablonlarında sağlık kontrolündeki `127.0.0.1:7233` adresini değiştirin. Bu düzeltme için imajı yeniden derlemek gerekmez.

1. Forka değişiklikleri gönderdikten sonra Actions → Build slim image → Run workflow ile main üzerinde imajı yayımlayın. Push tek başına bu workflow'u tetiklemez. Paket adı ghcr.io/emi-ran/postiz-app:slim. Görünürlüğü GitHub Packages içinde kontrol edin. Özel pakette Dokploy Registry için ghcr.io adresini, GitHub kullanıcı adını ve paket okuma izni olan bir classic token kullanın. Registry parolasını Postiz ortam değişkenlerine koymayın.
2. Dokploy'da yeni bir Docker Compose servisi açın. GitHub kaynağında emi-ran/postiz-app, main ve ./docker-compose.yaml seçin. Repodaki dynamicconfig/production-sql.yaml göreli olarak bağlanır, bu nedenle yalnız YAML metnini yapıştırmak yeterli olmaz.
3. Environment içinde MAIN_URL, POSTGRES_PASSWORD, JWT_SECRET ve kanal bilgilerini girin. HTTPS domain hedefi postiz servisinin 5000 numaralı container portudur. Host üzerinde 5000 doluysa POSTIZ_PORT değerini değiştirin. Domain hedefi yine 5000 kalır.
4. Önce paket yayınını tamamlayın, ardından dağıtın. Aynı etiketle güncellemelerde yeni imajı çekin veya POSTIZ_IMAGE alanına GHCR digest adresi girin. Mevcut kurulumun volume ve zamanlama verilerini incelemeden eskisini silmeyin.

[Dokploy Compose](https://docs.dokploy.com/docs/core/docker-compose) · [Docker registry](https://docs.dokploy.com/docs/core/registry) · [GHCR erişimi](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
