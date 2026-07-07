import type { ReactNode } from 'react';

type Props = {
  eyebrow?: string;
  lead: string;
  children: ReactNode;
  revealedAmount?: ReactNode;
  revealedToken?: ReactNode;
  revealedCaption?: string;
  maskedHint?: string;
  footer?: ReactNode;
};

export function ClaimActionPanel({
  eyebrow = 'Reveal & claim',
  lead,
  children,
  revealedAmount,
  revealedToken,
  revealedCaption,
  maskedHint,
  footer,
}: Props) {
  return (
    <div className="claim-action-panel">
      <div className="claim-action-panel__copy">
        <p className="claim-action-panel__eyebrow">{eyebrow}</p>
        <p className="claim-action-panel__lead">{lead}</p>
      </div>

      <div className="claim-action-panel__hero">
        {revealedAmount != null ? (
          <div className="claim-action-panel__amount">
            <div className="claim-action-panel__amount-row">
              <span className="claim-action-panel__amount-value">{revealedAmount}</span>
              {revealedToken ? (
                <div className="claim-action-panel__amount-token">{revealedToken}</div>
              ) : null}
            </div>
            {revealedCaption ? (
              <p className="claim-action-panel__amount-caption">{revealedCaption}</p>
            ) : null}
          </div>
        ) : maskedHint ? (
          <p className="claim-action-panel__masked">{maskedHint}</p>
        ) : null}
      </div>

      <div className="claim-action-panel__actions">{children}</div>
      {footer ? <div className="claim-action-panel__footer">{footer}</div> : null}
    </div>
  );
}
