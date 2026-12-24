import React, { useEffect, useRef, useState } from 'react';
import { Hands, Results } from '@mediapipe/hands';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';
import { HAND_CONNECTIONS } from '@mediapipe/hands';
import { GestureClassifier } from '../services/GestureClassifier';

interface CameraInputProps {
  onSignDetected: (letter: string) => void;
  isActive: boolean;
  onClose: () => void;
}

const CameraInput: React.FC<CameraInputProps> = ({ onSignDetected, isActive, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handsRef = useRef<Hands | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [isInitializing, setIsInitializing] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detectedSign, setDetectedSign] = useState<string | null>(null);

  const classifier = useRef(new GestureClassifier());
  const lastDetectedRef = useRef<string | null>(null);
  const cooldownRef = useRef<number>(0);
  const onSignDetectedRef = useRef(onSignDetected);
  onSignDetectedRef.current = onSignDetected;

  const stopAll = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (handsRef.current) {
      try {
        handsRef.current.close();
      } catch {
        // ignore close error
      }
      handsRef.current = null;
    }
  };

  useEffect(() => {
    if (!isActive) {
      stopAll();
      return;
    }

    let isMounted = true;
    setIsInitializing(true);
    setErrorMessage(null);
    setDetectedSign(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage('Camera access is not supported in this browser or environment.');
      setIsInitializing(false);
      return;
    }

    const startPipeline = async () => {
      try {
        // 1. Initialize MediaPipe Hands using local public assets
        const hands = new Hands({
          locateFile: (file) => {
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            return `${origin}/mediapipe/hands/${file}`;
          },
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        hands.onResults((results: Results) => {
          if (!isMounted || !canvasRef.current) return;
          const canvas = canvasRef.current;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          ctx.save();
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          // Mirror horizontally for intuitive selfie experience
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);

          if (results.image) {
            ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
          }

          if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            for (const landmarks of results.multiHandLandmarks) {
              drawConnectors(ctx, landmarks, HAND_CONNECTIONS, {
                color: '#10B981',
                lineWidth: 3,
              });
              drawLandmarks(ctx, landmarks, {
                color: '#6366F1',
                fillColor: '#F43F5E',
                lineWidth: 1,
                radius: 4,
              });

              const letter = classifier.current.classify(landmarks);
              if (letter) {
                setDetectedSign(letter);
                const now = Date.now();
                if (letter !== lastDetectedRef.current && now - cooldownRef.current > 1200) {
                  lastDetectedRef.current = letter;
                  cooldownRef.current = now;
                  onSignDetectedRef.current(letter);
                }
              }
            }
          } else {
            setDetectedSign(null);
          }

          ctx.restore();
        });

        handsRef.current = hands;

        // 2. Start Camera via standard getUserMedia
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // 3. Frame processing loop
        let isProcessing = false;
        const processFrame = async () => {
          if (!isMounted) return;

          const video = videoRef.current;
          if (video && video.readyState >= 2 && handsRef.current && !isProcessing) {
            isProcessing = true;
            try {
              await handsRef.current.send({ image: video });
              if (isMounted) setIsInitializing(false);
            } catch (err) {
              console.warn('Frame processing note:', err);
            } finally {
              isProcessing = false;
            }
          }

          if (isMounted) {
            animFrameRef.current = requestAnimationFrame(processFrame);
          }
        };

        animFrameRef.current = requestAnimationFrame(processFrame);
      } catch (err: unknown) {
        if (!isMounted) return;
        console.error('Camera/MediaPipe initialization error:', err);
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMessage(
          msg.includes('Permission') || msg.includes('NotAllowed')
            ? 'Camera access was denied. Please allow camera permissions in your browser.'
            : `Failed to initialize camera or MediaPipe: ${msg}`
        );
        setIsInitializing(false);
        stopAll();
      }
    };

    startPipeline();

    return () => {
      isMounted = false;
      stopAll();
    };
  }, [isActive]);

  if (!isActive) return null;

  return (
    <div className="relative w-full overflow-hidden rounded-2xl bg-gray-950 border-2 border-emerald-500 shadow-2xl">
      {/* Off-screen video element keep active so browser renders frames */}
      <video
        ref={videoRef}
        playsInline
        muted
        style={{
          position: 'absolute',
          width: '1px',
          height: '1px',
          opacity: 0.01,
          pointerEvents: 'none',
        }}
      />

      {/* Main Canvas with skeleton + landmarks */}
      <canvas
        ref={canvasRef}
        width={640}
        height={480}
        className="w-full h-auto aspect-video object-cover block"
      />

      {/* Loading Overlay */}
      {isInitializing && !errorMessage && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 backdrop-blur-sm z-20">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-white text-sm font-semibold tracking-wide">Starting MediaPipe AI Camera...</p>
          <p className="text-gray-400 text-xs mt-1">Loading hand tracking models locally</p>
        </div>
      )}

      {/* Error Overlay */}
      {errorMessage && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/90 backdrop-blur-md z-30 p-6 text-center">
          <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="text-white font-bold text-base mb-1">Camera Notice</h3>
          <p className="text-gray-300 text-xs max-w-sm mb-4 leading-relaxed">{errorMessage}</p>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-semibold shadow-lg transition"
          >
            Close Camera
          </button>
        </div>
      )}

      {/* Live HUD Header */}
      <div className="absolute top-0 inset-x-0 p-3 flex justify-between items-center bg-gradient-to-b from-black/70 to-transparent z-10">
        <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></div>
          <span className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">
            MediaPipe Hands Live
          </span>
        </div>

        <button
          onClick={onClose}
          className="bg-red-500/80 hover:bg-red-600 text-white rounded-full p-1.5 shadow-md transition-colors"
          title="Close Camera"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Detected Sign Badge Overlay */}
      {detectedSign && (
        <div className="absolute top-14 left-3 z-10 bg-emerald-500/90 text-white font-black text-lg px-4 py-1.5 rounded-xl shadow-xl border border-emerald-300 flex items-center gap-2 animate-pulse">
          <span className="text-xs font-medium uppercase opacity-90">Detected:</span>
          <span className="text-2xl font-extrabold">{detectedSign}</span>
        </div>
      )}

      {/* Gesture Help Footer */}
      <div className="absolute bottom-3 inset-x-3 flex justify-between items-center pointer-events-none z-10">
        <div className="bg-black/70 backdrop-blur-md text-white text-xs px-3.5 py-1.5 rounded-xl border border-white/10 flex items-center gap-2">
          <span className="text-gray-300">ASL Alphabet:</span>
          <span className="font-bold text-emerald-400 tracking-wide">A to Z (All 26 Letters Supported)</span>
        </div>
      </div>
    </div>
  );
};

export default CameraInput;
