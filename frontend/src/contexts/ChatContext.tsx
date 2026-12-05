import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Message, Conversation, Model } from '@/types';
import { chatService, getApiUrl } from '@/services/api';
import { DEMO_MODE, demoStreamChat } from '@/services/demoMode';
import { toast } from 'sonner';
import { useT } from '@/i18n';

interface ChatContextType {
  conversations: Conversation[];
  currentConversation: Conversation | null;
  messages: Message[];
  isLoading: boolean;
  /** True while an assistant reply is being streamed via SSE. */
  isStreaming: boolean;
  selectedModel: string;
  availableModels: Model[];
  /** Models currently being pulled server-side (first boot auto-pull). */
  pulling: Record<string, { status: string; completed?: number; total?: number }>;
  loadConversations: () => Promise<void>;
  loadConversation: (id: string) => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  /** Re-runs the last user prompt (drops the previous assistant reply). */
  regenerate: () => Promise<void>;
  /** Aborts the in-flight stream; partial content is kept. */
  stop: () => void;
  createConversation: () => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  setSelectedModel: (model: string) => void;
  loadModels: () => Promise<void>;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

/** One Ollama NDJSON chunk forwarded by the router as an SSE frame. */
interface StreamChunk {
  message?: { content?: string };
  done?: boolean;
  error?: string;
}

/** Batch streamed deltas into one state update every `FLUSH_MS`. */
const FLUSH_MS = 50;

export function ChatProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversation, setCurrentConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [selectedModel, setSelectedModel] = useState('llama3.2');
  const [availableModels, setAvailableModels] = useState<Model[]>([]);
  const [pulling, setPulling] = useState<Record<string, { status: string; completed?: number; total?: number }>>({});

  const abortRef = useRef<AbortController | null>(null);
  const isStreamingRef = useRef(false);

  const loadModels = async () => {
    try {
      const response = await chatService.getModels();
      // Backend envelope: { success, data: { models } } — the old
      // response.data.models read undefined and crashed the page.
      const models = response.data?.data?.models ?? response.data?.models ?? [];
      setAvailableModels(models);
      setPulling(response.data?.data?.pulling ?? {});
      // Auto-select an installed model when the saved/default one is missing
      // on this Ollama host (default 'llama3.2' need not exist) — otherwise
      // every send fails server-side with CHAT_FAILED.
      if (models.length > 0) {
        setSelectedModel(prev => (models.some(m => m.id === prev) ? prev : models[0].id));
      }
    } catch {
      toast.error(t('chat.loadModelsFailed'));
    }
  };

