import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { FaqModal } from './FaqModal';

export function FaqFloatingButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="faq-fab"
        onClick={() => setOpen(true)}
        aria-label="Open frequently asked questions"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <HelpCircle className="faq-fab__icon" aria-hidden />
        <span className="faq-fab__label">FAQ</span>
      </button>
      <FaqModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
