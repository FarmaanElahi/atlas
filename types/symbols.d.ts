export interface ResolvedSymbol {
  symbol: string;
  name: string;
  ticker: string;
  description: string;
  logoUrl: string | null;
  resolved: boolean;
}
