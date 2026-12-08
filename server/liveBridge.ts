import type { Server as HttpServer, IncomingMessage } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import { getLiveAiClient } from './aiClient.ts';
import { verifyFirebaseToken } from './authMiddleware.ts';
import {
  MEMORY_CATEGORIES,
  SAM_ACTIONS,
  VOICE_NAMES,
  WORKSPACE_TABS,
  type VoiceName,
} from '../src/shared/schemas.ts';

interface LiveConfigMessage {
  type: 'config';
  voiceName?: string;
  systemInstruction?: string;
}

interface LiveAudioMessage {
  type: 'audio';
  data: string;
}

interface LiveVideoMessage {
  type: 'video';
  data: string;
}

interface LiveTextMessage {
  type: 'text';
  text: string;
}

type ClientLiveMessage =
  | LiveConfigMessage
  | LiveAudioMessage
  | LiveVideoMessage
  | LiveTextMessage;

const LIVE_TOOLS: FunctionDeclaration[] = [
  {
    name: 'perform_action',
    description:
      'Trigger an animated character gesture and facial expression on SAM NEXUS while speaking.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        expression: {
          type: Type.STRING,
          enum: [...SAM_ACTIONS],
          description: 'Expressive character animation to display.',
        },
        note: {
          type: Type.STRING,
          description: 'Short label describing the action, e.g. Waving hello or Inspecting camera.',
        },
      },
      required: ['expression'],
    },
  },
  {
    name: 'navigate_workspace',
    description: 'Open a specific SAM NEXUS workspace module when the user asks for it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tab: {
          type: Type.STRING,
          enum: [...WORKSPACE_TABS],
        },
      },
      required: ['tab'],
    },
  },
  {
    name: 'save_memory',
    description:
      'Save an important user preference, project detail, fact, or constraint into the user Memory Vault.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [...MEMORY_CATEGORIES],
        },
        content: {
          type: Type.STRING,
        },
      },
      required: ['category', 'content'],
    },
  },
];

export function attachLiveBridge(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (req: IncomingMessage, socket, head) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (url.pathname !== '/ws/live') {
      return;
    }

    const token = url.searchParams.get('token');
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const user = await verifyFirebaseToken(token);
      if (!user.emailVerified) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<ReturnType<typeof getLiveAiClient>['live']['connect']>> | null = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as ClientLiveMessage;

        if (msg.type === 'config' && !session) {
          const liveAi = getLiveAiClient();

          const requestedVoice = msg.voiceName as VoiceName | undefined;
          const voiceName: VoiceName =
            requestedVoice && VOICE_NAMES.includes(requestedVoice) ? requestedVoice : 'Zephyr';

          const actionInstructions = [
            msg.systemInstruction?.slice(0, 5000) ||
              'You are SAM NEXUS by ROBOCORE EINSTEIN. Speak clearly, energetically, and naturally like a sharp human collaborator.',
            'You can see the user via live video frames whenever their camera or screen share is enabled.',
            'You are embodied as an animated humanoid robot with moving arms and hands. Call perform_action frequently on every turn so your robot avatar waves, nods, thinks with hand-to-chin, presents, or celebrates dynamically while speaking.',
            'Use navigate_workspace if the user asks to switch views, and save_memory if they ask you to remember something.',
          ].join('\n');

          session = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: LIVE_TOOLS }],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction: actionInstructions,
            },
            callbacks: {
              onopen: () => {
                sendSafe({ type: 'ready' });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendSafe({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendSafe({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: 'audio', data: part.inlineData.data });
                  }
                }
                for (const call of message.toolCall?.functionCalls ?? []) {
                  sendSafe({
                    type: 'action',
                    name: call.name,
                    args: call.args ?? {},
                  });
                  session?.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: { ok: true, executed: call.name },
                      },
                    ],
                  });
                }
                if (content?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendSafe({ type: 'turnComplete' });
                }
              },
              onerror: (err) => {
                sendSafe({
                  type: 'error',
                  message: err instanceof Error ? err.message : 'Live voice & video session error.',
                });
              },
              onclose: () => {
                if (!isClosing) {
                  sendSafe({ type: 'closed' });
                }
              },
            },
          });
        } else if (msg.type === 'audio' && session) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && session) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && session) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch (err) {
        sendSafe({
          type: 'error',
          message: err instanceof Error ? err.message : 'Failed to process live media stream.',
        });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore close race
        }
        session = null;
      }
    });
  });

  return wss;
}
