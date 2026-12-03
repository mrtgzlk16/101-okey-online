# Render üzerinde ücretsiz alt alan adıyla yayınlama

Bu dosya Node.js + Socket.IO web sunucusunu Render Web Service olarak yayınlamak içindir.

## Gerekli hesaplar
- GitHub hesabı (proje deposunu yüklemek için)
- Render hesabı (yayınlama için)

## Adımlar
1. ZIP'i açın ve içindeki tüm dosyaları bir GitHub deposuna yükleyin.
2. Render hesabına giriş yapın: https://render.com/
3. Dashboard > New > Blueprint seçin veya New > Web Service yolunu izleyin.
4. GitHub deposunu Render'a bağlayın.
5. `render.yaml` dosyası varsa Blueprint olarak algılanır. Manuel kurulumda:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm start`
   - Plan: Free
6. Deploy tamamlandığında Render size `https://<servis-adi>.onrender.com` biçiminde ücretsiz bir alt alan adı verir.

## Önemli ücretsiz plan uyarısı
Render ücretsiz web servisleri 15 dakika gelen trafik/WebSocket etkinliği olmazsa uykuya geçer. Yeniden açılması yaklaşık bir dakika sürebilir. Ayrıca servis yeniden başlatıldığında bellekte tutulan oda ve oyun durumları kaybolabilir. Bu nedenle ücretsiz plan arkadaşlarla deneme için uygundur; kalıcı ve kesintisiz oyun için daha sonra ücretli servis ve kalıcı veri katmanı gerekir.

## Güvenlik / oyun durumu
Bu mevcut kod bir geliştirme prototipidir. Gerçek para, ödül veya rekabetçi sıralama için kullanmayın. Tam oyun kuralları, reconnect oturumları, güvenli hamle doğrulaması ve kalıcı oda yönetimi tamamlanmadan herkese açık geniş kullanıma hazır değildir.
