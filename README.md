# Yurdumuz Kıraathanesi — 101 Okey Online

Tarayıcı üzerinden oynanan, Socket.IO tabanlı çok oyunculu 101 Okey prototipi. Telefon ve bilgisayarda tarayıcıyla açılabilir.

## Çalıştırma

- Node.js 18 veya üzeri kurun.
- Proje klasöründe `npm install` çalıştırın.
- `npm start` komutuyla sunucuyu başlatın.
- Tarayıcıda `http://localhost:3000` adresini açın.

Render dağıtım ayarları `render.yaml` ve `DEPLOY_RENDER.md` dosyalarında bulunur.

## Mevcut özellikler

- Oda oluşturma ve oda koduyla katılma
- Dört kişilik masa; boş koltukların botlarla doldurulması
- Tekli/eşli ve katlamalı/katlamasız masa seçenekleri
- Oyuncu isimleri ve oyuncuya özel gizli ıstaka
- 106 taşlık deste, gösterge ve okey belirleme
- İlk oyuncuya 22, diğer oyunculara 21 taş dağıtılması ve ilk oyuncunun taş çekmeden taş atması
- 101 seri açma ve çift açma doğrulaması
- Açılmış serilere/çiftlere taş işleme
- Taşları ıstakada sürükleyerek sıralama
- Yandan alınan taş için taşı atana ceza: normal durumda sayı ×10; çift açma ilişkisi varsa sayı ×20; okey taşı için 101
- 153 ve üzeri seri açma ile 7 veya üzeri çift açma bonusları
- Solo/eşli puanlama, açmamış oyuncu için 202 el değeri ve okey bitişi katsayıları
- 11 ellik maç akışı; 10. el sonunda puanların gösterilmesi ve 11. el sonunda kazananın belirlenmesi
- Bağlantısı kesilen insan oyuncunun koltuğunun bot tarafından devralınması

## Testler

`npm test` komutu Node.js yerleşik test altyapısıyla temel taş, sahte okey, seri doğrulama ve puanlama kurallarını kontrol eder. GitHub Actions üzerinde de bu testlerin çalıştırılması için iş akışı tanımlıdır.

## Bilinen sınırlar

Bu sürüm hâlâ geliştirme aşamasındadır; gerçek oyuncularla uçtan uca tarayıcı testi ve tüm masa kurallarının karşılıklı teyidi tamamlanmış değildir. Botlar temel stratejiyle oynar, insan seviyesinde karar vermez. Taş çekme/atma, ceza ve puanlama gibi kurallar otomatik testlerle genişletilmeye devam edecektir.

Bu dal, ana dala birleştirilmeden ve Render'a dağıtılmadan önce test edilmelidir.
