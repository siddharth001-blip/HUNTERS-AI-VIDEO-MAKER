import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Music,
  Send,
  Trash2,
  Upload,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import { readFileAsDataUrl } from '../lib/audioUtils';
import { CHAT_MODELS, CHAT_PERSONAS } from '../lib/constants';
import { generateFreeChatbotReply } from '../lib/freeStudioEngine';
import type { ApiErrorPayload, ChatMessage, UploadedMediaAsset } from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

type ChatModelId = (typeof CHAT_MODELS)[number]['id'];

type SuggestedAction = 'create_horror' | 'create_funny' | 'open_editor' | 'add_character';

interface LocalChatMessage extends ChatMessage {
  suggestedAction?: SuggestedAction;
  attachment?: UploadedMediaAsset;
}

interface StudioChatViewProps {
  onQuickCreate: (promptText: string, category: string) => void;
  onOpenEditor: () => void;
  onOpenCharacters: () => void;
  onAttachUploadToProject: (asset: UploadedMediaAsset) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function StudioChatView({
  onQuickCreate,
  onOpenEditor,
  onOpenCharacters,
  onAttachUploadToProject,
}: StudioChatViewProps) {
  const [chatMode, setChatMode] = useState<'free' | 'cloud'>('free');
  const [model, setModel] = useState<ChatModelId>('gemini-helium');
  const [personaId, setPersonaId] = useState<string>(CHAT_PERSONAS[0].id);
  const [messages, setMessages] = useState<LocalChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hey creator! Main Hunter AI Assistant hoon — bilkul FREE, bina login aur bina API key ke.\n\nBatao aaj kaisi viral video banani hai? Horror story, funny Noob vs Pro, ya phone ki photo/video upload karni hai? Mic dabake bol bhi sakte ho!',
      model: 'hunter-free-assistant',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      recogRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const persona = CHAT_PERSONAS.find((p) => p.id === personaId) || CHAT_PERSONAS[0];

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*•#`]/g, '').replace(/\n+/g, '. ');
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'hi-IN';
    utter.rate = 1.05;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const sendMessageText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;
    setError(null);
    setInput('');

    const userMsg: LocalChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);

    if (chatMode === 'free') {
      const { reply, suggestedAction } = generateFreeChatbotReply(trimmed, nextHistory.length);
      const assistantMsg: LocalChatMessage = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        text: reply,
        model: 'hunter-free-assistant',
        suggestedAction,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      return;
    }

