import { useMemo } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { ConfidropModal } from '@/components/ui/ConfidropModal';
import { FAQ_CATEGORY_ORDER, faqItemsByCategory } from '@/lib/faqContent';

type Props = {
  open: boolean;
  onClose: () => void;
};

export function FaqModal({ open, onClose }: Props) {
  const grouped = useMemo(() => faqItemsByCategory(), []);

  return (
    <ConfidropModal open={open} onClose={onClose} title="Frequently asked questions" wide>
      <div className="faq-modal__header">
        <div className="faq-modal__header-copy">
          <HelpCircle className="faq-modal__header-icon" aria-hidden />
          <div>
            <p className="faq-modal__eyebrow">Help</p>
            <h3 className="faq-modal__title">Frequently asked questions</h3>
            <p className="faq-modal__lead">
              Confidential airdrops, disperse, vesting, and claims on Sepolia with ERC-7984 tokens.
            </p>
          </div>
        </div>
        <button type="button" className="faq-modal__close" onClick={onClose} aria-label="Close FAQ">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="faq-modal__body confidrop-modal-card__body">
        {FAQ_CATEGORY_ORDER.map((category) => {
          const items = grouped[category];
          if (!items.length) return null;

          return (
            <section key={category} className="faq-modal__section">
              <h4 className="faq-modal__category">{category}</h4>
              <div className="faq-modal__list">
                {items.map((item) => (
                  <details key={item.id} className="faq-item">
                    <summary className="faq-item__question">{item.question}</summary>
                    <p className="faq-item__answer">{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </ConfidropModal>
  );
}
