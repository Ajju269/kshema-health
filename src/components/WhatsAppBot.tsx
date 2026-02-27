import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, X, Phone, Send, Paperclip } from 'lucide-react';

interface Patient {
  _id: string;
  name: string;
  phone: string;
  surgery_type: string;
  disease: string;
  doctor_assigned: string;
  monitoring_frequency: string;
  preferred_language: string;
  discharge_date: string;
}

interface Message {
  id: string;
  from: 'bot' | 'patient';
  text: string;
  time: string;
  type?: 'text' | 'choices' | 'upload' | 'status';
  choices?: string[];
  isRead?: boolean;
}

interface Props {
  patient: Patient;
  onClose: () => void;
  onComplete?: (responses: Record<string, string>) => void;
}

const TRANSLATIONS: Record<string, Record<string, string>> = {
  en: {
    greeting: `Hi! 👋 Thank you for visiting *Kshema Hospital*.\n\nWe hope you're recovering well. To help us track your recovery and send timely medication reminders, we'd love to check in with you.\n\nCan we ask you a few quick questions?`,
    pain: `How is your pain level today?`,
    medication: `Have you taken your medicines today?`,
    wound: `How does your wound/operation site look?`,
    mood: `How are you feeling overall?`,
    upload: `Would you like to upload your *Discharge Summary*? This helps us give you better personalised care. 📄`,
    uploadPrompt: `Please upload your discharge summary (PDF or image):`,
    done: `✅ Thank you! Your recovery update has been saved.\n\n📅 Your next check-in is scheduled based on *{{frequency}}* monitoring.\n\nIf you have any concerns, please contact:\n🏥 *Kshema Hospital*\n📞 *Dr. {{doctor}}*\n\nGet well soon! 💚`,
    yes: 'Yes ✅',
    no: 'No ❌',
    skip: 'Skip for now',
  },
  te: {
    greeting: `నమస్కారం! 👋 *క్షేమ హాస్పిటల్*కు వచ్చినందుకు ధన్యవాదాలు.\n\nమీరు బాగా కోలుకుంటున్నారని ఆశిస్తున్నాము. మీ కోలుకోవడాన్ని ట్రాక్ చేయడానికి మాకు సహాయం చేయగలరా?`,
    pain: `నేడు మీ నొప్పి స్థాయి ఎంత?`,
    medication: `మీరు నేడు మీ మందులు తీసుకున్నారా?`,
    wound: `మీ గాయం/ఆపరేషన్ స్థలం ఎలా ఉంది?`,
    mood: `మీరు మొత్తంగా ఎలా అనుభవిస్తున్నారు?`,
    upload: `మీ *డిశ్చార్జ్ సమ్మరీ* అప్‌లోడ్ చేయాలనుకుంటున్నారా? 📄`,
    uploadPrompt: `దయచేసి మీ డిశ్చార్జ్ సమ్మరీని అప్‌లోడ్ చేయండి:`,
    done: `✅ ధన్యవాదాలు! మీ కోలుకోవడం అప్‌డేట్ సేవ్ చేయబడింది.\n\nతదుపరి చెక్-ఇన్: *{{frequency}}*\n\nత్వరగా కోలుకోండి! 💚`,
    yes: 'అవును ✅',
    no: 'కాదు ❌',
    skip: 'ఇప్పుడు వదిలేయండి',
  },
  hi: {
    greeting: `नमस्ते! 👋 *क्षेमा अस्पताल* में आने के लिए धन्यवाद।\n\nहम उम्मीद करते हैं कि आप अच्छी तरह ठीक हो रहे हैं। आपकी रिकवरी ट्रैक करने के लिए हम कुछ सवाल पूछना चाहते हैं।\n\nक्या हम शुरू कर सकते हैं?`,
    pain: `आज आपका दर्द कैसा है?`,
    medication: `क्या आपने आज अपनी दवाइयाँ ली हैं?`,
    wound: `आपके ऑपरेशन की जगह कैसी दिख रही है?`,
    mood: `आप कुल मिलाकर कैसा महसूस कर रहे हैं?`,
    upload: `क्या आप अपना *डिस्चार्ज सारांश* अपलोड करना चाहेंगे? 📄`,
    uploadPrompt: `कृपया अपना डिस्चार्ज सारांश अपलोड करें:`,
    done: `✅ धन्यवाद! आपका रिकवरी अपडेट सेव हो गया है।\n\nअगला चेक-इन: *{{frequency}}*\n\nजल्दी स्वस्थ हों! 💚`,
    yes: 'हाँ ✅',
    no: 'नहीं ❌',
    skip: 'अभी के लिए छोड़ें',
  },
};