  // Poll while a model pull is running so the chat notices when it lands.
  const pullingCount = Object.keys(pulling).length;
  useEffect(() => {
    if (pullingCount === 0) return;
    const timer = setInterval(loadModels, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pullingCount]);

  const loadConversations = async () => {
    try {
      const response = await chatService.getConversations();
      setConversations(response.data?.data?.conversations ?? response.data?.conversations ?? []);
    } catch {
      toast.error(t('chat.loadConversationsFailed'));
    }
  };

  const loadConversation = async (id: string) => {
    try {
      const response = await chatService.getConversation(id);
      const conversation = response.data?.data?.conversation ?? response.data?.conversation;
      setCurrentConversation(conversation);
      const persisted = conversation.messages as Array<
        Omit<Message, 'timestamp'> & { createdAt: string }
      >;
      setMessages(persisted.map(m => ({
        ...m,
        timestamp: new Date(m.createdAt)
      })));
    } catch {
      toast.error(t('chat.loadConversationFailed'));
    }
  };

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const buildAuthHeaders = (): Record<string, string> => {
    try {
      const tokens = localStorage.getItem('tokens');
      if (tokens) {
        const { accessToken } = JSON.parse(tokens);
        return { Authorization: `Bearer ${accessToken}` };
      }
    } catch {
      /* fall through without auth header */
    }
    return {};
  };

  /**
   * POST /api/v1/chat with stream:true and parse the SSE response.
   * Frames look like `data: {"message":{"content":"delta"},"done":false}\n\n`,
   * terminated by `data: [DONE]`.
   * Resolves to 'ok' on completion, 'aborted' when stopped via stop(),
   * and throws on real errors (caller falls back to non-streaming).
   */
  const streamChat = async (
    history: Array<{ role: string; content: string }>,
    assistantId: string
  ): Promise<'ok' | 'aborted'> => {
    const controller = new AbortController();
    abortRef.current = controller;

    let pendingDelta = '';
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const flush = () => {
      flushTimer = null;
      if (!pendingDelta) return;
      const delta = pendingDelta;
      pendingDelta = '';
      setMessages(prev =>
        prev.map(m => (m.id === assistantId ? { ...m, content: m.content + delta } : m))
      );
    };

    const queueDelta = (delta: string) => {
      pendingDelta += delta;
      if (flushTimer === null) {
        flushTimer = setTimeout(flush, FLUSH_MS);
      }
    };

    if (DEMO_MODE) {
      setIsStreaming(true);
      await new Promise<void>((resolve) => {
        demoStreamChat(
          { model: 'demo-assistant', messages: history },
          (data) => {
            if (!data.done) queueDelta(data.message?.content || '');
          },
          () => {
            if (flushTimer) { clearTimeout(flushTimer); }
            flush();
            abortRef.current = null;
            setIsStreaming(false);
            resolve();
          }
        );
      });
      return 'ok';
    }

    try {
      const response = await fetch(`${getApiUrl()}/chat`, {
        method: 'POST',
        headers: { ...buildAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: selectedModel, messages: history, stream: true }),
        signal: controller.signal
      });

      if (!response.ok || !response.body) {
        throw new Error(`Streaming request failed with status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let finished = false;

      while (!finished) {
        const { value, done: readerDone } = await reader.read();
        if (readerDone) break;
        sseBuffer += decoder.decode(value, { stream: true });

        // SSE frames are separated by a blank line (handle \n\n and \r\n\r\n).
        const frames = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = frames.pop() ?? '';

        for (const frame of frames) {
          for (const line of frame.split(/\r?\n/)) {
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            if (payload === '[DONE]') {
              finished = true;
              break;
            }

            let chunk: StreamChunk;
            try {
              chunk = JSON.parse(payload) as StreamChunk;
            } catch {
              continue; // ignore malformed frames
            }

            if (typeof chunk.error === 'string' && chunk.error) {
              throw new Error(chunk.error);
            }
            if (typeof chunk.message?.content === 'string' && chunk.message.content) {
              queueDelta(chunk.message.content);
            }
            if (chunk.done === true) {
              finished = true;
              break;
            }
          }
          if (finished) break;
        }
      }

      flush();
      return 'ok';
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      if (isAbort) return 'aborted';
      throw error;
    } finally {
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flush();
      }
      abortRef.current = null;
    }
  };

  /**
   * Shared turn runner: streams the assistant reply (SSE) with a graceful
   * fallback to the non-streaming endpoint. Used by sendMessage + regenerate.
   */
  const executeTurn = async (
    history: Array<{ role: string; content: string }>,
    assistantId: string,
    conversationId: string | undefined,
    fallbackContent: string
  ) => {
    setIsLoading(true);
    isStreamingRef.current = true;
    setIsStreaming(true);

    let streamed = false;
    try {
      const result = await streamChat(history, assistantId);
      streamed = true;
      if (result === 'aborted') {
        // User pressed Stop — keep the partial content.
        toast.info(t('chat.streamingStopped'));
      }
    } catch {
      // Fall back to the plain (non-streaming) POST.
      try {
        const response = await chatService.sendMessage(fallbackContent, selectedModel, conversationId);
        const msg = response.data?.data?.message ?? response.data?.message;
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? { ...m, content: msg.content, metadata: msg.metadata }
              : m
          )
        );
        streamed = true;
      } catch (error) {
        // Point at the fix when the backend says no model can serve the chat.
        const e = error as { response?: { data?: { error?: { message?: string } } } };
        const msg = e?.response?.data?.error?.message || '';
        toast.error(/model.*not found|no model|no models/i.test(msg) ? t('chat.noModelError') : t('chat.sendFailed'));
        // Remove the empty assistant placeholder on total failure.
        setMessages(prev => prev.filter(m => m.id !== assistantId));
      }
    } finally {
      isStreamingRef.current = false;
      setIsStreaming(false);
      setIsLoading(false);
      // Keep persistence behavior unchanged: refresh the sidebar when this
      // message may have created a new conversation server-side.
      if (streamed && !conversationId) {
        await loadConversations();
      }
    }
  };

  const sendMessage = async (content: string) => {
    if (!content.trim()) return;
    if (isStreamingRef.current) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date()
    };

    const assistantId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date()
    };

    const conversationId = currentConversation?.id;
    const history = [...messages, userMessage]
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role as string, content: m.content }));

    setMessages(prev => [...prev, userMessage, assistantMessage]);
    await executeTurn(history, assistantId, conversationId, content);
  };

  /** Drop the trailing assistant reply and re-run the last user prompt. */
  const regenerate = async () => {
    if (isStreamingRef.current) return;

    let lastAssistantIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') {
        lastAssistantIdx = i;
        break;
      }
    }
    // Need at least one user message before the assistant reply.
    if (lastAssistantIdx < 1) return;
    const lastUser = messages[lastAssistantIdx - 1];
    if (lastUser.role !== 'user' || !lastUser.content.trim()) return;

    const baseMessages = messages.slice(0, lastAssistantIdx); // ends with the user prompt
    const assistantId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date()
    };

    const conversationId = currentConversation?.id;
    const history = baseMessages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role as string, content: m.content }));

    setMessages([...baseMessages, assistantMessage]);
    await executeTurn(history, assistantId, conversationId, lastUser.content);
  };

  const createConversation = async () => {
    try {
      const response = await chatService.createConversation();
      await loadConversations();
      setCurrentConversation(response.data?.data?.conversation ?? response.data?.conversation);
      setMessages([]);
    } catch {
      toast.error(t('chat.createConversationFailed'));
    }
  };

  const deleteConversation = async (id: string) => {
    try {
      await chatService.deleteConversation(id);
      await loadConversations();
      if (currentConversation?.id === id) {
        setCurrentConversation(null);
        setMessages([]);
      }
    } catch {
      toast.error(t('chat.deleteConversationFailed'));
    }
  };

  return (
    <ChatContext.Provider value={{
      conversations,
      currentConversation,
      messages,
      isLoading,
      isStreaming,
      selectedModel,
      availableModels,
      pulling,
      loadConversations,
      loadConversation,
      sendMessage,
      regenerate,
      stop,
      createConversation,
      deleteConversation,
      setSelectedModel,
      loadModels
    }}>
      {children}
    </ChatContext.Provider>
  );
}

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat must be used within ChatProvider');
  return context;
};
