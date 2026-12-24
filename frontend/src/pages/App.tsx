import React, { useState, useEffect, useRef, useCallback } from 'react';
import AudioRecorder from '../components/AudioRecorder';
import { useTheme } from '../contexts/ThemeContext';
import ApiService, { type TranscribeResponse, type SimplifyTextResponse, type TranslateSignWritingResponse, type GeneratePoseResponse } from '../services/ApiService';
import '../index.css';
import Header from '../components/Header';
import InputSection from '../components/InputSection';
import SignWritingSection from '../components/SignWritingSection';
import AnimationSection from '../components/AnimationSection';
import ErrorDisplay from '../components/ErrorDisplay';
import TranscriptionDisplay from '../components/TranscriptionDisplay';
import SimplifyChoiceModal from '../components/SimplifyChoiceModal';

function App() {
  const [inputText, setInputText] = useState('');
  const [transcription, setTranscription] = useState('');
  const [simplifyText, setSimplifyText] = useState(false);
  const [signWriting, setSignWriting] = useState<string[]>([]);
  const [poseFile, setPoseFile] = useState<Blob | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isGeneratingSigns, setIsGeneratingSigns] = useState(false);
  const [isGeneratingAnimation, setIsGeneratingAnimation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordingSource, setRecordingSource] = useState<'mic' | 'system'>('mic');
  const [showSimplifyModal, setShowSimplifyModal] = useState(false);
  const [simplifiedText, setSimplifiedText] = useState('');
  const [pendingOriginalText, setPendingOriginalText] = useState('');
  const [isCameraActive, setCameraActive] = useState(false);
  const [animationAccuracy, setAnimationAccuracy] = useState(0);

  const handleSignDetected = useCallback((sign: string) => {
    setInputText((prev) => prev + sign);
  }, []);

  const { theme, toggleTheme } = useTheme();
  const translationTimeout = useRef<NodeJS.Timeout | null>(null);

  const calculateAnimationAccuracy = (text: string, fswTokens: string[], poseReady: boolean) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const wordCount = Math.max(words.length, 1);
    const tokenCoverage = Math.min(1, fswTokens.length / wordCount);
    const structuralScore = poseReady ? 0.35 : 0;
    const signCoverageScore = 0.35 + (tokenCoverage * 0.3);
    const accuracy = Math.min(99, Math.round((structuralScore + signCoverageScore) * 100));
    return accuracy;
  };

  useEffect(() => {
    if (translationTimeout.current) {
      clearTimeout(translationTimeout.current);
    }

    const trimmedText = inputText.trim();
    if (trimmedText === '') {
      setSignWriting([]);
      setPoseFile(null);
      setTranscription('');
      setAnimationAccuracy(0);
      return;
    }

    translationTimeout.current = setTimeout(() => {
      triggerTranslation(trimmedText);
    }, 1500);
  }, [inputText, simplifyText]);

  const triggerTranslation = async (text: string) => {
    setIsTranslating(true);
    setIsGeneratingSigns(true);
    setIsGeneratingAnimation(true);
    setError(null);
    setTranscription(text);
    setSignWriting([]);
    setPoseFile(null);
    setAnimationAccuracy(0);
    
    try {
      let textToTranslate = text;
      if (simplifyText) {
        const simplifyResponse = await ApiService.simplifyText(text);
        textToTranslate = simplifyResponse.simplified_text || text;
      }
      
      // 1. Translate to SignWriting (best-effort so animation can still run independently)
      let fswTokens: string[] = [];
      let signWritingSucceeded = false;
      try {
        const translateResponse = await ApiService.translateSignWriting(textToTranslate);
        const rawFsw = translateResponse.signwriting || '';
        fswTokens = rawFsw.trim().split(/\s+/).filter(token => token.length > 0);
        setSignWriting(fswTokens);
        signWritingSucceeded = true;
        setAnimationAccuracy(calculateAnimationAccuracy(textToTranslate, fswTokens, false));
      } catch {
        setSignWriting([]);
      } finally {
        setIsGeneratingSigns(false);
      }

      // 2. Generate pose file for animation
      let poseReady = false;
      try {
        const poseResponse = await ApiService.generatePose(textToTranslate, 'en', 'ase');
        const { pose_data, data_format } = poseResponse;
        if (data_format === 'binary_base64' && pose_data) {
          const binary = atob(pose_data);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: 'application/pose' });
          setPoseFile(blob);
          poseReady = true;
        } else {
          setPoseFile(null);
        }
      } catch {
        setPoseFile(null);
      }

      if (!signWritingSucceeded && !poseReady) {
        setError('Translation failed. Please try again.');
        setAnimationAccuracy(0);
      } else {
        setAnimationAccuracy(calculateAnimationAccuracy(textToTranslate, fswTokens, poseReady));
      }
      setIsGeneratingAnimation(false);
    } catch {
      setError('Translation failed. Please try again.');
      setSignWriting([]);
      setPoseFile(null);
      setAnimationAccuracy(0);
      setIsGeneratingSigns(false);
      setIsGeneratingAnimation(false);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleRecordComplete = async (audioBlob: Blob, liveTranscript?: string) => {
    setIsRecording(false);
    setIsTranscribing(true);
    setError(null);
    setInputText('');
    setSignWriting([]);
    setPoseFile(null);
    setTranscription('');

    // If audio blob is empty (e.g. from quick demo) but liveTranscript is provided:
    if ((!audioBlob || audioBlob.size === 0) && liveTranscript && liveTranscript.trim()) {
      const text = liveTranscript.trim();
      setInputText(text);
      setIsTranscribing(false);
      triggerTranslation(text);
      return;
    }

    try {
      const transcribeResponse = await ApiService.transcribe(audioBlob);
      let originalText = (transcribeResponse.text || '').trim();

      // If backend Whisper returned empty but live speech recognition captured text:
      if (!originalText && liveTranscript && liveTranscript.trim()) {
        originalText = liveTranscript.trim();
        console.log('Using live speech recognition text:', originalText);
      }

      if (!originalText) {
        setError('No speech was detected in the audio recording. Please speak clearly into your microphone.');
      } else {
        setInputText(originalText);
        triggerTranslation(originalText);
      }
    } catch (err: unknown) {
      console.error('Transcription error:', err);
      if (liveTranscript && liveTranscript.trim()) {
        const text = liveTranscript.trim();
        setInputText(text);
        triggerTranslation(text);
      } else {
        setError('Transcription failed. Please check that audio was recorded properly and the backend is running.');
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleRecordClick = () => {
    setError(null);
    setIsRecording(!isRecording);
  };

  const handleSimplifyAndTranslate = async () => {
    setError(null);
    setIsTranslating(true);
    try {
      const response = await ApiService.simplifyText(inputText);
      setSimplifiedText(response.simplified_text || inputText);
      setPendingOriginalText(inputText);
      setShowSimplifyModal(true);
    } catch {
      setError('Failed to simplify text.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSimplifyModalSelect = (choice: 'original' | 'simplified') => {
    setShowSimplifyModal(false);
    if (choice === 'simplified') {
      setInputText(simplifiedText);
      setTimeout(() => triggerTranslation(simplifiedText), 0);
    } else {
      setTimeout(() => triggerTranslation(pendingOriginalText), 0);
    }
  };

  return (
    <div className="min-h-screen transition-all duration-300">
      <Header
        theme={theme}
        toggleTheme={toggleTheme}
        simplifyText={simplifyText}
        setSimplifyText={setSimplifyText}
      />
      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8" style={{height: 'calc(100vh - 160px)'}}>
          
          {/* Input Section - Enhanced */}
          <InputSection
            inputText={inputText}
            setInputText={setInputText}
            isTranscribing={isTranscribing}
            isRecording={isRecording}
            handleRecordClick={handleRecordClick}
            handleSimplifyAndTranslate={handleSimplifyAndTranslate}
            triggerTranslation={triggerTranslation}
            simplifyText={simplifyText}
            isTranslating={isTranslating}
            isCameraActive={isCameraActive}
            setCameraActive={setCameraActive}
            onSignDetected={handleSignDetected}
          />

          {/* SignWriting Display - Enhanced */}
          <SignWritingSection
            signWriting={signWriting}
            isGeneratingSigns={isGeneratingSigns}
            inputText={inputText}
          />

          {/* Animation Section - Enhanced */}
          <AnimationSection
            poseFile={poseFile}
            isGeneratingAnimation={isGeneratingAnimation}
            animationAccuracy={animationAccuracy}
          />
        </div>
        <ErrorDisplay error={error} />
        <TranscriptionDisplay transcription={transcription} />
        {showSimplifyModal && (
          <SimplifyChoiceModal
            original={pendingOriginalText}
            simplified={simplifiedText}
            onSelect={handleSimplifyModalSelect}
            onClose={() => setShowSimplifyModal(false)}
          />
        )}
      </main>

      {/* Audio Recorder Component */}
      {isRecording && (
        <AudioRecorder
          onRecordingComplete={handleRecordComplete}
          recordingSource={recordingSource}
          setRecordingSource={setRecordingSource}
          onClose={() => setIsRecording(false)}
        />
      )}
    </div>
  );
}

export default App;