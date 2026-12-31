import { useState, useRef, useEffect } from 'react';
import { api } from '../api';

export function AIChat({ floating = true }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Hi! I am SMARTCARE Assistant. Ask me about appointments, doctors, blood tests, pharmacy, blood donation or emergencies.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, open]);

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');
    setBusy(true);
    try {
      const res = await api.post('/assistant/chat', { message: text, history: next.slice(-10) });
      setMessages((m) => [...m, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Sorry, I could not respond: ${err.message}` }]);
    } finally { setBusy(false); }
  };

  if (!floating) {
    return (
      <div className="card h-[70vh] flex flex-col">
        <div className="font-bold text-brand-dark mb-2">SMARTCARE AI Assistant</div>
        <div className="flex-1 overflow-y-auto space-y-3 mb-3 pr-1">
          {messages.map((m, i) => (
            <div key={i} className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'ml-auto bg-brand-blue text-white' : 'bg-slate-100 text-slate-800'}`}>
              {m.content}
            </div>
          ))}
          {busy && <div className="text-sm text-slate-400">Assistant is typing…</div>}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={send} className="flex gap-2">
          <input className="input flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about hospital services…" />
          <button className="btn-primary" disabled={busy}>Send</button>
        </form>
      </div>
    );
  }

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} aria-label="Open AI assistant"
          className="fixed bottom-24 right-5 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-brand-blue to-brand-teal text-white shadow-xl flex items-center justify-center text-2xl hover:scale-105 transition">
          ✦
        </button>
      )}
      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2rem)] max-w-sm h-[70vh] max-h-[600px] card shadow-2xl flex flex-col p-0 overflow-hidden">
          <div className="bg-gradient-to-r from-brand-blue to-brand-teal text-white px-4 py-3 flex items-center justify-between">
            <div>
              <div className="font-bold">SMARTCARE Assistant</div>
              <div className="text-xs opacity-80">AI guide • English · हिन्दी · ಕನ್ನಡ · తెలుగు</div>
            </div>
            <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-white/20" aria-label="Close">✕</button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-slate-50">
            {messages.map((m, i) => (
              <div key={i} className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'ml-auto bg-brand-blue text-white' : 'bg-white border border-slate-200 text-slate-800'}`}>
                {m.content}
              </div>
            ))}
            {busy && <div className="text-sm text-slate-400 px-1">Assistant is typing…</div>}
            <div ref={bottomRef} />
          </div>
          <form onSubmit={send} className="p-3 border-t border-slate-200 bg-white flex gap-2">
            <input className="input flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your question…" />
            <button className="btn-primary px-4" disabled={busy}>➤</button>
          </form>
        </div>
      )}
    </>
  );
}
