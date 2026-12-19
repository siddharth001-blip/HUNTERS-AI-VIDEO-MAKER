import type { Server } from 'http';
import { Modality, type LiveServerMessage } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { hasApiKey, liveAi, normalizeGeminiError } from './geminiClients';

interface LiveSessionHandle {
  sendRealtimeInput: (params: { audio?: { data: string; mimeType: string }; text?: string }) => void;
  close: () => void;
}

export function attachLiveWebSocketServer(server: Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const host = request.headers.host || 'localhost';
      const url = new URL(request.url || '/', `http://${host}`);
      if (url.pathname !== '/ws/live') return;

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, _req: unknown, url: URL) => {
    const mode = url.searchParams.get('mode') === 'transcribe' ? 'transcribe' : 'voice';

    if (!hasApiKey()) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          error: 'Gemini API key is missing. Configure GEMINI_API_KEY in Settings > Secrets.',
        })
      );
      clientWs.close();
      return;
    }

    let session: LiveSessionHandle | null = null;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      if (mode === 'transcribe') {
        const model = 'gemini-3.5-transcribe-live';
        safeSend({ type: 'status', status: 'connecting', model });

        session = (await liveAi.live.connect({
          model,
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          },
          callbacks: {
            onopen: () => {
              safeSend({ type: 'status', status: 'connected', model });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text) {
                safeSend({
                  type: 'interim_transcript',
                  text: content.interimInputTranscription.text,
                });
              }
              if (content?.inputTranscription?.text) {
                safeSend({
                  type: 'transcript',
                  text: content.inputTranscription.text,
                });
              }
            },
            onerror: (err: unknown) => {
              const norm = normalizeGeminiError(err, model);
              safeSend({ type: 'error', error: norm.error, hint: norm.hint });
            },
            onclose: () => {
              if (!closed) {
                closed = true;
                safeSend({ type: 'status', status: 'closed' });
              }
            },
          },
        })) as unknown as LiveSessionHandle;
      } else {
        const model = 'gemini-4-live';
        const voiceName = url.searchParams.get('voice') || 'Zephyr';
        safeSend({ type: 'status', status: 'connecting', model });

        session = (await liveAi.live.connect({
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction:
              'You are the live creative voice director for HUNTER ROBLOX AI. Brainstorm viral Roblox-style blocky 3D story ideas, horror twists, funny skits, Hindi/Hinglish/English dialogue hooks, character designs, and scene camera directions in crisp, energetic, conversational responses.',
          },
          callbacks: {
            onopen: () => {
              safeSend({ type: 'status', status: 'connected', model });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({ type: 'input_transcript', text: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend({ type: 'output_transcript', text: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({ type: 'audio', audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                safeSend({ type: 'interrupted' });
              }
              if (content?.turnComplete) {
                safeSend({ type: 'turn_complete' });
              }
            },
            onerror: (err: unknown) => {
              const norm = normalizeGeminiError(err, model);
              safeSend({ type: 'error', error: norm.error, hint: norm.hint });
            },
            onclose: () => {
              if (!closed) {
                closed = true;
                safeSend({ type: 'status', status: 'closed' });
              }
            },
          },
        })) as unknown as LiveSessionHandle;
      }
    } catch (err) {
      const norm = normalizeGeminiError(err, mode === 'transcribe' ? 'gemini-3.5-transcribe-live' : 'gemini-4-live');
      safeSend({ type: 'error', error: norm.error, hint: norm.hint });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (typeof msg.text === 'string' && msg.text.trim()) {
          session.sendRealtimeInput({ text: msg.text.trim() });
        }
      } catch {
        // ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore close error
      }
    });
  });
}
