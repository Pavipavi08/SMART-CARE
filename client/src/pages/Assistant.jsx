import { AIChat } from '../components/AIChat';

export default function Assistant() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="section-title">AI Healthcare Assistant</h1>
      <p className="text-slate-500 mt-1 mb-6">
        Ask about hospital services, find the right department, get booking guidance and navigation help.
        The assistant supports English, Hindi, Kannada and Telugu. It never diagnoses or prescribes — for emergencies call 108.
      </p>
      <AIChat floating={false} />
    </div>
  );
}
