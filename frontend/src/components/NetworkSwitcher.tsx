/** ConfiDrop runs on Sepolia only — static pill, no dropdown. */
export function NetworkSwitcher() {
  return (
    <div className="confidrop-network-pill" aria-label="Network: Sepolia Testnet">
      <img src="/icons/sepolia.svg" alt="" className="h-5 w-5 shrink-0 rounded-full" />
      <span>Sepolia</span>
      <span className="confidrop-network-pill__tag">Testnet</span>
    </div>
  );
}
