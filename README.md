# 101 Okey Online v0.2

Mobil uygulama değildir; telefon ve bilgisayar tarayıcısından çalışır.

## Başlatma
- Node.js 18+ kurun.
- Terminalde proje klasörüne girin.
- `npm install`
- `npm start`
- `http://localhost:3000` adresini açın.

İnternetten arkadaşların erişebilmesi için Node.js destekli bir hosting servisine (ör. Render/Railway) deploy edilmelidir. Ücretsiz subdomain servis tarafından verilebilir; kullanılabilirlik ve uyku/limit koşulları servis sağlayıcısına bağlıdır.

## Bu sürümde
- Gerçek zamanlı oda kurma ve oda koduyla katılma
- Oda sahibi başlatınca eksik koltuklara bot eklenmesi
- 106 taşlık deste, gösterge ve okey belirleme
- Oyuncuya özel taş eli (sunucu diğer oyuncuların taşlarını göndermez)
- Taş çekme ve taş atma sırası
- İlk 101 açılışını kontrol eden temel per doğrulaması
- 20 puan başlangıç ve belirlenen bitiş puanları için temel skor fonksiyonu
- Bağlantısı kesilen oyuncunun koltuğunun bot tarafından devralınması (oyun devam ederken)

## Dürüst prototip sınırları
Bu henüz tamamlanmış, turnuva standardında 101 Okey değildir. İlk sürümde çift açma/çift bitiş, açılmış perlere taş işleme, rakip elde kalan taşlardan ceza, tam jokerli seri çözümlemesi, bitiş türü seçimi ve uzman bot stratejisi tamamlanmamıştır. Botlar şu an temel taş yakınlığı sezgisiyle oynar; insan seviyesinde değildir. Bunları sonraki sürümlerde tamamlamak gerekir.

Ayrıca bu prototipte el bitişi yalnızca son taşı atarak ve el boşalarak tetiklenir. Gerçek masa kurallarıyla tam eşleşmesi için kural testleri gerekir.

## Puan sistemi
- Normal bitiş: kazananın puanından 1 düşer.
- Okey ile bitiş: 2 düşer.
- Elden direkt bitiş: 2 düşer.
- Çift bitiş: 2 düşer.
- Okey atarak bitiş: ilgili türün iki katı düşer.
- 20 puanı ilk 0 veya altına inen oyuncu maçı kazanır.
