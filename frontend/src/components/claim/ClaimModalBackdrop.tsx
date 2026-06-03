/** Dimmed overlay while link eligibility is resolving (avoids page flash behind modals). */
export function ClaimModalBackdrop() {
  return (
    <div
      className="confidrop-modal-backdrop fixed inset-0 z-[110]"
      aria-hidden
    />
  );
}
