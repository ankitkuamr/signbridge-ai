// SignWritingService.ts
// Handles loading fonts and rendering FSW (Formal SignWriting) tokens to SVGs

const SignWritingService = {
  fontsLoaded: false,
  fontsLoadingPromise: null as Promise<void> | null,

  async loadFonts(): Promise<void> {
    if (this.fontsLoaded) return;
    if (this.fontsLoadingPromise) return this.fontsLoadingPromise;

    this.fontsLoadingPromise = (async () => {
      try {
        // 1. Inject @font-face style tag if not already injected
        if (typeof document !== 'undefined' && !document.getElementById('SgnwFontCss')) {
          const style = document.createElement('style');
          style.setAttribute('id', 'SgnwFontCss');
          style.textContent = `
            @font-face {
              font-family: "SuttonSignWritingLine";
              src: local('SuttonSignWritingLine'),
                   url('/fonts/SuttonSignWritingLine.ttf') format('truetype'),
                   url('https://cdn.jsdelivr.net/npm/@sutton-signwriting/font-ttf@1.0.0/font/SuttonSignWritingLine.ttf') format('truetype');
              font-display: swap;
            }
            @font-face {
              font-family: "SuttonSignWritingFill";
              src: local('SuttonSignWritingFill'),
                   url('/fonts/SuttonSignWritingFill.ttf') format('truetype'),
                   url('https://cdn.jsdelivr.net/npm/@sutton-signwriting/font-ttf@1.0.0/font/SuttonSignWritingFill.ttf') format('truetype');
              font-display: swap;
            }
            @font-face {
              font-family: "SuttonSignWritingOneD";
              src: local('SuttonSignWritingOneD'),
                   url('/fonts/SuttonSignWritingOneD.ttf') format('truetype'),
                   url('https://cdn.jsdelivr.net/npm/@sutton-signwriting/font-ttf@1.0.0/font/SuttonSignWritingOneD.ttf') format('truetype');
              font-display: swap;
            }
          `;
          document.head.appendChild(style);
        }

        // 2. Wait for fonts to load with a timeout safety
        if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
          const fontLoadPromises = [
            document.fonts.load("30px SuttonSignWritingLine"),
            document.fonts.load("30px SuttonSignWritingFill")
          ];
          const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 1500));
          await Promise.race([Promise.all(fontLoadPromises), timeoutPromise]);
        }
      } catch (err) {
        console.warn('SignWriting font preload notice:', err);
      } finally {
        this.fontsLoaded = true;
      }
    })();

    return this.fontsLoadingPromise;
  },

  async renderFSW(fswToken: string | null): Promise<string | null> {
    if (!fswToken || typeof fswToken !== 'string') return null;
    const token = fswToken.trim();
    if (!token) return null;

    try {
      const fswModule = await import('@sutton-signwriting/font-ttf/fsw/fsw.js');
      const coreModule = await import('@sutton-signwriting/core');

      const core = (coreModule as any).default || coreModule;
      const fsw = (fswModule as any).default || fswModule;

      // Handle single symbol token (e.g. "S10000" or "S38700")
      if (/^S[0-9a-f]{5}/i.test(token) && !/[MBL]/i.test(token)) {
        if (typeof fsw.symbolText === 'function') {
          const textSvg = fsw.symbolText(token);
          return `
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 50 50" class="signwriting-glyph">
              <g transform="translate(10, 10)">
                ${textSvg}
              </g>
            </svg>
          `.trim();
        }
      }

      // Standard sign rendering
      let rawSvg = '';
      if (typeof fsw.signSvg === 'function') {
        rawSvg = fsw.signSvg(token);
      }

      // If signSvg produced an empty SVG or failed, try fallback reconstruction
      if (!rawSvg || rawSvg.includes('width="1" height="1"')) {
        const parsed = core.fsw?.parse?.sign ? core.fsw.parse.sign(token) : null;
        if (parsed && parsed.spatials && parsed.spatials.length > 0 && typeof fsw.symbolText === 'function') {
          const xs = parsed.spatials.map((s: any) => s.coord[0]);
          const ys = parsed.spatials.map((s: any) => s.coord[1]);
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const maxX = Math.max(...xs.map((x: number) => x + 38));
          const maxY = Math.max(...ys.map((y: number) => y + 38));
          const pad = 12;
          const vbX = minX - pad;
          const vbY = minY - pad;
          const vbW = Math.max(40, (maxX - minX) + (pad * 2));
          const vbH = Math.max(40, (maxY - minY) + (pad * 2));

          const symbolsHtml = parsed.spatials.map((s: any) => `
            <g transform="translate(${s.coord[0]},${s.coord[1]})">
              ${fsw.symbolText(s.symbol)}
            </g>
          `).join('');

          rawSvg = `
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="${vbW}" height="${vbH}" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" class="signwriting-glyph">
              <text font-size="0">${token}</text>
              ${symbolsHtml}
            </svg>
          `.trim();
        }
      }

      if (!rawSvg) return null;

      // Now ensure the viewBox is properly sized and not clipped
      let parsed = null;
      try {
        if (core.fsw?.parse?.sign) {
          parsed = core.fsw.parse.sign(token);
        }
      } catch (parseErr) {
        // ignore parse error if rawSvg already exists
      }

      let formattedSvg = rawSvg;

      if (parsed && parsed.spatials && parsed.spatials.length > 0) {
        const xs = parsed.spatials.map((s: any) => s.coord[0]);
        const ys = parsed.spatials.map((s: any) => s.coord[1]);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        // Sutton symbol bounding box footprint is ~36px from origin
        const maxX = Math.max(...xs.map((x: number) => x + 38));
        const maxY = Math.max(...ys.map((y: number) => y + 38));

        const pad = 12;
        const vbX = minX - pad;
        const vbY = minY - pad;
        const vbW = Math.max(30, (maxX - minX) + (pad * 2));
        const vbH = Math.max(30, (maxY - minY) + (pad * 2));

        // Compute proportional display sizing
        const displayH = Math.max(70, Math.min(130, Math.round(vbH * 1.5)));
        const displayW = Math.max(50, Math.round((vbW / vbH) * displayH));

        formattedSvg = formattedSvg.replace(/viewBox="[^"]+"/, `viewBox="${vbX} ${vbY} ${vbW} ${vbH}"`);
        formattedSvg = formattedSvg.replace(/width="[^"]+"/, `width="${displayW}"`);
        formattedSvg = formattedSvg.replace(/height="[^"]+"/, `height="${displayH}"`);
      }

      return formattedSvg;
    } catch (e) {
      console.error(`Failed to render FSW token: "${fswToken}"`, e);
      return null;
    }
  }
};

export default SignWritingService;