type Step = 'greeting' | 'pain' | 'medication' | 'wound' | 'mood' | 'upload' | 'uploadPrompt' | 'done';

const PAIN_OPTIONS = ['1-3 (Mild) 😊', '4-6 (Moderate) 😐', '7-9 (Severe) 😣', '10 (Unbearable) 🆘'];
const WOUND_OPTIONS = ['Clean & Healing ✅', 'Some Redness 🟡', 'Swelling 🟠', 'Discharge/Pus 🔴'];
const MOOD_OPTIONS = ['Great 😁', 'Okay 😊', 'Not Good 😞', 'Very Poor 😢'];

export default function WhatsAppBot({ patient, onClose, onComplete }: Props) {
  const lang = (patient.preferred_language || 'en') as 'en' | 'te' | 'hi';
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  const [messages, setMessages] = useState<Message[]>([]);
  const [step, setStep] = useState<Step>('greeting');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [isTyping, setIsTyping] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const now = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const addBotMessage = (text: string, type: Message['type'] = 'text', choices?: string[]) => {
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      from: 'bot',
      text,
      time: now(),
      type,
      choices,
    }]);
  };

  const addPatientMessage = (text: string) => {
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      from: 'patient',
      text,
      time: now(),
      type: 'text',
    }]);
  };

  const typeDelay = (fn: () => void, delay = 1200) => {
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      fn();
    }, delay);
  };

  // Initial greeting
  useEffect(() => {
    typeDelay(() => {
      addBotMessage(t.greeting.replace('{{name}}', patient.name), 'choices', [t.yes, t.no]);
    }, 800);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleChoice = (choice: string) => {
    addPatientMessage(choice);
    const newResponses = { ...responses };

    if (step === 'greeting') {
      if (choice === t.no || choice === 'No ❌' || choice === 'নhội ❌') {
        // Declined
        typeDelay(() => {
          addBotMessage(`No problem! We'll check in with you later. Take care! 💚`);
          setCompleted(true);
        });
        return;
      }
      // Agreed — ask pain
      typeDelay(() => {
        addBotMessage(t.pain, 'choices', PAIN_OPTIONS);
        setStep('pain');
      });
    } else if (step === 'pain') {
      newResponses.pain = choice;
      setResponses(newResponses);
      typeDelay(() => {
        addBotMessage(t.medication, 'choices', [t.yes, t.no]);
        setStep('medication');
      });
    } else if (step === 'medication') {
      newResponses.medication = choice;
      setResponses(newResponses);
      typeDelay(() => {
        addBotMessage(t.wound, 'choices', WOUND_OPTIONS);
        setStep('wound');
      });
    } else if (step === 'wound') {
      newResponses.wound = choice;
      setResponses(newResponses);
      typeDelay(() => {
        addBotMessage(t.mood, 'choices', MOOD_OPTIONS);
        setStep('mood');
      });
    } else if (step === 'mood') {
      newResponses.mood = choice;
      setResponses(newResponses);
      typeDelay(() => {
        addBotMessage(t.upload, 'choices', [t.yes, t.skip]);
        setStep('upload');
      });
    } else if (step === 'upload') {
      if (choice.includes(t.skip) || choice.includes('Skip')) {
        finishFlow(newResponses);
      } else {
        typeDelay(() => {
          addBotMessage(t.uploadPrompt, 'upload');
          setStep('uploadPrompt');
        }, 600);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadFile(file);
    const isImage = file.type.startsWith('image/');
    if (isImage) {
      const reader = new FileReader();
      reader.onload = (ev) => setUploadPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    }
    addPatientMessage(`📎 ${file.name} (${(file.size / 1024).toFixed(0)} KB)`);
    typeDelay(() => {
      addBotMessage(`✅ Discharge summary uploaded successfully! We'll use this to personalise your care plan.`);
      finishFlow({ ...responses, discharge_summary: file.name });
    }, 800);
  };

  const finishFlow = async (finalResponses: Record<string, string>) => {
    const doneText = t.done
      .replace('{{frequency}}', patient.monitoring_frequency)
      .replace('{{doctor}}', patient.doctor_assigned);

    // Map bot responses to checkin fields
    const painLevel = parseInt(finalResponses.pain?.match(/\d+/)?.[0] ?? '5') || 5;
    const riskScore = Math.min(10, Math.max(1, Math.round(painLevel * 0.7 + (finalResponses.mood?.includes('Poor') ? 2 : finalResponses.mood?.includes('fair') || finalResponses.mood?.includes('Okay') ? 1 : 0))));

    const checkinPayload = {
      patient_id:       patient._id,
      message:          `Bot check-in: pain ${painLevel}/10, wound: ${finalResponses.wound ?? 'Unknown'}, mood: ${finalResponses.mood ?? 'Fair'}`,
      source:           'WhatsApp',
      language:         patient.preferred_language,
      analysis: {
        summary:        `Patient reported pain ${painLevel}/10, wound: ${finalResponses.wound ?? 'Unknown'}, mood: ${finalResponses.mood ?? 'Fair'}`,
        symptoms:       painLevel > 6 ? ['high pain'] : [],
        risk_score:     riskScore,
        recommendation: riskScore >= 8 ? 'Contact doctor immediately' : riskScore >= 5 ? 'Monitor closely' : 'Continue care plan',
      },
      vitals:           { pain_level: painLevel },
      medication_taken: finalResponses.medication?.includes('✅') || finalResponses.medication?.includes('Yes') || finalResponses.medication?.includes('yes'),
      wound_condition:  finalResponses.wound?.includes('Clean') ? 'Clean'
                      : finalResponses.wound?.includes('Red') ? 'Redness'
                      : finalResponses.wound?.includes('Swell') ? 'Swelling'
                      : finalResponses.wound?.includes('Discharge') ? 'Discharge'
                      : 'Unknown',
      mood: finalResponses.mood?.includes('Great') || finalResponses.mood?.includes('Good') ? 'Good'
          : finalResponses.mood?.includes('Poor') || finalResponses.mood?.includes('Very') ? 'Poor'
          : 'Fair',
    };

    // POST to backend — saves to MongoDB and broadcasts to dashboard
    try {
      const token = localStorage.getItem('kshema_token') || sessionStorage.getItem('kshema_token') || '';
      const res = await fetch('/api/checkins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(checkinPayload),
      });
      if (res.ok) {
        const { patient: updated } = await res.json();
        onComplete?.({ ...finalResponses, _saved: 'true', _status: updated?.status });
      }
    } catch (err) {
      console.error('Failed to save checkin:', err);
    }

    typeDelay(() => {
      addBotMessage(doneText, 'status');
      setStep('done');
      setCompleted(true);
    });
  };

  const formatText = (text: string) => {
    return text.split('\n').map((line, i) => {
      const formatted = line
        .replace(/\*(.*?)\*/g, '<strong>$1</strong>')
        .replace(/_(.*?)_/g, '<em>$1</em>');
      return <span key={i} dangerouslySetInnerHTML={{ __html: formatted }} className="block" />;
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
           style={{ maxHeight: '90vh', height: '680px' }}>

        {/* WhatsApp Header */}
        <div className="flex items-center gap-3 px-4 py-3 text-white flex-shrink-0"
             style={{ background: 'linear-gradient(135deg, #128C7E 0%, #075E54 100%)' }}>
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-xl">
            🏥
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm truncate">Kshema Hospital</div>
            <div className="text-xs text-green-200 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-green-300 rounded-full inline-block"></span>
              Online · WhatsApp Bot
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <Phone size={18} className="text-white/80" />
            <button onClick={onClose} className="text-white/80 hover:text-white transition-colors">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Patient info bar */}
        <div className="bg-green-50 border-b border-green-100 px-4 py-2 flex items-center gap-2">
          <div className="text-xs text-green-700">
            <strong>To:</strong> {patient.name} · {patient.phone}
          </div>
          <div className="ml-auto text-xs px-2 py-0.5 bg-green-200 text-green-800 rounded-full font-bold">
            {lang.toUpperCase()}
          </div>
        </div>

        {/* Chat area */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-3"
             style={{ background: '#ECE5DD url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23d4cfc9\' fill-opacity=\'0.3\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }}>

          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.from === 'patient' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[82%] ${msg.from === 'bot' ? 'order-2' : ''}`}>
                {msg.from === 'bot' && (
                  <div className="text-[10px] text-gray-500 mb-1 ml-1">Kshema Hospital</div>
                )}
                <div className={`rounded-2xl px-3.5 py-2.5 shadow-sm relative ${
                  msg.from === 'bot'
                    ? 'bg-white text-gray-800 rounded-tl-sm'
                    : 'text-white rounded-tr-sm'
                }`}
                style={msg.from === 'patient' ? { background: '#DCF8C6' } : {}}>
                  {msg.from === 'patient' && (
                    <div className="text-gray-800 text-sm leading-relaxed">{formatText(msg.text)}</div>
                  )}
                  {msg.from === 'bot' && (
                    <div className="text-sm leading-relaxed text-gray-800">{formatText(msg.text)}</div>
                  )}
                  <div className={`text-[10px] mt-1 flex items-center gap-1 ${
                    msg.from === 'patient' ? 'justify-end text-gray-400' : 'text-gray-400'
                  }`}>
                    {msg.time}
                    {msg.from === 'patient' && <span className="text-blue-400">✓✓</span>}
                  </div>
                </div>

                {/* Choice buttons */}
                {msg.type === 'choices' && msg.choices && step !== 'done' && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {msg.choices.map((ch) => (
                      <button key={ch} onClick={() => handleChoice(ch)}
                        className="px-3.5 py-1.5 rounded-full text-sm font-semibold border-2 border-green-600 text-green-700 bg-white hover:bg-green-600 hover:text-white transition-all active:scale-95 shadow-sm">
                        {ch}
                      </button>
                    ))}
                  </div>
                )}

                {/* Upload button */}
                {msg.type === 'upload' && step === 'uploadPrompt' && (
                  <div className="mt-2">
                    <input ref={fileRef} type="file" accept=".pdf,image/*"
                      onChange={handleFileUpload} className="hidden" />
                    <button onClick={() => fileRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-full text-sm font-bold hover:bg-green-700 transition-all active:scale-95 shadow">
                      <Paperclip size={16} />
                      Upload Discharge Summary
                    </button>
                    <button onClick={() => finishFlow(responses)}
                      className="mt-2 text-xs text-gray-500 underline block">
                      Skip upload
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Typing indicator */}
          {isTyping && (
            <div className="flex justify-start">
              <div className="bg-white rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                <div className="flex gap-1 items-center">
                  {[0, 1, 2].map(i => (
                    <div key={i} className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                         style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Bottom bar */}
        {completed ? (
          <div className="px-4 py-3 border-t bg-green-50 flex items-center gap-2 flex-shrink-0">
            <CheckCircle2 size={18} className="text-green-600" />
            <span className="text-sm font-semibold text-green-700">Check-in complete! Recovery tracking started.</span>
            <button onClick={onClose}
              className="ml-auto text-xs px-3 py-1.5 bg-green-600 text-white rounded-full font-bold hover:bg-green-700 transition-colors">
              Close
            </button>
          </div>
        ) : (
          <div className="px-4 py-3 border-t bg-gray-100 flex items-center gap-2 flex-shrink-0">
            <div className="flex-1 bg-white rounded-full px-4 py-2 text-sm text-gray-400 border border-gray-200">
              Tap a button above to respond...
            </div>
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-white flex-shrink-0"
                 style={{ background: '#128C7E' }}>
              <Send size={16} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
