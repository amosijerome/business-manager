import { useEffect, useRef, useState } from 'react';
import { X, Send, Bot, User, Sparkles, TrendingUp, Package, DollarSign, FileText, Minimize2, Maximize2, RotateCcw } from 'lucide-react';
import { isAxiosError } from 'axios';
import api from '../services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const QUICK_ACTIONS = [
  { label: 'Sales Analysis', icon: TrendingUp, message: 'How are my sales doing this month? Give me the actual numbers and tell me if I am on track.', color: 'text-blue-600 bg-blue-50 border-blue-200' },
  { label: 'Inventory Check', icon: Package, message: 'Which products am I about to run out of? Tell me exactly what to reorder today and how many units.', color: 'text-green-600 bg-green-50 border-green-200' },
  { label: 'Profit & Loss', icon: DollarSign, message: 'What is my profit right now and what are the top 3 things I should do to increase it this month?', color: 'text-purple-600 bg-purple-50 border-purple-200' },
  { label: 'Collect Payments', icon: FileText, message: 'Who owes me money and how do I collect it fast? Give me a step by step plan.', color: 'text-orange-600 bg-orange-50 border-orange-200' },
];

const TOPIC_SUGGESTIONS = [
  'How do I price my products for maximum profit?',
  'What is the best way to market my business on social media?',
  'How do I manage my employees effectively?',
  'How do I get a business loan?',
  'What are the current VAT rules in Kenya?',
  'How do I grow my customer base fast?',
  'How do I reduce my business expenses?',
  'What is the best inventory management strategy?',
];

// Renders AI response text with basic markdown-like formatting
function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n');

  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        // Bold headers with **text**
        if (line.startsWith('## ') || line.startsWith('# ')) {
          const text = line.replace(/^#{1,2} /, '');
          return <p key={i} className="font-bold text-gray-900 text-base mt-2">{text}</p>;
        }
        // Bullet points
        if (line.startsWith('- ') || line.startsWith('• ')) {
          const text = line.replace(/^[-•] /, '');
          return (
            <div key={i} className="flex items-start gap-2">
              <span className="text-indigo-500 mt-1 flex-shrink-0">•</span>
              <span className="text-gray-700" dangerouslySetInnerHTML={{ __html: formatInline(text) }} />
            </div>
          );
        }
        // Numbered list
        if (/^\d+\. /.test(line)) {
          const num = line.match(/^(\d+)\. /)?.[1];
          const text = line.replace(/^\d+\. /, '');
          return (
            <div key={i} className="flex items-start gap-2">
              <span className="text-indigo-600 font-bold flex-shrink-0 w-5 text-right">{num}.</span>
              <span className="text-gray-700" dangerouslySetInnerHTML={{ __html: formatInline(text) }} />
            </div>
          );
        }
        // Bold label lines (e.g. **Sales:** value)
        if (line.startsWith('**') && line.includes(':**')) {
          return <p key={i} className="text-gray-700" dangerouslySetInnerHTML={{ __html: formatInline(line) }} />;
        }
        // Empty line = spacer
        if (line.trim() === '') return <div key={i} className="h-1" />;
        // Regular paragraph
        return <p key={i} className="text-gray-700" dangerouslySetInnerHTML={{ __html: formatInline(line) }} />;
      })}
    </div>
  );
}

