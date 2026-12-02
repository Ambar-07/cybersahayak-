import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, AlertTriangle, Loader2, Mic, MicOff, Volume2, VolumeX, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useLanguage } from '@/context/LanguageContext';

// Strip markdown syntax so browser TTS reads natural speech instead of symbols
function stripMarkdown(md) {
  return (md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_~>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function ChatPage() {
  const { language, t } = useLanguage();
  const [messages, setMessages] = useState(() => [
    { role: 'assistant', content: t('chat_welcome'), isWelcome: true }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceSpeaker, setVoiceSpeaker] = useState('priya');
  const [speakingIdx, setSpeakingIdx] = useState(null);
  const [loadingAudioIdx, setLoadingAudioIdx] = useState(null);
  const [voiceError, setVoiceError] = useState('');

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const messagesRef = useRef(messages);
  const audioRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const audioCacheRef = useRef(new Map());

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.isWelcome ? { ...m, content: t('chat_welcome') } : m))
    );
  }, [language]);

  messagesRef.current = messages;
  const speechSupported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const browserTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const ttsSupported = true;
  
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Cleanup active mic/audio/object URLs when leaving the page
  useEffect(() => {
    return () => {
      try { recognitionRef.current?.abort(); } catch (_) {}
      try { ttsAbortRef.current?.abort(); } catch (_) {}
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      audioCacheRef.current.clear();
      if (browserTtsSupported) window.speechSynthesis.cancel();
    };
  }, [browserTtsSupported]);

  const stopSpeaking = () => {
    try { ttsAbortRef.current?.abort(); } catch (_) {}
    ttsAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (browserTtsSupported) window.speechSynthesis.cancel();
    setLoadingAudioIdx(null);
    setSpeakingIdx(null);
  };

  const speakWithBrowserFallback = (clean, idx) => {
    if (!browserTtsSupported) {
      setSpeakingIdx(null);
      return;
    }
    window.speechSynthesis.cancel();
    const hasDevanagari = /[\u0900-\u097F]/.test(clean);
    const targetLang = hasDevanagari || language === 'hi' ? 'hi-IN' : 'en-IN';
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = targetLang;
    utter.rate = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const match = voices.find(v => v.lang.toLowerCase().startsWith(targetLang.split('-')[0]));
    if (match) utter.voice = match;

    utter.onstart = () => setSpeakingIdx(idx);
    utter.onend = () => setSpeakingIdx(null);
    utter.onerror = () => setSpeakingIdx(null);
    window.speechSynthesis.speak(utter);
  };

  const speakText = async (text, idx = null, speakerOverride = null) => {
    if (!text) return;
    stopSpeaking();
    const clean = stripMarkdown(text);
    if (!clean) return;

    const activeSpeaker = speakerOverride || voiceSpeaker;
    const cacheKey = `${language}:${activeSpeaker}:${clean}`;
    const playUrl = (url) => {
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onplay = () => {
        setLoadingAudioIdx(null);
        setSpeakingIdx(idx);
      };
      audio.onended = () => {
        if (audioRef.current === audio) audioRef.current = null;
        setSpeakingIdx(null);
      };
      audio.onerror = () => {
        if (audioRef.current === audio) audioRef.current = null;
        setLoadingAudioIdx(null);
        setSpeakingIdx(null);
      };
      audio.play().catch(() => {
        setLoadingAudioIdx(null);
        setSpeakingIdx(null);
      });
    };

    const cached = audioCacheRef.current.get(cacheKey);
    if (cached) {
      playUrl(cached);
      return;
    }

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setLoadingAudioIdx(idx);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/v1/chat/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify({ text: clean, language, speaker: activeSpeaker }),
        signal: controller.signal,
      });

      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const blob = await res.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      audioCacheRef.current.set(cacheKey, url);
      playUrl(url);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setLoadingAudioIdx(null);
      speakWithBrowserFallback(clean, idx);
    }
  };

  const handleSend = async (e, overrideText = null) => {
    e?.preventDefault();
    const userText = (typeof overrideText === 'string' ? overrideText : input).trim();
    if (!userText || isLoading) return;

    stopSpeaking();
    setVoiceError('');
    setInput('');
    const prevMessages = messagesRef.current;
    const newMessages = [...prevMessages, { role: 'user', content: userText }];
    setMessages(newMessages);
    setIsLoading(true);

    try {
      const token = localStorage.getItem('token');
      const history = prevMessages.map(m => ({ role: m.role, content: m.content }));
      
      const res = await fetch('/api/v1/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` })
        },
        body: JSON.stringify({ message: userText, history, language })
      });

      if (!res.ok) throw new Error('Chat API failed');
      const data = await res.json();
      const replyIdx = newMessages.length;
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply, source: data.source }]);
      if (autoSpeak) speakText(data.reply, replyIdx);
    } catch (err) {
      console.error("Chat error:", err);
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: "I'm having trouble connecting to my secure servers right now. Please try again later.", 
        source: 'error' 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleListening = () => {
    if (!speechSupported) {
      setVoiceError('Voice input requires Chrome or Edge browser.');
      return;
    }
    if (isListening) {
      try { recognitionRef.current?.stop(); } catch (_) {}
      setIsListening(false);
      return;
    }

    stopSpeaking();
    setVoiceError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;

    let finalTranscript = '';
    rec.onstart = () => setIsListening(true);
    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += piece;
        else interim += piece;
      }
      setInput((finalTranscript || interim).trim());
    };
    rec.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setVoiceError('Microphone permission denied. Allow mic access in your browser bar.');
      } else if (event.error !== 'aborted') {
        setVoiceError(`Voice input error: ${event.error}. Try speaking again.`);
      }
    };
    rec.onend = () => {
      setIsListening(false);
      if (finalTranscript.trim()) {
        handleSend(null, finalTranscript.trim());
      }
    };

    recognitionRef.current = rec;
    rec.start();
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-transparent overflow-hidden">
      
      {/* Clean Header with Voice Controls */}
      <div className="flex items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-4 md:px-8 shrink-0 border-b border-white/5 bg-[#070809]/40 backdrop-blur-md">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Bot className="w-5 h-5 text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.5)] shrink-0" />
          <div>
            <h2 className="font-semibold text-base sm:text-lg text-white tracking-tight drop-shadow-md">{t('chat_title')}</h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setVoiceSpeaker((s) => (s === 'priya' ? 'shubh' : 'priya'));
            }}
            title={language === 'hi' ? 'आवाज़ बदलें (प्रिया / शुभ)' : 'Switch natural voice (Priya / Shubh)'}
            className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            {voiceSpeaker === 'priya' ? 'Priya' : 'Shubh'} · {language === 'hi' ? 'hi-IN' : 'en-IN'}
          </button>
          {ttsSupported && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak(v => !v);
              }}
              className={cn(
                "h-8 rounded-full text-xs border px-3",
                autoSpeak
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-white/10 bg-black/40 text-zinc-400 hover:text-white"
              )}
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5 mr-1.5" /> : <VolumeX className="w-3.5 h-3.5 mr-1.5" />}
              {autoSpeak ? t('voice_on') : t('voice_muted')}
            </Button>
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:px-8 space-y-4 sm:space-y-6 scroll-smooth custom-scrollbar">
        <AnimatePresence initial={false}>
          {messages.map((msg, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "flex w-full gap-2.5 sm:gap-3 max-w-4xl mx-auto",
                msg.role === 'user' ? "justify-end" : "justify-start"
              )}
            >
              {msg.role === 'assistant' && (
                <div className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mt-0.5 shadow-[0_0_10px_rgba(16,185,129,0.1)] backdrop-blur-sm">
                  <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500" />
                </div>
              )}

              <div className={cn(
                "flex flex-col gap-1 max-w-[88%] sm:max-w-[82%] md:max-w-[75%]",
                msg.role === 'user' ? "items-end" : "items-start"
              )}>
                <div className={cn(
                  "px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl text-xs sm:text-sm md:text-base leading-relaxed backdrop-blur-md shadow-sm border",
                  msg.role === 'user' 
                    ? "bg-emerald-600/90 text-white rounded-tr-sm border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                    : "bg-[#0c0d10]/80 text-zinc-100 rounded-tl-sm border-white/10 shadow-lg"
                )}>
                  {msg.role === 'assistant' ? (
                     <div className="prose prose-sm md:prose-base prose-invert max-w-none 
                                    prose-p:leading-relaxed prose-pre:bg-black/50 prose-pre:border-0 prose-pre:rounded-xl">
                       <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                     </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}
                </div>
                
                <div className="flex items-center gap-2 mt-1 px-1">
                  {msg.role === 'assistant' && ttsSupported && (
                    <button
                      type="button"
                      onClick={() => (speakingIdx === idx || loadingAudioIdx === idx ? stopSpeaking() : speakText(msg.content, idx))}
                      className="text-[11px] text-zinc-400 hover:text-emerald-400 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {loadingAudioIdx === idx ? (
                        <><Loader2 className="w-3 h-3 animate-spin text-emerald-400" /> {t('stop_btn')}</>
                      ) : speakingIdx === idx ? (
                        <><Square className="w-3 h-3 fill-current text-red-400" /> {t('stop_btn')}</>
                      ) : (
                        <><Volume2 className="w-3 h-3" /> {t('listen_btn')}</>
                      )}
                    </button>
                  )}
                  {msg.source === 'rules' && (
                    <span className="text-[10px] text-amber-500/80 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Offline Fallback
                    </span>
                  )}
                  {msg.source === 'error' && (
                    <span className="text-[10px] text-red-500/80 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Connection Failed
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
          
          {isLoading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex w-full gap-2.5 sm:gap-3 max-w-4xl mx-auto justify-start"
            >
              <div className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mt-0.5 shadow-[0_0_10px_rgba(16,185,129,0.1)] backdrop-blur-sm">
                <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500" />
              </div>
              <div className="px-4 py-3 sm:px-5 sm:py-4 bg-[#0c0d10]/80 backdrop-blur-md border border-white/10 rounded-2xl rounded-tl-sm flex items-center gap-2 shadow-lg">
                <span className="flex gap-1.5">
                  <motion.span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0 }} />
                  <motion.span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0.15 }} />
                  <motion.span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0.3 }} />
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={messagesEndRef} className="h-4 sm:h-6" />
      </div>

      {/* Input Area (Floating over content, not full width box) */}
      <div className="p-2 sm:p-4 md:p-6 shrink-0 w-full relative z-10 bg-gradient-to-t from-[#070809] via-[#070809]/90 to-transparent pt-4 sm:pt-8 md:pt-10">
        {voiceError && (
          <div className="max-w-4xl mx-auto mb-2 px-3 py-1.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between">
            <span>{voiceError}</span>
            <button type="button" onClick={() => setVoiceError('')} className="text-red-400 hover:text-white ml-2">Dismiss</button>
          </div>
        )}
        <form 
          onSubmit={handleSend} 
          className={cn(
            "max-w-4xl mx-auto flex items-end gap-1.5 sm:gap-2 bg-[#0c0d10]/95 backdrop-blur-xl border rounded-2xl p-1.5 sm:p-2 transition-all shadow-2xl",
            isListening
              ? "border-red-500/60 shadow-[0_0_24px_rgba(239,68,68,0.25)]"
              : "border-white/10 focus-within:border-emerald-500/50 focus-within:shadow-[0_0_20px_rgba(16,185,129,0.15)]"
          )}
        >
          <Button
            type="button"
            size="icon"
            onClick={toggleListening}
            disabled={isLoading}
            title={isListening ? 'Stop listening' : `Speak in ${language === 'hi' ? 'Hindi' : 'English'}`}
            className={cn(
              "h-10 w-10 sm:h-12 sm:w-12 rounded-xl shrink-0 transition-all",
              isListening
                ? "bg-red-600 hover:bg-red-500 text-white animate-pulse"
                : "bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-emerald-400 border border-white/10"
            )}
          >
            {isListening ? <MicOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
          </Button>
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isListening ? (language === 'hi' ? 'सुन रहा हूँ (हिंदी)... बोलिए' : 'Listening (English)... speak now') : t('chat_placeholder')}
            className="border-0 shadow-none focus-visible:ring-0 bg-transparent flex-1 text-sm sm:text-base min-h-[44px] sm:min-h-[48px] px-3 sm:px-4 font-medium placeholder:text-zinc-500 text-white"
            disabled={isLoading}
          />
          <Button 
            type="submit" 
            size="icon" 
            className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg transition-transform hover:scale-105 active:scale-95" 
            disabled={isLoading || !input.trim()}
          >
            {isLoading ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : <Send className="w-4 h-4 sm:w-5 sm:h-5 ml-0.5" />}
          </Button>
        </form>
        <div className="max-w-4xl mx-auto mt-2 sm:mt-3 text-center px-2">
          <p className="text-[10px] sm:text-[11px] font-medium text-zinc-500 tracking-wide">{t('chat_warning')}</p>
        </div>
      </div>
    </div>
  );
}
