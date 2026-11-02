# Glossary

## Watchlist

The Atlas-owned watchlist page in the host widget bar, and the global API behind it. It is additive: the host's own watchlist page remains available. "Advanced Watchlist" is a possible future name if this page becomes the primary watchlist; today the name is Watchlist.

## Host watchlist

The charting library's own watchlist page and manager. It owns its lists, names, order, and persistence. Atlas reads and writes it but never removes or hides its page.

## Watchlist API

The class instance exposed at `window.atlasWatchlist`, following the same pattern as the widget bar API. It proxies the host watchlist and owns Atlas-only list features. Host lists and combo lists are read through the same collection and symbol path. There is no separate interface or facade.

## List

A host watchlist or a combo list. A list has an ID, a title, a kind, symbols, and, for a colored list, a color. The Watchlist API reads both through the same path.

## Active list

The list currently shown by the Watchlist. It can be a host list or a combo. `getList()` with no ID reads it.

## Host symbol ID

The symbol string the host watchlist stores and accepts, for example `NSEE1134:APOLLO MICRO SYSTEMS`. It is not the display ticker and not the resolved identity.

## Native list format

The host watchlist's flat symbol array. Entries are host symbol IDs; entries prefixed with `###` are section dividers. Atlas reads and writes this format directly.

## Colored list

A normal host watchlist whose title is one of the reserved color names. It holds symbols and acts as the color tag for them. It appears in `getAllLists()` as a host list with `color` set and is read through `getList()` like any other host list; there is no separate read method. A symbol can belong to at most one colored list.

## Reserved color name

One of the list titles that makes a host watchlist a colored list: `Red`, `Blue`, `Green`, `Yellow`, `Purple`, `Cyan`, `Pink`. Names are canonicalized to that capitalization and matched case-insensitively after trimming. The set is fixed for v1; a list with any other title is an ordinary list.

## Combo list

An Atlas-owned view over an ordered set of lists. It holds no symbols of its own. It is read through `getList()` like any other list; its symbols are the flat, deduplicated set of the member lists' symbols, with no grouping and no sections. A combo list is read-only.

## Favorite

A pinned reference to a list or combo. Favorites are stored in Atlas storage and shown in the favorites rail. A favorite is not a list.

## Favorites rail

The vertical rail of favorite chips on the left, below the watchlist switcher. It shows favorites only and is hidden when there are no favorites. A chip shows the list's logo or the first grapheme of its title, preserving Unicode characters.

## Watchlist switcher

The header control that selects the active list or combo. It lists all lists and combos; the favorites rail is only a shortcut.

## TradingView website watchlist

The watchlist UI on tradingview.com. It is the visual and interaction reference for the Atlas Watchlist, not the host watchlist. The host's chart-embedded watchlist is a trimmed-down version of it.

## Atlas storage

Extension-owned persistent state in `chrome.storage.sync`, reached through the content-script bridge. It holds Atlas watchlist preferences: combo definitions, favorite pins, and color preferences. It never holds host list contents.

## Resolved symbol

The host datafeed's `resolveSymbol` result for a stored symbol. It supplies the display name, description, logo, and quote key used by the watchlist. The display name is `name`; the quote key is `ticker`. Rows can render before resolution and fill in when it arrives. Lists and combos dedupe raw host symbol IDs before resolution.

## Symbols API

The class instance exposed at `window.atlasSymbols`. It resolves host symbol IDs through the host datafeed's `resolveSymbol` and supplies the display name, description, ticker, and logo. It is shared by the Watchlist, Quotes, and Search. There is no separate interface or facade.
