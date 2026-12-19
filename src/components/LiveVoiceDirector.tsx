import { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import {
  base64Pcm16ToAudioBuffer,
  float32ToBase64Pcm16,
  readFileAsDataUrl,
} from '../lib/audioUtils';
import { generateFreeChatbotReply } from '../lib/freeStudioEngine';
import type { ApiErrorPayload } from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

interface LogEntry {
  id: string;
  role: 'you' | 'director' | 'transcript';
  text: string;
}

interface LiveVoiceDirectorProps {
  onCreateVideoFromVoice: (spokenPrompt: string) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: {
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function LiveVoiceDirector({ onCreateVideoFromVoice }: LiveVoiceDirectorProps) {
  const [engineTab, setEngineTab] = useState<'free_browser' | 'cloud_live'>('free_browser');

  // Free Browser Voice Assistant state
  const [freeLang, setFreeLang] = useState<'hi-IN' | 'en-IN' | 'en-US'>('hi-IN');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isFreeListening, setIsFreeListening] = useState(false);
  const [freeInterim, setFreeInterim] = useState('');
  const [lastSpokenIdea, setLastSpokenIdea] = useState('');
  const [freeLog, setFreeLog] = useState<LogEntry[]>([
    {
      id: 'fv_welcome',
      role: 'director',
      text: 'Namaste! Start Free Voice dabao aur apna video idea bolo — main turant Hinglish mein reply karunga aur 1-tap me video bana dunga!',
    },
  ]);
  const freeRecogRef = useRef<SpeechRecognitionInstance | null>(null);

  // Cloud Gemini Live API state
  const [voiceName, setVoiceName] = useState('Zephyr');
  const [mode, setMode] = useState<'voice' | 'transcribe'>('voice');
  const [isConnected, setIsConnected] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Disconnected');
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [uploadedTranscript, setUploadedTranscript] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      freeRecogRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      wsRef.current?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const speakBrowserReply = (text: string) => {
    if (!autoSpeak || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*•#`]/g, '').replace(/\n+/g, '. '));
    utter.lang = freeLang;
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  };

  const stopFreeVoice = () => {
    freeRecogRef.current?.stop();
    freeRecogRef.current = null;
    setIsFreeListening(false);
    setFreeInterim('');
  };

  const startFreeVoice = () => {
    setError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setError('Free browser voice requires Google Chrome on Android or Desktop.');
      return;
    }

    const recog = new SR();
    recog.lang = freeLang;
    recog.continuous = true;
    recog.interimResults = true;

    recog.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (!res) continue;
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          const clean = txt.trim();
          if (clean) {
            setLastSpokenIdea(clean);
            const { reply } = generateFreeChatbotReply(clean, freeLog.length + 1);
            setFreeLog((prev) => [
              ...prev,
              { id: `u_${Date.now()}_${i}`, role: 'you', text: clean },
              { id: `d_${Date.now()}_${i}`, role: 'director', text: reply },
            ]);
            speakBrowserReply(reply);
          }
        } else {
          interim += txt;
        }
      }
      setFreeInterim(interim.trim());
    };

    recog.onerror = () => {
      setIsFreeListening(false);
      setFreeInterim('');
      setError('Microphone permission denied or stopped listening.');
    };

    recog.onend = () => {
      setIsFreeListening(false);
      setFreeInterim('');
    };

    freeRecogRef.current = recog;
    setIsFreeListening(true);
    recog.start();
  };

  const stopSession = () => {
    wsRef.current?.close();
    wsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    nextStartTimeRef.current = 0;
    setIsConnected(false);
    setStatusLabel('Disconnected');
    setInterimText('');
  };

  const startSession = async () => {
    setError(null);
    setStatusLabel('Requesting microphone...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs =
        mode === 'voice'
          ? `mode=voice&voice=${encodeURIComponent(voiceName)}`
          : 'mode=transcribe';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${qs}`);
      wsRef.current = ws;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          const base64 = float32ToBase64Pcm16(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: base64 }));
        }
      };

      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data) as {
          type: string;
          status?: string;
          model?: string;
          audio?: string;
          text?: string;
          error?: string;
          hint?: string;
        };

        if (msg.type === 'status') {
          setStatusLabel(
            msg.status === 'connected'
              ? `Live (${msg.model || ''})`
              : msg.status || 'Connecting...'
          );
          setIsConnected(msg.status === 'connected');
        } else if (msg.type === 'audio' && msg.audio && outputCtxRef.current) {
          const buf = base64Pcm16ToAudioBuffer(outputCtxRef.current, msg.audio, 24000);
          const src = outputCtxRef.current.createBufferSource();
          src.buffer = buf;
          src.connect(outputCtxRef.current.destination);
          const startAt = Math.max(outputCtxRef.current.currentTime, nextStartTimeRef.current);
          src.start(startAt);
          nextStartTimeRef.current = startAt + buf.duration;
        } else if (msg.type === 'interrupted' && outputCtxRef.current) {
          nextStartTimeRef.current = outputCtxRef.current.currentTime;
        } else if (msg.type === 'input_transcript' && msg.text) {
          setEntries((prev) => [...prev, { id: `u_${Date.now()}`, role: 'you', text: msg.text || '' }]);
        } else if (msg.type === 'output_transcript' && msg.text) {
          setEntries((prev) => [...prev, { id: `a_${Date.now()}`, role: 'director', text: msg.text || '' }]);
        } else if (msg.type === 'interim_transcript') {
          setInterimText(msg.text || '');
        } else if (msg.type === 'transcript' && msg.text) {
          setInterimText('');
          setEntries((prev) => [...prev, { id: `t_${Date.now()}`, role: 'transcript', text: msg.text || '' }]);
        } else if (msg.type === 'error') {
          setError({ error: msg.error || 'Live API error.', hint: msg.hint });
          stopSession();
        }
      };

      ws.onerror = () => {
        setError('Live WebSocket connection failed.');
        stopSession();
      };

      ws.onclose = () => {
        setIsConnected(false);
        setStatusLabel('Disconnected');
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start microphone.');
      stopSession();
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsUploadingAudio(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await studioApi.transcribeAudio({
        audioBase64: dataUrl,
        mimeType: file.type || 'audio/webm',
      });
      setUploadedTranscript(res.transcript);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'File transcription failed.');
    } finally {
      setIsUploadingAudio(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Voice Assistant
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Free browser voice conversation in Hindi/English (works right on Android Chrome with zero API key), plus optional Cloud Gemini Live API.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#050e1f] border border-white/10">
          <button
            type="button"
            onClick={() => {
              stopSession();
              setEngineTab('free_browser');
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              engineTab === 'free_browser' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Free Voice (No API)
          </button>
          <button
            type="button"
            onClick={() => {
              stopFreeVoice();
              setEngineTab('cloud_live');
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              engineTab === 'cloud_live' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Cloud Live API
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {/* 100% Free Browser Voice Assistant */}
      {engineTab === 'free_browser' && (
        <div className="studio-surface rounded-2xl p-5 sm:p-6 space-y-5 neon-border">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={freeLang}
                onChange={(e) => setFreeLang(e.target.value as 'hi-IN' | 'en-IN' | 'en-US')}
                disabled={isFreeListening}
                className="rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white"
              >
                <option value="hi-IN">Hindi / Hinglish (hi-IN)</option>
                <option value="en-IN">Indian English (en-IN)</option>
                <option value="en-US">English US (en-US)</option>
              </select>

              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                  autoSpeak
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                    : 'border-white/15 text-zinc-400 hover:text-white'
                }`}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                {autoSpeak ? 'Speaker ON' : 'Muted'}
              </button>

              <button
                type="button"
                aria-label="Clear voice log"
                onClick={() =>
                  setFreeLog([
                    {
                      id: 'reset',
                      role: 'director',
                      text: 'Log clear ho gaya! Dubara bolo — kaisi video banani hai?',
                    },
                  ])
                }
                className="p-2 rounded-lg border border-white/15 text-zinc-400 hover:text-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={isFreeListening ? stopFreeVoice : startFreeVoice}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                isFreeListening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-gradient-to-r from-emerald-500 to-sky-500 text-white glow-primary'
              }`}
            >
              {isFreeListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {isFreeListening ? 'Stop Listening' : 'Start Free Voice'}
            </button>
          </div>

          <div className="rounded-xl bg-[#030712] border border-white/10 p-4 min-h-[240px] max-h-96 overflow-y-auto space-y-3">
            {freeLog.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  entry.role === 'you'
                    ? 'bg-blue-600/25 border border-sky-500/30 text-white ml-6'
                    : 'bg-[#091730] border border-white/10 text-zinc-100 mr-6'
                }`}
              >
                <div className="text-[10px] font-semibold text-sky-400 mb-0.5 uppercase tracking-wide">
                  {entry.role === 'you' ? 'You' : 'Hunter Voice Assistant'}
                </div>
                <div className="whitespace-pre-wrap">{entry.text}</div>
              </div>
            ))}
            {freeInterim && (
              <div className="text-xs italic text-sky-300 px-2">Listening: {freeInterim}...</div>
            )}
          </div>

          {lastSpokenIdea && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-300">Last Spoken Idea</div>
                <div className="text-xs text-white truncate max-w-md">{lastSpokenIdea}</div>
              </div>
              <button
                type="button"
                onClick={() => onCreateVideoFromVoice(lastSpokenIdea)}
                className="btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-bold text-white shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Make Video Now
              </button>
            </div>
          )}
        </div>
      )}

      {/* Optional Cloud Gemini Live API */}
      {engineTab === 'cloud_live' && (
        <>
          <div className="studio-surface rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#030712] border border-white/10">
                <button
                  type="button"
                  disabled={isConnected}
                  onClick={() => setMode('voice')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    mode === 'voice' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Voice Conversation (gemini-4-live)
                </button>
                <button
                  type="button"
                  disabled={isConnected}
                  onClick={() => setMode('transcribe')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    mode === 'transcribe' ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Live Transcribe
                </button>
              </div>

              <div className="flex items-center gap-2">
                {mode === 'voice' && (
                  <select
                    disabled={isConnected}
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="rounded-lg bg-[#030712] border border-white/15 px-3 py-1.5 text-xs text-white"
                  >
                    {['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'].map((v) => (
                      <option key={v} value={v}>
                        Voice: {v}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={isConnected ? stopSession : startSession}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    isConnected
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-gradient-to-r from-blue-600 to-sky-500 text-white glow-primary'
                  }`}
                >
                  {isConnected ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {isConnected ? 'End Live Session' : 'Start Cloud Mic'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Volume2 className="w-3.5 h-3.5 text-sky-400" />
              <span>{statusLabel}</span>
            </div>

            <div className="rounded-xl bg-[#030712] border border-white/10 p-4 min-h-[200px] max-h-80 overflow-y-auto space-y-3">
              {entries.length === 0 && !interimText && (
                <p className="text-xs text-zinc-500 text-center py-10">
                  Requires server-side GEMINI_API_KEY with Live API access.
                </p>
              )}
              {entries.map((entry) => (
                <div key={entry.id} className="space-y-0.5">
                  <div className="text-[11px] font-semibold text-sky-400">
                    {entry.role === 'you' ? 'You' : entry.role === 'director' ? 'Voice Director' : 'Transcript'}
                  </div>
                  <p className="text-sm text-zinc-100 leading-relaxed">{entry.text}</p>
                </div>
              ))}
              {interimText && <p className="text-xs text-zinc-400 italic">{interimText}</p>}
            </div>
          </div>

          <div className="studio-surface rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Transcribe Audio File (Cloud)
                </h2>
                <p className="text-xs text-zinc-400">
                  Upload any MP3, WAV, or WebM voice note (`gemini-3.5-transcribe`).
                </p>
              </div>
              <button
                type="button"
                disabled={isUploadingAudio}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-zinc-200 hover:bg-white/5 disabled:opacity-50"
              >
                {isUploadingAudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                Upload Audio
              </button>
              <input ref={fileRef} type="file" accept="audio/*" className="hidden" onChange={handleUploadFile} />
            </div>

            {uploadedTranscript && (
              <div className="rounded-lg bg-[#030712] border border-white/10 p-3.5 text-sm text-zinc-100 whitespace-pre-wrap leading-relaxed">
                {uploadedTranscript}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
