import { Response } from 'express';

/**
 * Demo mode (DEMO_MODE=true): lets a deployment serve a working-looking
 * chat without Ollama or any remote provider, so visitors can try the UI
 * on a fresh install before pulling a model. All answers are canned and
 * clearly marked as demo output; nothing is sent to a model.
 */
export const isDemoMode = (): boolean => process.env.DEMO_MODE === 'true';

export const DEMO_MODEL = {
  id: 'demo-assistant',
  name: 'demo-assistant',
  description: 'Built-in demo responder (DEMO_MODE) - no local model required',
  size: 0,
  parameters: '0B',
  quantization: 'none',
  family: 'demo',
  capabilities: { chat: true, code: false, reasoning: false, vision: false, embedding: false }
};

const demoAnswer = (messages: Array<{ role: string; content: string }>): string => {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const q = (lastUser?.content || '').trim();
  const preview = q.length > 120 ? `${q.slice(0, 120)}...` : q;
  return [
    `I'm running in demo mode, so this answer is generated locally without a model.`,
    preview ? `\n\nYou asked: "${preview}"` : '',
    `\n\nTo chat with a real model, pull one from the Models page (for example llama3.2:3b) or set OLLAMA_HOST to a running Ollama server, then turn DEMO_MODE off.`
  ].join('');
};

export const demoChatJson = (model: string, messages: Array<{ role: string; content: string }>) => ({
  model,
  created_at: new Date().toISOString(),
  message: { role: 'assistant', content: demoAnswer(messages) },
  done: true
});

/** Stream the canned answer word by word in Ollama SSE format. */
export const streamDemoChat = (
  res: Response,
  model: string,
  messages: Array<{ role: string; content: string }>
): void => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const words = demoAnswer(messages).split(/(\s+)/);
  let i = 0;
  const tick = () => {
    if (i >= words.length) {
      res.write(`data: ${JSON.stringify({ model, created_at: new Date().toISOString(), message: { role: 'assistant', content: '' }, done: true })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    res.write(`data: ${JSON.stringify({ model, created_at: new Date().toISOString(), message: { role: 'assistant', content: words[i] }, done: false })}\n\n`);
    i += 1;
    setTimeout(tick, 30);
  };
  tick();
};
