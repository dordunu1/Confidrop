/** ConfiDrop runs on Sepolia only — static pill, no dropdown. */
export function NetworkSwitcher({ className }: { className?: string }) {
  return (
    <div
      className={className}
      aria-label="Network: Sepolia Testnet"
    >
      <div className="confidrop-network-pill">
        <img src="/icons/sepolia.svg" alt="" className="h-5 w-5 shrink-0 rounded-full" />
        <span>Sepolia</span>
        <span className="confidrop-network-pill__tag">Testnet</span>
      </div>
    </div>
  );
}
