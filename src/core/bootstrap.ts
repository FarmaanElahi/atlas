import { installTradingViewCapture } from "./patch/tradingview";

export function bootstrapTradingView() {
  installTradingViewCapture();
}
