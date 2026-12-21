/**
 * Bir DOM öğesini (ör. resmi çıktı belgesi) sayfanın geri kalanından bağımsız, gizli bir çerçevede yazdırır.
 * Sayfadaki stiller kopyalanır; yazdırma penceresinden "PDF olarak kaydet" seçilebilir.
 */
export async function printElement(el: HTMLElement | null, title = 'Çıktı'): Promise<void> {
  if (!el) return;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    return;
  }

  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((n) => n.outerHTML)
    .join('\n');
  const safeTitle = title.replace(/[<>&]/g, '');

  doc.open();
  doc.write(
    '<!doctype html><html lang="tr" data-theme="corporate"><head><meta charset="utf-8"><title>' + safeTitle + '</title>' +
      styles +
      '<style>@page{size:A4;margin:12mm}html,body{background:#fff!important;color:#000;margin:0;padding:0}' +
      '.printable-document{max-width:none;width:100%}tr{break-inside:avoid}</style></head><body>' +
      el.outerHTML +
      '</body></html>'
  );
  doc.close();

  // Stil dosyalarının yüklenmesini bekle (en fazla 3 sn)
  const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
  await Promise.race([
    Promise.all(
      links.map(
        (l) =>
          new Promise<void>((resolve) => {
            if (l.sheet) return resolve();
            l.addEventListener('load', () => resolve());
            l.addEventListener('error', () => resolve());
          })
      )
    ),
    new Promise<void>((resolve) => setTimeout(resolve, 3000)),
  ]);

  const cleanup = () => setTimeout(() => iframe.remove(), 500);
  win.addEventListener('afterprint', cleanup);
  win.focus();
  win.print();
  // afterprint tetiklenmeyen tarayıcılar için güvenlik temizliği
  setTimeout(() => iframe.remove(), 120000);
}
