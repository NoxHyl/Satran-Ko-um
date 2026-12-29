import React, { useState } from 'react';
import { Smartphone, Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallCard: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Smartphone className="h-4 w-4 text-[#81B64C]" />
              Telefona Uygulama Olarak Yükle
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9CA3AF]">
              Satranç Koçum&apos;u Android veya iOS ana ekranınıza ekleyerek tam ekran ve
              çevrimdışı Stockfish analiziyle kullanabilirsiniz.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClick}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-md border border-[#2B3036] bg-[#23272C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#81B64C] hover:text-[#81B64C]"
        >
          <Download className="h-3.5 w-3.5 text-[#81B64C]" />
          {isInstallable ? 'Uygulamayı Yükle' : 'Kurulum Adımlarını Göster'}
        </button>
      </div>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-lg border border-[#2B3036] bg-[#1B1E22] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-white">
                {isIOS ? 'iPhone / iPad Kurulumu' : 'Android Kurulum ve APK Bilgisi'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded p-1 text-[#9CA3AF] hover:bg-[#23272C] hover:text-white"
                aria-label="Kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="list-decimal space-y-2 pl-4 text-sm text-[#D1D5DB]">
                <li>Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun.</li>
                <li>Listede aşağı inip <strong>Ana Ekrana Ekle</strong> seçeneğine basın.</li>
                <li>Sağ üstteki <strong>Ekle</strong> butonuna dokunun.</li>
              </ol>
            ) : (
              <div className="space-y-4 text-xs leading-relaxed text-[#D1D5DB]">
                <div>
                  <p className="mb-1.5 font-semibold text-white">1. Doğrudan Android&apos;e Yükleme (Önerilen)</p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-[#A8B0BA]">
                    <li>Bu sayfayı telefonunuzda <strong>Chrome</strong> ile açın.</li>
                    <li>Sağ üstteki üç nokta menüsüne (⋮) dokunun.</li>
                    <li><strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seçeneğini seçin.</li>
                  </ol>
                </div>
                <div className="border-t border-[#262B31] pt-3">
                  <p className="mb-1.5 font-semibold text-white">2. İndirilebilir APK Dosyası Oluşturmak İçin</p>
                  <p className="text-[#A8B0BA]">
                    Bu web ortamı doğrudan derlenmiş bir <span className="font-mono text-white">.apk</span>{' '}
                    dosyası üretemez. Uygulamayı yayınladıktan (Publish) sonra yayınlanan HTTPS
                    bağlantısını <strong>PWABuilder</strong> (pwabuilder.com) veya <strong>Bubblewrap</strong>{' '}
                    aracına vererek Google Play / Android uyumlu gerçek APK paketini saniyeler içinde
                    indirebilirsiniz.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-md bg-[#81B64C] py-2 text-xs font-semibold text-[#111315] hover:bg-[#93C75E]"
            >
              Tamam
            </button>
          </div>
        </div>
      )}
    </>
  );
};
