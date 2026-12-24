import React, { useRef } from 'react';
import { useAudioRecorder, type RecordingSource } from '../hooks/useAudioRecorder';

interface AudioRecorderProps {
  onRecordingComplete: (audioBlob: Blob, liveTranscript?: string) => void;
  recordingSource: RecordingSource;
  setRecordingSource: (source: RecordingSource) => void;
  onClose: () => void;
}

const AudioRecorder: React.FC<AudioRecorderProps> = ({
  onRecordingComplete,
  recordingSource,
  setRecordingSource,
  onClose,
}) => {
  const {
    isRecording,
    recordingTime,
    audioLevel,
    errorMessage,
    liveTranscript,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    isSilentMic,
    startRecording,
    stopRecording,
  } = useAudioRecorder({ recordingSource, onRecordingComplete });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleQuickDemo = (demoText: string) => {
    if (isRecording) stopRecording();
    onRecordingComplete(new Blob([], { type: 'audio/webm' }), demoText);
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (isRecording) stopRecording();
      onRecordingComplete(file);
      onClose();
    }
  };

  return (
    <>
      {/* Backdrop blur overlay */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity"
        onClick={isRecording ? undefined : onClose}
      />

      {/* Hidden file input for audio file upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
        className="hidden"
      />

      {/* Center Modal */}
      <div className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] sm:w-[450px] max-w-md max-h-[90vh] overflow-y-auto">
        <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-800 p-6 sm:p-7 relative transition-all">
          {/* Close Button */}
          <button
            onClick={() => {
              if (isRecording) stopRecording();
              onClose();
            }}
            className="absolute top-4 right-4 p-2 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition"
            aria-label="Close recording modal"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* Header Status */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-3.5 h-3.5 rounded-full ${
                  isRecording ? 'bg-red-500 animate-ping' : 'bg-gray-300 dark:bg-gray-700'
                }`}
              />
              <span className="font-bold text-base text-gray-900 dark:text-white">
                {isRecording ? 'Recording Voice...' : 'Voice Recorder'}
              </span>
            </div>
            {isRecording && (
              <div className="text-base font-mono font-bold text-red-500">
                {formatTime(recordingTime)}
              </div>
            )}
          </div>

          {/* Audio Source Tabs */}
          <div className="grid grid-cols-2 gap-2 mb-4 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-2xl">
            <button
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all ${
                recordingSource === 'mic'
                  ? 'bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
              onClick={() => setRecordingSource('mic')}
              disabled={isRecording}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
              Microphone
            </button>
            <button
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all ${
                recordingSource === 'system'
                  ? 'bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
              onClick={() => setRecordingSource('system')}
              disabled={isRecording}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              System Audio
            </button>
          </div>

          {/* Microphone Device Selector Dropdown */}
          {recordingSource === 'mic' && devices.length > 1 && !isRecording && (
            <div className="mb-4">
              <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                Select Microphone Device
              </label>
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="w-full text-xs py-2 px-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Real Audio Level & Sound Status */}
          <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-950/50 rounded-2xl border border-gray-100 dark:border-gray-800">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-gray-500 dark:text-gray-400">
                Microphone Volume:
              </span>
              <span
                className={`font-mono font-bold ${
                  audioLevel > 5 ? 'text-emerald-500' : 'text-gray-400'
                }`}
              >
                {audioLevel}% {audioLevel > 5 ? '(Sound Detected)' : '(Silent)'}
              </span>
            </div>

            {/* Sound bar meter */}
            <div className="w-full h-3 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-75 rounded-full ${
                  audioLevel > 40
                    ? 'bg-emerald-500'
                    : audioLevel > 5
                    ? 'bg-blue-500'
                    : 'bg-gray-300 dark:bg-gray-700'
                }`}
                style={{ width: `${Math.max(4, audioLevel)}%` }}
              />
            </div>

            {/* Live speech recognition preview */}
            {isRecording && liveTranscript && (
              <p className="text-xs text-blue-500 font-semibold truncate mt-2.5 animate-pulse">
                Hearing: "{liveTranscript}"
              </p>
            )}
          </div>

          {/* Silent Mic Alert */}
          {isSilentMic && (
            <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2.5">
              <svg className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                <p className="font-semibold">Microphone has 0 volume!</p>
                <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                  Please check if your mic is hardware-muted, or check Windows Settings &gt; Privacy &gt; Microphone.
                </p>
              </div>
            </div>
          )}

          {/* Error Notice */}
          {errorMessage && (
            <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl flex items-start gap-2.5">
              <svg className="w-4 h-4 text-red-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-xs text-red-600 dark:text-red-400 font-medium leading-relaxed">
                {errorMessage}
              </p>
            </div>
          )}

          {/* Main Action Button */}
          <div className="flex flex-col items-center justify-center gap-3">
            <button
              onClick={isRecording ? stopRecording : startRecording}
              className={`relative flex items-center justify-center w-20 h-20 rounded-full shadow-xl transition-all duration-300 transform active:scale-95 ${
                isRecording
                  ? 'bg-red-500 hover:bg-red-600 shadow-red-500/30'
                  : 'bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-500/30 hover:scale-105'
              }`}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            >
              {isRecording ? (
                <div className="w-6 h-6 bg-white rounded-md shadow-sm" />
              ) : (
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              )}

              {isRecording && (
                <span className="absolute inset-0 rounded-full border-2 border-red-400 animate-ping opacity-60" />
              )}
            </button>

            <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
              {isRecording ? 'Tap to finish & transcribe' : 'Start Recording'}
            </span>
          </div>

          {/* Alternative Voice Options: File Upload & Quick Demos */}
          <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800 text-center">
            <div className="flex items-center justify-center gap-2 mb-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-xl text-xs font-semibold transition"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                Upload Audio File
              </button>
            </div>

            <p className="text-[11px] text-gray-400 mb-2 font-medium">Or quick voice translation test:</p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                onClick={() => handleQuickDemo('Hello, how are you?')}
                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium transition"
              >
                "Hello, how are you?"
              </button>
              <button
                onClick={() => handleQuickDemo('Thank you')}
                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium transition"
              >
                "Thank you"
              </button>
              <button
                onClick={() => handleQuickDemo('Good morning')}
                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium transition"
              >
                "Good morning"
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AudioRecorder;
