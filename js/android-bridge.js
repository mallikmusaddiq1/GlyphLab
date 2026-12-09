(function () {
  const cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) {
    return;
  }

  const plugins = cap.Plugins || {};
  const { App, Filesystem, Share, StatusBar } = plugins;

  // Match Android status bar with dark UI
  if (StatusBar) {
    StatusBar.setBackgroundColor({ color: '#0D0D0F' }).catch(() => {});
    StatusBar.setStyle({ style: 'DARK' }).catch(() => {});
  }

  // Handle Android hardware / gesture back button
  if (App) {
    let lastBackTime = 0;
    App.addListener('backButton', () => {
      const openModal = document.querySelector(
        '.modal.open, .modal.active, .modal.show, dialog[open], [data-modal-open="true"]'
      );
      if (openModal) {
        const closeBtn = openModal.querySelector(
          '.close-btn, .modal-close, [data-close], [aria-label="Close"]'
        );
        if (closeBtn) {
          closeBtn.click();
          return;
        }
      }

      const openSidebar = document.querySelector('.sidebar.open, .sidebar.active');
      if (openSidebar) {
        openSidebar.classList.remove('open', 'active');
        return;
      }

      const now = Date.now();
      if (now - lastBackTime < 1800) {
        App.exitApp();
      } else {
        lastBackTime = now;
      }
    });
  }

  // Intercept Blob / Data URL downloads for PNG, JSON & Range exports
  if (Filesystem) {
    const originalClick = HTMLAnchorElement.prototype.click;

    function blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const out = String(reader.result || '');
          const comma = out.indexOf(',');
          resolve(comma >= 0 ? out.slice(comma + 1) : out);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }

    HTMLAnchorElement.prototype.click = function () {
      const href = this.getAttribute('href') || '';
      const hasDownload = this.hasAttribute('download');

      if (hasDownload && (href.startsWith('blob:') || href.startsWith('data:'))) {
        const rawName = (this.getAttribute('download') || '').trim();
        const fileName = rawName || `glyphlab-export-${Date.now()}`;

        (async () => {
          try {
            let base64Data = '';
            if (href.startsWith('data:')) {
              const comma = href.indexOf(',');
              base64Data = comma >= 0 ? href.slice(comma + 1) : '';
            } else {
              const res = await fetch(href);
              const blob = await res.blob();
              base64Data = await blobToBase64(blob);
            }

            if (!base64Data) return;

            const written = await Filesystem.writeFile({
              path: fileName,
              data: base64Data,
              directory: 'CACHE',
            });

            if (Share && written && written.uri) {
              await Share.share({
                title: fileName,
                url: written.uri,
                dialogTitle: 'Save or Share Export',
              });
            }
          } catch (err) {
            console.error('GlyphLab Android export error:', err);
          }
        })();

        return;
      }

      return originalClick.apply(this, arguments);
    };
  }
})();