    setIsSending(true);
    try {
      const res = await studioApi.chat({
        model,
        systemInstruction: persona.system,
        messages: nextHistory
          .filter((m) => !m.error)
          .slice(-20)
          .map((m) => ({ role: m.role, text: m.text })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.text,
          model: res.model,
          thoughtSummary: res.thoughtSummary,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Chat request failed.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageText(input);
  };

  const toggleVoiceMic = () => {
    if (isListening) {
      recogRef.current?.stop();
      setIsListening(false);
      return;
    }
    setError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setError('Free voice input requires Chrome on Android or Desktop.');
      return;
    }
    const recog = new SR();
    recog.lang = 'en-IN';
    recog.continuous = false;
    recog.interimResults = false;
    recog.onresult = (event) => {
      const transcript = event.results[event.results.length - 1]?.[0]?.transcript || '';
      if (transcript.trim()) {
        void sendMessageText(transcript.trim());
      }
    };
    recog.onerror = () => {
      setIsListening(false);
      setError('Mic permission denied or nothing heard.');
    };
    recog.onend = () => setIsListening(false);
    recogRef.current = recog;
    setIsListening(true);
    recog.start();
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await studioApi.uploadMedia({
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        dataUrl,
      });
      onAttachUploadToProject(res.asset);
      const userMsg: LocalChatMessage = {
        id: `u_file_${Date.now()}`,
        role: 'user',
        text: `Uploaded ${res.asset.kind}: ${res.asset.name}`,
        attachment: res.asset,
        timestamp: new Date().toISOString(),
      };
      const botMsg: LocalChatMessage = {
        id: `a_file_${Date.now() + 1}`,
        role: 'assistant',
        text:
          res.asset.kind === 'audio'
            ? `Mast! "${res.asset.name}" ko background music me attach kar diya hai. Ab CapCut Editor khol kar volume aur subtitles set karo!`
            : `Upload ho gaya! "${res.asset.name}" aapke project media gallery me save ho gaya hai. Ise Characters ya CapCut Editor me kisi bhi scene par laga sakte ho.`,
        model: 'hunter-free-assistant',
        suggestedAction: res.asset.kind === 'audio' ? 'open_editor' : 'add_character',
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg, botMsg]);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setIsUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleActionClick = (action: SuggestedAction) => {
    if (action === 'create_horror') {
      onQuickCreate(
        'Raat ke 12 baje noob ek haunted school mein ghusta hai aur ek mysterious shadow monster dikhta hai!',
        'Roblox Horror Stories'
      );
    } else if (action === 'create_funny') {
      onQuickCreate(
        'Noob vs Pro arena challenge jisme noob apni funny galti se Pro ko hara deta hai!',
        'Roblox Funny Videos'
      );
    } else if (action === 'open_editor') {
      onOpenEditor();
    } else if (action === 'add_character') {
      onOpenCharacters();
    }
  };

  const quickChips = [
    'Mujhe horror idea do',
    'Funny Noob vs Pro video',
    'CapCut subtitle kaise lagaye?',
    'Phone me app kaise install kare?',
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 flex flex-col h-[calc(100vh-3.5rem)] gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3 shrink-0">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            Hunter AI Assistant
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            {chatMode === 'free'
              ? '100% Free Hinglish chatbot · Voice mic · Upload photo, video & audio directly'
              : 'Optional Gemini Cloud Chat (uses GEMINI_API_KEY)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#050e1f] border border-white/10">
            <button
              type="button"
              onClick={() => setChatMode('free')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                chatMode === 'free' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Free (No API)
            </button>
            <button
              type="button"
              onClick={() => setChatMode('cloud')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                chatMode === 'cloud' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Cloud Gemini
            </button>
          </div>

          {chatMode === 'cloud' && (
            <>
              <select
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value)}
                className="rounded-lg bg-[#08142a] border border-white/15 px-2.5 py-1.5 text-xs text-white"
              >
                {CHAT_PERSONAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as ChatModelId)}
                className="rounded-lg bg-[#08142a] border border-white/15 px-2.5 py-1.5 text-xs text-white"
              >
                {CHAT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {isSpeaking && (
            <button
              type="button"
              aria-label="Stop speaking"
              onClick={stopSpeaking}
              className="p-2 rounded-lg border border-sky-400/50 bg-sky-500/20 text-sky-200"
            >
              <VolumeX className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            aria-label="Clear chat"
            onClick={() =>
              setMessages([
                {
                  id: 'reset',
                  role: 'assistant',
                  text: 'Chat clear ho gaya! Batao ab kaunsa viral video idea banayein?',
                  model: chatMode === 'free' ? 'hunter-free-assistant' : model,
                  timestamp: new Date().toISOString(),
                },
              ])
            }
            className="p-2 rounded-lg border border-white/15 text-zinc-400 hover:text-white"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {/* Scrollable Thread */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-surface rounded-xl p-4 space-y-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                m.role === 'user'
                  ? 'bg-gradient-to-r from-blue-600/85 to-sky-600/85 text-white'
                  : 'bg-[#0b1a36] border border-white/10 text-zinc-100'
              }`}
            >
              {m.thoughtSummary && (
                <div className="text-[11px] text-cyan-300 border-b border-white/10 pb-1.5 mb-1">
                  Reasoning: {m.thoughtSummary}
                </div>
              )}

              {m.attachment && (
                <div className="rounded-lg overflow-hidden border border-white/20 bg-black/40">
                  {m.attachment.kind === 'image' && (
                    <img
                      src={m.attachment.url}
                      alt={m.attachment.name}
                      className="max-h-48 w-auto object-contain"
                    />
                  )}
                  {m.attachment.kind === 'video' && (
                    <video
                      src={m.attachment.url}
                      controls
                      className="max-h-48 w-full"
                    />
                  )}
                  {m.attachment.kind === 'audio' && (
                    <audio src={m.attachment.url} controls className="w-full p-2" />
                  )}
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-zinc-200 border-t border-white/10">
                    {m.attachment.kind === 'image' && <ImageIcon className="w-3 h-3 text-sky-300" />}
                    {m.attachment.kind === 'video' && <Video className="w-3 h-3 text-cyan-300" />}
                    {m.attachment.kind === 'audio' && <Music className="w-3 h-3 text-emerald-300" />}
                    <span className="truncate">{m.attachment.name}</span>
                  </div>
                </div>
              )}

              <div className="whitespace-pre-wrap">{m.text}</div>

              {m.role === 'assistant' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => speakText(m.text)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/15 text-[11px] text-zinc-300 hover:text-white hover:bg-white/5"
                  >
                    <Volume2 className="w-3 h-3 text-sky-400" />
                    Listen
                  </button>

                  {m.suggestedAction === 'create_horror' && (
                    <button
                      type="button"
                      onClick={() => handleActionClick('create_horror')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600/80 hover:bg-rose-500 text-[11px] font-semibold text-white"
                    >
                      <Wand2 className="w-3 h-3" />
                      Create Horror Video
                    </button>
                  )}
                  {m.suggestedAction === 'create_funny' && (
                    <button
                      type="button"
                      onClick={() => handleActionClick('create_funny')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/85 hover:bg-amber-400 text-[11px] font-semibold text-black"
                    >
                      <Wand2 className="w-3 h-3" />
                      Create Funny Video
                    </button>
                  )}
                  {m.suggestedAction === 'open_editor' && (
                    <button
                      type="button"
                      onClick={() => handleActionClick('open_editor')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-sky-500 text-[11px] font-semibold text-white"
                    >
                      <Film className="w-3 h-3" />
                      Open CapCut Editor
                    </button>
                  )}
                  {m.suggestedAction === 'add_character' && (
                    <button
                      type="button"
                      onClick={() => handleActionClick('add_character')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-[11px] font-semibold text-white"
                    >
                      <UserPlus className="w-3 h-3" />
                      Characters & Upload
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {isSending && (
          <div className="flex justify-start">
            <div className="rounded-xl px-4 py-3 bg-[#0b1a36] border border-white/10 text-xs text-zinc-400 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
              Thinking with {model}...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Idea Prompts */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 shrink-0">
        {quickChips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => void sendMessageText(chip)}
            className="px-3 py-1.5 rounded-lg border border-white/10 bg-[#08142a] hover:border-sky-400/50 text-xs text-zinc-300 hover:text-white whitespace-nowrap shrink-0 transition-colors"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Composer with Upload + Free Voice Mic */}
      <form onSubmit={handleSend} className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={isUploading}
          aria-label="Upload photo, video, or audio"
          onClick={() => fileRef.current?.click()}
          className="p-3 rounded-xl border border-cyan-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 shrink-0 disabled:opacity-50"
        >
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*,audio/*"
          className="hidden"
          onChange={handleUploadAttachment}
        />

        <button
          type="button"
          aria-label="Voice mic input"
          onClick={toggleVoiceMic}
          className={`p-3 rounded-xl border shrink-0 transition-colors ${
            isListening
              ? 'border-rose-500 bg-rose-500/25 text-rose-200'
              : 'border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Idea likho ya mic dabake bolo..."
          className="flex-1 min-w-0 rounded-xl bg-[#08142a] border border-white/15 px-3.5 py-3 text-sm text-white focus:outline-none focus:border-sky-400/60"
        />

        <button
          type="submit"
          disabled={isSending || !input.trim()}
          className="btn-shimmer inline-flex items-center gap-1.5 px-4 sm:px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-sm font-semibold text-white glow-primary disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
