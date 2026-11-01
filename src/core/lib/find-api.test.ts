import { afterEach, describe, expect, it } from "vitest";
import { installFinderDiscovery } from "./find-api";

describe("Atlas finder discovery", () => {
  afterEach(() => {
    delete window.atlasWatchlist;
    delete window.atlasSymbols;
    delete window.findWatchlist;
    delete window.findSymbols;
  });

  it("installs the watchlist and symbols finders in same-origin frames", () => {
    const watchlist = { id: "watchlist" } as any;
    const symbols = { id: "symbols" } as any;

    const frame = document.createElement("iframe");
    document.body.append(frame);

    const frameWindow = frame.contentWindow;
    if (!frameWindow) throw new Error("Missing iframe window");

    frameWindow.parent.atlasWatchlist = watchlist;
    frameWindow.parent.atlasSymbols = symbols;

    installFinderDiscovery(window);

    expect(frameWindow.findWatchlist?.()).toBe(watchlist);
    expect(frameWindow.findSymbols?.()).toBe(symbols);

    frame.remove();
  });
});
