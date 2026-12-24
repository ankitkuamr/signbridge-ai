import { useState, useRef, useEffect, useCallback } from 'react';

export type RecordingSource = 'mic' | 'system';

export interface AudioDevice {
  deviceId: string;
  label: string;
}

interface UseAudioRecorderOptions {
  recordingSource: RecordingSource;
  onRecordingComplete: (audioBlob: Blob, liveTranscript?: string) => void;
}

export function useAudioRecorder({ recordingSource, onRecordingComplete }: UseAudioRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [isSilentMic, setIsSilentMic] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const liveTranscriptRef = useRef<string>('');
  const maxVolumeSeenRef = useRef<number>(0);
  const onCompleteRef = useRef(onRecordingComplete);
  onCompleteRef.current = onRecordingComplete;

  // Load available microphone devices
  useEffect(() => {
    const loadDevices = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const audioInputs = allDevices
          .filter((d) => d.kind === 'audioinput')
          .map((d, index) => ({
            deviceId: d.deviceId,
            label: d.label || `Microphone ${index + 1}`,
          }));
        setDevices(audioInputs);
        if (audioInputs.length > 0 && !selectedDeviceId) {
          setSelectedDeviceId(audioInputs[0].deviceId);
        }
      } catch (e) {
        console.warn('Could not enumerate audio devices:', e);
      }
    };

    loadDevices();
  }, [selectedDeviceId]);

  const cleanupAudioPipeline = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try {
        audioContextRef.current.close();
      } catch {
        // ignore close error
      }
      audioContextRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  const getSupportedMimeType = (): string => {
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/wav',
    ];
    for (const type of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return '';
  };

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    setLiveTranscript('');
    setIsSilentMic(false);
    liveTranscriptRef.current = '';
    audioChunksRef.current = [];
    maxVolumeSeenRef.current = 0;

    try {
      cleanupAudioPipeline();

      let stream: MediaStream;
      if (recordingSource === 'system') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          throw new Error('System audio recording is not supported in this browser.');
        }
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true,
        });
        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length === 0) {
          displayStream.getTracks().forEach((t) => t.stop());
          throw new Error('No system audio track was selected. Please ensure you check "Share audio".');
        }
        displayStream.getVideoTracks().forEach((t) => t.stop());
        stream = new MediaStream(audioTracks);
      } else {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Microphone recording is not supported in this browser.');
        }

        // Use natural constraints without forcing aggressive cancellation that zeros out Realtek mics
        const audioConstraint: MediaTrackConstraints = {
          autoGainControl: true,
          echoCancellation: false,
          noiseSuppression: false,
        };
        if (selectedDeviceId) {
          audioConstraint.deviceId = { exact: selectedDeviceId };
        }

        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        } catch {
          // Fallback to basic audio constraint if exact deviceId failed
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      }

      streamRef.current = stream;

      // Real Audio Level Visualizer & Analyser setup
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioContext = new AudioCtx();
        if (audioContext.state === 'suspended') {
          await audioContext.resume();
        }
        audioContextRef.current = audioContext;
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.3;
        source.connect(analyser);
        analyserRef.current = analyser;

        const updateAudioLevel = () => {
          if (analyserRef.current) {
            const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
            analyserRef.current.getByteFrequencyData(dataArray);

            // Compute actual volume RMS
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sumSquares += dataArray[i] * dataArray[i];
            }
            const rms = Math.sqrt(sumSquares / dataArray.length);
            const normalizedLevel = Math.min(100, Math.round((rms / 128) * 100));

            setAudioLevel(normalizedLevel);
            if (normalizedLevel > maxVolumeSeenRef.current) {
              maxVolumeSeenRef.current = normalizedLevel;
            }
          }
          animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
        };
        updateAudioLevel();
      } catch (visErr) {
        console.warn('Audio visualization not supported:', visErr);
      }

      // Start Web Speech API Recognition in parallel (instant live transcription)
      try {
        const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SpeechRec && recordingSource === 'mic') {
          const recognition = new SpeechRec();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;
          recognition.lang = navigator.language || 'en-US';

          recognition.onresult = (event: any) => {
            let fullText = '';
            for (let i = 0; i < event.results.length; i++) {
              fullText += event.results[i][0].transcript + ' ';
            }
            const clean = fullText.trim();
            if (clean) {
              setLiveTranscript(clean);
              liveTranscriptRef.current = clean;
            }
          };

          recognition.onerror = (recErr: any) => {
            console.warn('SpeechRecognition notice:', recErr);
          };

          recognition.start();
          recognitionRef.current = recognition;
        }
      } catch (recInitErr) {
        console.warn('Speech recognition fallback not started:', recInitErr);
      }

      // MediaRecorder setup
      const mimeType = getSupportedMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        try {
          const finalMime = recorder.mimeType || mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: finalMime });
          const capturedTranscript = liveTranscriptRef.current;
          onCompleteRef.current(audioBlob, capturedTranscript);
        } finally {
          audioChunksRef.current = [];
          cleanupAudioPipeline();
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);

      setIsRecording(true);
      setRecordingTime(0);

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const next = prev + 1;
          // If 3 seconds passed and volume is still 0, warn the user
          if (next >= 3 && maxVolumeSeenRef.current < 2) {
            setIsSilentMic(true);
          } else {
            setIsSilentMic(false);
          }
          return next;
        });
      }, 1000);
    } catch (err: unknown) {
      console.error('Error starting audio recording:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(
        msg.includes('Permission') || msg.includes('NotAllowed')
          ? 'Microphone permission was denied. Please click the lock icon in your browser URL bar and allow Microphone access.'
          : msg
      );
      setIsRecording(false);
      cleanupAudioPipeline();
    }
  }, [cleanupAudioPipeline, recordingSource, selectedDeviceId]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.requestData();
      } catch {
        // ignore
      }
      mediaRecorderRef.current.stop();
    } else {
      cleanupAudioPipeline();
    }

    setIsRecording(false);
  }, [cleanupAudioPipeline]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      cleanupAudioPipeline();
    };
  }, [cleanupAudioPipeline]);

  return {
    isRecording,
    recordingTime,
    audioLevel,
    errorMessage,
    liveTranscript,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    isSilentMic,
    setErrorMessage,
    startRecording,
    stopRecording,
  };
}