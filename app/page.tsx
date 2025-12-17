'use client';

import { useEffect, useRef, useState } from 'react';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatResponse {
  answer_markdown: string;
  citations: { id: string; title: string; url: string; quoteOrSnippet?: string }[];
  debug?: any;
}

const defaultPrompt = 'ПДК бензол рабочая зона РФ';

type Mode = 'ru' | 'intl';

export default function Home() {
  const [input, setInput] = useState(defaultPrompt);
  const [mode, setMode] = useState<Mode>('ru');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const newMessage: ChatMessage = { role: 'user', content: input.trim() };
    setMessages((prev) => [...prev, newMessage]);
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input.trim(), mode, history: messages }),
      });

      if (!response.ok) {
        throw new Error('Ошибка ответа API');
      }

      const data: ChatResponse = await response.json();
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer_markdown },
      ]);
    } catch (error: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Ошибка: ${error.message}` },
      ]);
    } finally {
      setLoading(false);
      setInput('');
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <main className="main">
      <div className="card">
        <div className="header">
          <div>
            <h1 className="title">ToxScan AI</h1>
            <p className="subtitle">Токсикология, нормативы РФ и международные справки</p>
          </div>
          <div className="status">Режим: Next.js App Router • локальный чат</div>
        </div>

        <div className="chat" ref={chatRef}>
          {messages.length === 0 && (
            <div className="message">
              <strong>Как использовать</strong>
              <div>
                Введите вещество (рус/англ/CAS), выберите режим «Только РФ» или «РФ + International»,
                нажмите «Отправить». Тезисы и нормативы будут идти с ссылками на источники.
              </div>
            </div>
          )}
          {messages.map((msg, idx) => (
            <div key={idx} className={`message ${msg.role === 'assistant' ? 'assistant' : ''}`}>
              <strong>{msg.role === 'user' ? 'Вы' : 'ToxScan AI'}</strong>
              <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
            </div>
          ))}
        </div>

        <div className="form">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Например: ПДК бензол рабочая зона РФ"
          />
          <div className="controls">
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="ru">Только РФ</option>
              <option value="intl">РФ + International</option>
            </select>
            <button className="primary" onClick={sendMessage} disabled={loading}>
              {loading ? 'Идёт поиск…' : 'Отправить'}
            </button>
            <div className="status">Ctrl/Cmd + Enter для отправки</div>
          </div>
          <div className="footer-note">
            Данные извлекаются только из разрешённых источников. Без медицинских рекомендаций.
          </div>
        </div>
      </div>
    </main>
  );
}