function formatInline(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong class="text-gray-900 font-semibold">$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code class="bg-gray-100 text-indigo-700 px-1 rounded text-xs font-mono">$1</code>');
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AIAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 150);
  }, [isOpen]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    const userMsg: Message = { id: `${Date.now()}-u`, role: 'user', content: trimmed, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const { data } = await api.post<{ data: { reply?: string; message?: string } }>('/ai/chat', {
        message: trimmed,
        context: {},
      });
      const reply = data?.data?.reply || data?.data?.message || 'No response received.';
      setMessages(prev => [...prev, { id: `${Date.now()}-a`, role: 'assistant', content: reply, timestamp: new Date() }]);
    } catch (err) {
      const detail = isAxiosError<{ message?: string }>(err) ? err.response?.data?.message : undefined;
      setMessages(prev => [...prev, {
        id: `${Date.now()}-e`, role: 'assistant',
        content: detail || 'Sorry, the AI assistant is unavailable right now. Please try again.',
        timestamp: new Date(),
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const panelWidth = isExpanded ? 560 : 400;
  const panelHeight = isExpanded ? 680 : 560;

  return (
    <>
      {/* Floating button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-200"
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-sm font-semibold">AI Assistant</span>
        </button>
      )}

      {/* Chat Panel */}
      {isOpen && (
        <div
          className="fixed bottom-6 right-6 z-50 flex flex-col rounded-2xl shadow-2xl bg-white border border-gray-200 overflow-hidden transition-all duration-200"
          style={{ width: panelWidth, height: panelHeight }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 flex-shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div>
                <p className="font-semibold text-white text-sm">BMOS AI Assistant</p>
                <div className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  <p className="text-indigo-200 text-xs">Powered by Llama AI</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => { setMessages([]); setInput(''); }} title="Clear chat"
                className="p-1.5 rounded-lg text-indigo-200 hover:bg-white/20 hover:text-white transition">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setIsExpanded(!isExpanded)} title={isExpanded ? 'Minimize' : 'Expand'}
                className="p-1.5 rounded-lg text-indigo-200 hover:bg-white/20 hover:text-white transition">
                {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => setIsOpen(false)} title="Close"
                className="p-1.5 rounded-lg text-indigo-200 hover:bg-white/20 hover:text-white transition">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">

            {/* Welcome + Quick Actions */}
            {messages.length === 0 && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5 text-white" />
                  </div>
                  <div className="bg-white rounded-2xl rounded-tl-sm border border-gray-200 shadow-sm px-4 py-3 max-w-sm">
                    <p className="text-sm text-gray-800 font-semibold">👋 Hello! I'm your BMOS AI Business Advisor.</p>
                    <p className="text-sm text-gray-600 mt-1">I know your business data AND I'm trained on real market experience. Ask me anything:</p>
                    <div className="mt-2 space-y-1">
                      {['📊 Your sales, inventory & finances', '💰 Pricing, profit & cost cutting', '📣 Marketing & growing customers', '🏦 Loans, tax, VAT & compliance', '👥 HR, payroll & staff management', '🌍 Market trends & competitor tips'].map((t, i) => (
                        <p key={i} className="text-xs text-gray-500">{t}</p>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 ml-1">Quick Actions</p>
                  <div className="grid grid-cols-2 gap-2">
                    {QUICK_ACTIONS.map(action => (
                      <button
                        key={action.label}
                        onClick={() => void sendMessage(action.message)}
                        className={`flex items-center gap-2 p-3 rounded-xl border text-left hover:shadow-sm transition-all ${action.color}`}
                      >
                        <action.icon className="w-4 h-4 flex-shrink-0" />
                        <span className="text-xs font-semibold leading-tight">{action.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 ml-1">Ask Me Anything</p>
                  <div className="space-y-1.5">
                    {TOPIC_SUGGESTIONS.map((topic, i) => (
                      <button key={i} onClick={() => void sendMessage(topic)}
                        className="w-full text-left text-xs text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 px-3 py-2 rounded-lg border border-gray-100 hover:border-indigo-200 transition">
                        💬 {topic}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Message bubbles */}
            {messages.map(msg => (
              <div key={msg.id} className={`flex items-start gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                {/* Avatar */}
                <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                  msg.role === 'user'
                    ? 'bg-indigo-600'
                    : 'bg-gradient-to-br from-indigo-500 to-purple-500'
                }`}>
                  {msg.role === 'user'
                    ? <User className="w-3.5 h-3.5 text-white" />
                    : <Bot className="w-3.5 h-3.5 text-white" />
                  }
                </div>

                <div className={`flex flex-col max-w-[82%] ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  {msg.role === 'user' ? (
                    <div className="bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-relaxed">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm shadow-sm px-4 py-3 w-full">
                      <FormattedMessage content={msg.content} />
                    </div>
                  )}
                  <span className="text-xs text-gray-400 mt-1 px-1">{formatTime(msg.timestamp)}</span>
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {isTyping && (
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm shadow-sm px-4 py-3">
                  <div className="flex gap-1 items-center h-4">
                    {[0, 150, 300].map(delay => (
                      <span key={delay} className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce"
                        style={{ animationDelay: `${delay}ms` }} />
                    ))}
                    <span className="text-xs text-gray-400 ml-1">AI is thinking...</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 bg-white px-3 py-3 flex-shrink-0">
            {messages.length > 0 && (
              <div className="flex gap-1.5 mb-2 overflow-x-auto pb-1">
                {QUICK_ACTIONS.map(action => (
                  <button key={action.label} onClick={() => void sendMessage(action.message)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 hover:bg-indigo-50 hover:text-indigo-600 text-gray-600 text-xs font-medium flex-shrink-0 transition border border-transparent hover:border-indigo-200">
                    <action.icon className="w-3 h-3" />
                    {action.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about your business… (Enter to send)"
                disabled={isTyping}
                rows={1}
                className="flex-1 resize-none rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 disabled:opacity-60 max-h-24 overflow-y-auto"
                style={{ minHeight: '40px' }}
              />
              <button
                onClick={() => void sendMessage(input)}
                disabled={!input.trim() || isTyping}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition flex-shrink-0 shadow-sm"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1.5 text-center">Shift+Enter for new line · Enter to send</p>
          </div>
        </div>
      )}
    </>
  );
}
