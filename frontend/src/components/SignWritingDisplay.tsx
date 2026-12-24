import React, { useEffect, useState, useRef } from 'react';
import SignWritingService from '../services/SignWritingService';

interface SignWritingDisplayProps {
  fswTokens: string[];
  direction?: 'row' | 'col';
  className?: string;
  signSize?: number;
}

const SignWritingDisplay: React.FC<SignWritingDisplayProps> = ({ fswTokens, direction = 'col', className = '', signSize = 48 }) => {
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [renderedSigns, setRenderedSigns] = useState<{ token: string; svg: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    const loadFonts = async () => {
      try {
        setLoading(true);
        await SignWritingService.loadFonts();
        if (isMounted) setFontsLoaded(true);
      } catch (error) {
        console.error('Failed to load SignWriting fonts:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadFonts();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const normalizeTokens = async () => {
      if (!fontsLoaded || !fswTokens || fswTokens.length === 0) {
        setRenderedSigns([]);
        return;
      }
      
      const results: { token: string; svg: string }[] = [];
      for (const token of fswTokens) {
        try {
          const svg = await SignWritingService.renderFSW(token);
          if (svg) {
            results.push({ token, svg });
          }
        } catch (err) {
          console.warn(`Error rendering token ${token}:`, err);
        }
      }
      if (isMounted) {
        setRenderedSigns(results);
      }
    };
    normalizeTokens();
    return () => {
      isMounted = false;
    };
  }, [fswTokens, fontsLoaded]);

  // Save as Image handler
  const handleSaveAsImage = async () => {
    if (!containerRef.current) return;
    const fswSigns = Array.from(containerRef.current.querySelectorAll('svg'));
    if (fswSigns.length === 0) return;
    let maxWidth = 0;
    let totalHeight = 0;
    const svgData: {svg: SVGSVGElement, width: number, height: number}[] = [];
    for (const el of fswSigns) {
      const svg = el;
      const vb = svg.getAttribute('viewBox')?.split(' ').map(Number) || [0,0,100,100];
      const width = vb[2];
      const height = vb[3];
      maxWidth = Math.max(maxWidth, width);
      totalHeight += height;
      svgData.push({svg, width, height});
    }
    // Compose a single SVG string
    let y = 0;
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="${maxWidth}" height="${totalHeight}" viewBox="0 0 ${maxWidth} ${totalHeight}">
` +
      svgData.map(({svg, height}) => {
        const svgStr = `<g transform="translate(0,${y})">${svg.innerHTML}</g>`;
        y += height;
        return svgStr;
      }).join('\n') +
      '\n</svg>';
    // Download as SVG file
    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signwriting.svg';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 mb-4 rounded-full" style={{ background: 'var(--bg-primary)' }}>
            <div className="w-6 h-6 loading-spinner" style={{borderTopColor: 'var(--primary-500)', borderRightColor: 'var(--primary-500)', borderWidth: '2px'}}></div>
          </div>
          <p className="text-sm text-theme-secondary font-medium">
            Loading SignWriting fonts...
          </p>
        </div>
      </div>
    );
  }

  if (!fontsLoaded) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 mb-4 rounded-full" style={{ background: 'var(--bg-danger)' }}>
            <svg className="w-6 h-6 text-danger-600 dark:text-danger-400" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          </div>
          <p className="text-sm text-danger-600 font-medium mb-2">
            Font Loading Failed
          </p>
          <p className="text-xs text-theme-muted">
            Please refresh the page to try again
          </p>
        </div>
      </div>
    );
  }

  if (renderedSigns.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full py-6 sm:py-0">
        <div className="flex flex-col items-center justify-center w-full">
          <div className="inline-flex items-center justify-center w-10 h-10 sm:w-16 sm:h-16 mb-1 sm:mb-4 rounded-full mx-auto" style={{ background: 'var(--bg-secondary)' }}>
            <svg className="w-5 h-5 sm:w-8 sm:h-8 text-secondary-400 dark:text-secondary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <p className="text-xs sm:text-sm text-theme-secondary font-medium mb-0.5 sm:mb-1 text-center mx-auto">
            No Signs to Display
          </p>
          <p className="text-[9px] sm:text-xs text-theme-muted text-center mx-auto">
            Enter text and translate to see SignWriting
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Save as Image Button */}
      <div className="flex justify-end mb-2">
        <button
          onClick={handleSaveAsImage}
          title="Save all as image"
          className="p-2 rounded hover:bg-primary-100 dark:hover:bg-primary-900 transition-colors"
        >
          <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2h4a2 2 0 012 2v1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {/* Signs Container */}
      <div className="flex-1">
        <div
          id="signwriting-container"
          className={`flex flex-${direction} items-center ${direction === 'col' ? 'space-y-4' : 'space-x-4'} p-2 ${className}`}
          style={{
            fontSize: `${signSize}px`,
            color: 'var(--text-primary)',
          }}
          ref={containerRef}
        >
          {renderedSigns.map(({ token, svg }, index) => (
            <div
              key={index}
              className="group relative"
              title={`Sign ${index + 1}: ${token}`}
              style={{
                animation: `fadeIn 0.3s ease-out ${index * 0.1}s both`
              }}
            >
              <div
                dangerouslySetInnerHTML={{
                  __html: svg.replace(
                    '<svg ',
                    '<svg style="display:block; width:auto; height:auto; max-width:100%; color:var(--text-primary); fill:var(--text-primary); filter:drop-shadow(0 2px 4px rgba(0,0,0,0.1));" '
                  )
                }}
              />
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .dark #signwriting-container svg text.sym-line {
          fill: #f8fafc !important;
        }
        .dark #signwriting-container svg text.sym-fill {
          fill: #0f172a !important;
        }
      `}</style>
    </div>
  );
};

export default SignWritingDisplay;
