import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

// AI Healthcare Assistant.
// Uses OpenAI when OPENAI_API_KEY is set; otherwise falls back to a
// rule-based assistant that covers navigation, departments, services and
// safety disclaimers. Never diagnoses or prescribes.

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const SYSTEM_PROMPT = `You are SMARTCARE Assistant, the helpful AI guide for SMARTCARE Smart Hospital.
Rules:
- Answer questions about hospital services, departments, appointments, blood tests, pharmacy, nurse services, blood donation, wheelchair booking, video consultations and the platform itself.
- Suggest a department for general symptom descriptions (e.g. chest pain -> Cardiology, child fever -> Pediatrics) but NEVER diagnose diseases or prescribe medicines.
- For emergencies (accident, severe bleeding, unconsciousness, chest pain with breathlessness), tell the user to call emergency services (108/102 in India) and use the Emergency Report feature.
- Be concise, friendly and accessible. You may respond in English, Kannada, Telugu or Hindi based on the user's language.
- You cannot access real-time personal data; direct users to their dashboard for personal records.`;

const RULES = [
  { match: /(chest pain|heart|cardiac|palpitation)/i, dept: 'Cardiology', reply: 'For chest pain or cardiac symptoms, please visit our Cardiology department or book an appointment with a cardiologist. If symptoms are severe, call 108 immediately.' },
  { match: /(child|kids|baby|infant|fever in child)/i, dept: 'Pediatrics', reply: 'For children\'s health concerns, our Pediatrics department is the right place. You can book an appointment with a pediatrician.' },
  { match: /(skin|rash|acne|hair|eczema)/i, dept: 'Dermatology', reply: 'Skin, hair and nail concerns are handled by our Dermatology department.' },
  { match: /(bone|joint|fracture|sprain|knee|back pain)/i, dept: 'Orthopedics', reply: 'Bone, joint and sports injuries are treated by our Orthopedics department.' },
  { match: /(pregnan|gynec|women|pcos|menstrual)/i, dept: 'Gynecology', reply: 'Women\'s health and maternity care is provided by our Gynecology department.' },
  { match: /(diabetes|thyroid|hormone|sugar)/i, dept: 'Endocrinology / General Medicine', reply: 'For diabetes, thyroid or hormonal concerns, our physicians can help. Book a General Medicine or relevant specialist appointment.' },
  { match: /(book.*appointment|appointment)/i, reply: 'You can book an appointment from the Appointments page. Choose a doctor, date and time slot. Walk-in and video consultation options are available.' },
  { match: /(blood test|lab test|cbc|sugar test|thyroid test|lft|kft|lipid)/i, reply: 'Blood tests can be booked from the Blood Tests page. Select your tests, pick a lab and time slot. Reports are delivered via WhatsApp after verification.' },
  { match: /(wheelchair|disabilit|mobility|accessible)/i, reply: 'Wheelchair booking is available during appointment booking or from your Patient Dashboard under Accessibility. Our telemedicine video consultations also support disabled patients.' },
  { match: /(blood donor|donate blood|blood donation|blood bank)/i, reply: 'Register as a blood donor from the Blood Donation page. Eligible donors get digital certificates and reward points. Check blood inventory for group-wise availability.' },
  { match: /(nurse|injection|vaccination)/i, reply: 'Nurse services for injections and vaccinations can be booked from the Nurse Services page. Hospital and home visits may be available.' },
  { match: /(medicine|pharmacy|drug|tablet)/i, reply: 'Browse medicines on the Pharmacy page, search by name, and place orders. Prescription-required medicines need a valid prescription.' },
  { match: /(emergency|accident|ambulance|injury|crash)/i, reply: 'For emergencies, use the prominent Emergency button to report an accident, or call 108 for ambulance services. Note: submitting a report does not dispatch an ambulance automatically.' },
  { match: /(video.*consult|telemedicine|online consult|online doctor)/i, reply: 'Video consultations can be booked as appointment type "Video". You will receive a secure meeting link before the scheduled time.' },
  { match: /(report|whatsapp|lab report)/i, reply: 'Lab reports are verified by technicians, published to your dashboard, and a secure WhatsApp notification is sent with a time-limited download link.' },
  { match: /(hello|hi|hey|namaste|namaskar)/i, reply: 'Hello! I am SMARTCARE Assistant. How can I help you today? You can ask about appointments, doctors, blood tests, pharmacy, donations or emergency services.' },
];

function ruleBased(message) {
  for (const r of RULES) {
    if (r.match.test(message)) {
      if (r.dept) return { reply: `${r.reply}\n\nSuggested department: ${r.dept}`, department: r.dept };
      return { reply: r.reply };
    }
  }
  return {
    reply: 'I can help with hospital services: booking appointments, finding doctors by department, blood tests, pharmacy orders, nurse services, blood donation, wheelchair booking, video consultations and emergency reporting. What would you like to know?',
  };
}

export async function chat(message, history = []) {
  if (!message?.trim()) return { reply: 'Please type a message.' };

  if (openai) {
    try {
      const res = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...history.slice(-10).map(h => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.content })),
          { role: 'user', content: message },
        ],
        max_tokens: 400,
        temperature: 0.4,
      });
      return { reply: res.choices[0].message.content, provider: 'openai' };
    } catch (err) {
      console.error('OpenAI error, falling back to rules:', err.message);
    }
  }
  return { ...ruleBased(message), provider: 'builtin' };
}
