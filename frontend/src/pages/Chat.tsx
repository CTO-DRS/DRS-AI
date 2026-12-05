import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Send,
  Plus,
  Trash2,
  Bot,
  User,
  Square,
  Loader2,
  Copy,
  Check,
  Download,
  Mic,
  RefreshCw,
  Search, MessageSquare, Code2, FileText, Cpu, BarChart3, ChevronRight, Zap } from 'lucide-react';
import robotHero from '@/assets/robot-hero.webp';
import { FolderOpen, Image as ImageIcon, Play, Wrench, Globe, BookOpen, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Link } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useChat } from '@/contexts/ChatContext';
import { useT } from '@/i18n';
import { MarkdownMessage } from '@/components/chat/MarkdownMessage';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { voiceService } from '@/services/api';

export default function Chat() {
  const {
    conversations,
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
  } = useChat();

  const t = useT();
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showList, setShowList] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    loadConversations();
    loadModels();
  }, []);

  useEffect(() => {
    // Only autoscroll during a conversation; the empty hero should stay at the top.
    if (messages.length === 0) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-resize the textarea up to ~6 rows.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const handleSend = async () => {
    if (!input.trim()) return;
    const content = input;
    setInput('');
    await sendMessage(content);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopy = useCallback(async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error(t('chat.copyFailed'));
    }
  }, [t]);

  const handleExport = useCallback(() => {
    if (messages.length === 0) return;
    try {
      const lines = [
        `# DRS AI — ${t('chat.exportChat')}`,
        `_${format(new Date(), 'PPP p')}_`,
        '',
        ...messages.map((m) =>
          m.role === 'user' ? `**${'👤 User'}:**\n\n${m.content}\n` : `**🤖 Assistant:**\n\n${m.content}\n`
        ),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `drs-chat-${format(new Date(), 'yyyy-MM-dd-HHmm')}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t('chat.exportFailed'));
    }
  }, [messages, t]);

  /* ------------------------- Voice input (STT) ------------------------- */

  const stopRecording = useCallback(() => {
    try {
      mediaRecorderRef.current?.stop();
    } catch { /* already stopped */ }
    // Release the microphone immediately.
    mediaRecorderRef.current?.stream?.getTracks().forEach((track) => track.stop());
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      const audioChunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunks.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        try {
          const response = await voiceService.transcribe(audioBlob);
          const text: string = response.data?.text ?? response.data?.data?.text ?? '';
          if (text) {
            setInput((prev) => (prev ? `${prev} ${text}` : text));
          } else {
            toast.error(t('chat.transcribeFailed'));
          }
        } catch {
          toast.error(t('chat.transcribeFailed'));
        }
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      toast.error(t('chat.micDenied'));
    }
  }, [t]);

  useEffect(() => () => stopRecording(), [stopRecording]);

  const chips = [
    { label: t('chat.catCoding'), icon: Code2 },
    { label: t('chat.catProjects'), icon: FolderOpen },
    { label: t('chat.catWriting'), icon: FileText },
    { label: t('chat.catImages'), icon: ImageIcon },
    { label: t('chat.catVideo'), icon: Play },
    { label: t('chat.catTools'), icon: Wrench }
  ];
  const chatTools = [
    { label: t('chat.toolFiles'), icon: FolderOpen, to: '/files' },
    { label: t('chat.toolCode'), icon: Code2, to: '/agents' },
    { label: t('chat.toolWeb'), icon: Globe, to: '/knowledge' },
    { label: t('chat.toolKnowledge'), icon: BookOpen, to: '/knowledge' }
  ];
  const suggestions = [
    { text: t('chat.sugg1'), sub: t('chat.sugg1Sub'), icon: Cpu, chip: 'from-violet-500/30 to-fuchsia-500/20 text-violet-300' },
    { text: t('chat.sugg2'), sub: t('chat.sugg2Sub'), icon: Code2, chip: 'from-cyan-500/30 to-sky-500/20 text-cyan-300' },
    { text: t('chat.sugg3'), sub: t('chat.sugg3Sub'), icon: FileText, chip: 'from-fuchsia-500/30 to-violet-500/20 text-fuchsia-300' },
    { text: t('chat.sugg4'), sub: t('chat.sugg4Sub'), icon: BarChart3, chip: 'from-teal-500/30 to-cyan-500/20 text-teal-300' }
  ];
  const filteredConversations = conversations.filter((conv) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (conv.title || '').toLowerCase().includes(q);
  });
  // Regenerate is offered on the trailing assistant reply when idle.
  const lastMessage = messages[messages.length - 1];
  const canRegenerate = !isStreaming && !isLoading && lastMessage?.role === 'assistant' && !!lastMessage.content;

  return (
    <div className="relative flex h-[calc(100dvh-6.5rem)] md:h-[calc(100dvh-8rem)]">
      {showList && <div className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={() => setShowList(false)} aria-hidden="true" />}
      {/* Conversations Sidebar */}
      <div className={`${showList ? 'flex absolute inset-y-0 start-0 z-30 shadow-xl' : 'hidden'} md:flex md:static md:shadow-none w-64 max-w-[80vw] md:max-w-none border-e border-border bg-card flex-col`}>
        <div className="p-4 border-b border-border space-y-2">
          <Button onClick={createConversation} className="w-full">
            <Plus className="w-4 h-4 me-2" />
            {t('chat.newChat')}
          </Button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('chat.searchConversations')}
              className="h-9 ps-9 text-sm"
            />
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {filteredConversations.map((conv) => (
              <div
                key={conv.id}
                className="group flex items-center justify-between p-3 rounded-lg hover:bg-accent cursor-pointer"
                onClick={() => { loadConversation(conv.id); setShowList(false); }}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {conv.title || t('chat.newConversation')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(conv.updatedAt), 'MMM d, h:mm a')}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:opacity-0 md:group-hover:opacity-100 h-10 w-10 md:h-8 md:w-8"
                  title={t('common.delete')}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteConversation(conv.id);
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Model selector + export */}
        <div className="p-2 md:p-4 border-b border-border flex items-center justify-between gap-2">
          <Button variant="outline" size="icon" className="md:hidden shrink-0" aria-label={t('chat.newChat')} onClick={() => setShowList(true)}>
            <MessageSquare className="w-4 h-4" />
          </Button>
          <Select value={selectedModel} onValueChange={setSelectedModel}>
            <SelectTrigger className="w-full min-w-0 md:w-64">
              <SelectValue placeholder={t('chat.selectModel')} />
            </SelectTrigger>
            <SelectContent>
              {availableModels.map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  {model.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={messages.length === 0}
            title={t('chat.exportChat')}
            aria-label={t('chat.exportChat')}
          >
            <Download className="w-4 h-4 md:me-2" />
            <span className="hidden md:inline">{t('chat.exportChat')}</span>
          </Button>
        </div>

        {/* Messages */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 md:p-4 max-md:overflow-visible">
          <div className="space-y-4 max-w-3xl mx-auto">
            {messages.length === 0 && (
              <div className="relative text-center py-16 px-4 sm:px-8 overflow-hidden rounded-3xl">
                {availableModels.length === 0 && (
                  <div className="mb-6 mx-auto max-w-sm rounded-lg border border-border bg-card p-4 text-sm">
                    {Object.keys(pulling).length > 0 ? (
                      <div className="space-y-2 text-start">
                        <div className="flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span className="truncate">{t('chat.pullingModel')} {Object.keys(pulling)[0]}</span>
                        </div>
                        <Progress
                          value={(() => {
                            const p = Object.values(pulling)[0];
                            return p?.completed && p?.total ? Math.round((p.completed / p.total) * 100) : undefined;
                          })()}
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <p className="text-muted-foreground">{t('chat.noModelHint')}</p>
                        <Button variant="outline" size="sm" asChild>
                          <Link to="/models">{t('chat.goToModels')}</Link>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                {/* Signature "living core": spark in a gradient orb with
                    orbiting rings, over a soft aurora backdrop */}
                <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
                  <div className="absolute -top-24 start-1/4 w-72 h-72 rounded-full bg-violet-500/10 blur-3xl" style={{ animation: 'drs-aurora 14s ease-in-out infinite' }} />
                  <div className="absolute -bottom-24 end-1/4 w-72 h-72 rounded-full bg-cyan-400/10 blur-3xl" style={{ animation: 'drs-aurora 18s ease-in-out infinite reverse' }} />
                </div>
                <div className="relative flex flex-row items-center gap-4 sm:gap-8 mb-6 drs-fade-up" style={{ animationDelay: '0.05s' }}>
                  <img src={robotHero} alt="" className="w-32 h-32 sm:w-64 sm:h-64 shrink-0 object-contain mix-blend-screen" loading="eager" fetchPriority="high" style={{ animation: 'drs-float 7s ease-in-out infinite' }} />
                  <div className="text-start flex-1 min-w-0">
                    <h3 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-violet-300 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">
                      {t('chat.emptyWelcome')} 👋
                    </h3>
                    <p className="text-muted-foreground mt-2 max-w-md">
                      {t('chat.emptySubtitle2')}
                    </p>
                  </div>
                </div>
                {/* Category chips */}
                <div className="relative flex flex-wrap justify-center gap-2 mb-6 drs-fade-up" style={{ animationDelay: '0.15s' }}>
                  {chips.map((c, i) => (
                    <button
                      key={c.label}
                      onClick={() => setInput(suggestions[i % suggestions.length].text)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 ${i === 0 ? 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200' : 'border-violet-500/25 bg-violet-950/30 text-muted-foreground hover:border-violet-400/50 hover:text-foreground'}`}
                    >
                      <c.icon className="w-3.5 h-3.5" />
                      {c.label}
                    </button>
                  ))}
                </div>
                {/* Quick start */}
                <p className="relative w-full max-w-xl text-start text-sm font-semibold mb-2 flex items-center gap-1.5 drs-fade-up" style={{ animationDelay: '0.18s' }}>
                  <Zap className="w-4 h-4 text-violet-300" /> {t('chat.quickStart')}
                </p>
                <div className="relative grid grid-cols-2 gap-2.5 sm:gap-3 w-full max-w-xl drs-fade-up" style={{ animationDelay: '0.2s' }}>
                  {suggestions.map((s) => (
                    <button
                      key={s.text}
                      onClick={() => setInput(s.text)}
                      className="group flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 text-start px-3.5 py-3 sm:px-4 rounded-2xl border border-violet-500/25 bg-gradient-to-r from-violet-950/40 to-cyan-950/30 backdrop-blur-sm shadow-[inset_0_1px_0_0_rgba(139,92,246,0.18),0_0_20px_-12px_rgba(34,211,238,0.3)] hover:border-cyan-400/50 hover:-translate-y-0.5 transition-all duration-200"
                    >
                      <span className={`w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br ${s.chip} flex items-center justify-center`}>
                        <s.icon className="w-5 h-5" />
                      </span>
                      <span className="w-full sm:flex-1 min-w-0">
                        <span className="block text-[13px] sm:text-sm font-semibold leading-snug break-words">{s.text}</span>
                        <span className="block text-[11px] sm:text-xs text-muted-foreground truncate">{s.sub}</span>
                      </span>
                      <ChevronRight className="hidden sm:block w-4 h-4 text-muted-foreground group-hover:text-cyan-300 transition-colors rtl:rotate-180 shrink-0" />
                    </button>
                  ))}
                </div>
                {/* Smart tools strip */}
                <div className="relative mt-6 w-full max-w-xl rounded-2xl border border-violet-500/25 bg-violet-950/20 backdrop-blur-sm px-4 py-3 drs-fade-up" style={{ animationDelay: '0.28s' }}>
                  <p className="text-sm font-semibold mb-2.5 flex items-center justify-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-violet-300" /> {t('chat.toolsTitle')}
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {chatTools.map((tool) => (
                      <Link key={tool.label} to={tool.to} className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-violet-500/10 transition-colors">
                        <tool.icon className="w-5 h-5 text-cyan-300" />
                        <span className="text-[11px] text-muted-foreground text-center leading-tight">{tool.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
                <p className="relative mt-4 flex items-center gap-1.5 text-xs text-muted-foreground drs-fade-up" style={{ animationDelay: '0.3s' }}>
                  <Zap className="w-3.5 h-3.5 text-violet-300" />
                  {t('chat.poweredBy')}
                </p>
              </div>
            )}

            {messages.map((message, index) => {
              const isLast = index === messages.length - 1;
              const isWaiting = isLast && isStreaming && message.role === 'assistant' && !message.content;

              return (
                <div
                  key={message.id}
                  className={`group flex gap-4 ${
                    message.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                      message.role === 'user'
                        ? 'bg-gradient-to-br from-green-400 to-blue-500'
                        : 'bg-gradient-to-br from-blue-500 to-purple-600'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <User className="w-4 h-4 text-white" />
                    ) : (
                      <Bot className="w-4 h-4 text-white" />
                    )}
                  </div>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    {isWaiting ? (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {t('chat.thinking')}
                      </p>
                    ) : message.role === 'assistant' ? (
                      <MarkdownMessage content={message.content} />
                    ) : (
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    )}
                    <div className="flex items-center gap-3 mt-1">
                      {message.metadata && (
                        <p className="text-xs opacity-70">
                          {message.metadata.model} • {message.metadata.tokens} {t('chat.tokens')}
                        </p>
                      )}
                      {/* Copy button — visible on hover */}
                      {!isWaiting && message.content && (
                        <button
                          onClick={() => handleCopy(message.id, message.content)}
                          title={t('chat.copy')}
                          aria-label={t('chat.copy')}
                          className="opacity-0 group-hover:opacity-70 hover:!opacity-100 transition-opacity text-muted-foreground"
                        >
                          {copiedId === message.id ? (
                            <Check className="w-3.5 h-3.5 text-green-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {/* Regenerate — only on the trailing assistant reply */}
                      {!isWaiting && isLast && message.role === 'assistant' && canRegenerate && (
                        <button
                          onClick={regenerate}
                          title={t('chat.regenerate')}
                          aria-label={t('chat.regenerate')}
                          className="opacity-0 group-hover:opacity-70 hover:!opacity-100 transition-opacity text-muted-foreground"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input — multiline (Shift+Enter for newline, Enter to send) + voice */}
        <div className="p-2 md:p-4 border-t border-border max-md:sticky max-md:bottom-0 max-md:bg-background max-md:z-10">
          <div className="max-w-3xl mx-auto flex gap-2 items-end">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isRecording ? t('chat.recording') : t('chat.placeholder')}
              className="flex-1 min-h-[44px] max-h-40 resize-none"
              rows={1}
              disabled={isLoading}
            />
            <Button
              onClick={isRecording ? stopRecording : startRecording}
              variant={isRecording ? 'destructive' : 'outline'}
              title={isRecording ? t('chat.recording') : t('chat.voiceInput')}
              aria-label={isRecording ? t('chat.recording') : t('chat.voiceInput')}
              className={`h-11 w-11 shrink-0 ${isRecording ? 'animate-pulse' : ''}`}
              disabled={isLoading}
            >
              <Mic className="w-4 h-4" />
            </Button>
            {isStreaming ? (
              <Button
                onClick={stop}
                variant="destructive"
                title={t('chat.stop')}
                aria-label={t('chat.stop')}
                className="h-11 w-11 shrink-0"
              >
                <Square className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                title={t('chat.sendMessage')}
                aria-label={t('chat.sendMessage')}
                className="h-11 w-11 shrink-0"
              >
                <Send className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
