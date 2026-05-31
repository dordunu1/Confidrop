/** Dimmed overlay while link eligibility is resolving (avoids page flash behind modals). */
export function ClaimModalBackdrop() {
  return (
    <div
      className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-sm"
      aria-hidden
    />
  );
}
