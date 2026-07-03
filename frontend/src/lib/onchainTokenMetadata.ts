/**
 * Normalize on-chain ERC-7984 symbols like "csteakcUSDC (Mock)" to config style "csteakcUSDCMock".
 */
export function configSymbolFromOnchain(onchainSymbol: string): string {
  const isMock = /\(Mock\)/i.test(onchainSymbol);
  const core = onchainSymbol.replace(/\s*\(Mock\)\s*/gi, '').replace(/\s+/g, '');
  return isMock ? `${core}Mock` : core;
}

export function isMockFromOnchainMetadata(name: string, symbol: string): boolean {
  return /\(Mock\)/i.test(name) || /\(Mock\)/i.test(symbol);
}
