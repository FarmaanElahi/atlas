---
name: PineJS Cross-Timeframe Plotting
description: How to plot higher-timeframe values (e.g. weekly EMA on a daily chart) in a PineJS custom indicator for TradingView Advanced Charts, without gaps, look-ahead, or jumps. Use when a custom study needs data from another resolution or symbol (new_sym, select_sym, adopt).
disable-model-invocation: true
---

# Cross-timeframe plotting in PineJS

Scope: Charting Library custom indicators (plain JS + `PineJS`, not Pine Script). Assumes you already know the basic indicator shape (`name`, `metainfo`, `constructor` with `init`/`main`). Only the cross-timeframe part is covered here.

Labels: `[docs]` official docs, `[observed]` seen on a real chart, `[assumed]` unconfirmed (don't state as fact).

## 1. The four-step pattern

```js
this.init = function (ctx) {
  ctx.new_sym(PineJS.Std.ticker(ctx), '1W');      // 1. request HTF series -> index 1
};

this.main = function (ctx, input) {
  ctx.select_sym(0);                               // 2. read main-series things first
  var mainTime = ctx.new_var(ctx.symbol.time);
  var close    = PineJS.Std.close(ctx);

  ctx.select_sym(1);                               //    compute on the HTF series
  var htfTime = ctx.new_var(ctx.symbol.time);
  var htfEma  = ctx.new_var(PineJS.Std.ema(ctx.new_var(PineJS.Std.close(ctx)), 10, ctx));
  var prev    = ctx.new_var(htfEma.get(1));        //    previous COMPLETED HTF bar

  var adopted = prev.adopt(htfTime, mainTime, 1);  // 3. map onto main bars

  ctx.select_sym(0);                               //    ALWAYS switch back
  var held = ctx.new_var();                        // 4. forward-fill (see 3)
  var v = isNaN(adopted) ? held.get(1) : adopted;
  held.set(v);
  return [v];
};
```

Rules:

- `select_sym(n)` decides what `Std.close(ctx)`, `ctx.symbol.time`, `new_var` refer to. Create each series' vars while its symbol is selected. `select_sym(0)` before `return`.
- Secondary series get indexes 1, 2, ... in the order `new_sym` was called.
- Create `new_var`s every bar, unconditionally, in the same order. Never inside an `if`.
- The datafeed must serve that resolution (`'1W'` in `supported_resolutions`, `getBars` returns weekly bars). If not, the study plots nothing, silently. Resolution strings: `'1D'`, `'1W'`, `'1M'` `[assumed]`; check against your datafeed.
- `canExtendTimeScale` / `studies_extend_time_scale` is only for a series with *more* bars than the chart (e.g. weekly study on a monthly chart) `[docs]`. HTF-on-LTF does not need it.

## 2. `adopt` does not fill the period

Docs describe "precise" (each main bar mapped at most once) and "continuous" mapping, and use `adopt(..., 1)`, but don't say which mode `1` is `[docs]`.
`[observed]` With `1`, a weekly value reached **one daily bar per week**; other bars were empty and drew as disconnected dashes. Also, `NaN` bars break the line `[observed]`.

So: always **forward-fill** after `adopt` (step 4 above), so every bar has a value.

## 3. Look-ahead: decide on purpose

A completed HTF bar's final values exist on historical bars, but weren't known on its first day.

| approach | each daily bar shows | look-ahead |
|---|---|---|
| `htf.get(1)` forward-filled | last completed week's value (step line) | none |
| developing value (below) | HTF value "as of this bar" | none |
| current HTF bar's final value on all its days | week's final value, even Monday | yes; only if asked |

Default to the first two and tell the user which one the line is.

**Developing value for a recursive indicator (EMA):** `a = 2/(n+1)`, `base` = EMA of last completed HTF bar (from `get(1)`, adopted, forward-filled):

```
developing = base + a * (closeToday - base)
```

Equals the true HTF EMA on the HTF bar's last day. `[observed: matches the recursion in a simulation; not yet compared with the built-in on a real chart]`

## 4. Avoid a jump at the period boundary

`[observed]` The developing value applies the whole HTF step on the first day, so in a strong trend there is a visible jump from last day of week to Monday.

Spread the step over the period with fraction `f` (Mon 1/5 ... Fri 5/5):

```js
var dow = PineJS.Std.dayofweek(ctx);                 // Sun=1, Mon=2 ... Fri=6 [docs]
var f = isNaN(dow) ? 1 : Math.min(1, Math.max(0, (dow - 1) / 5));
value = base + f * a * (close - base);
```

Last day of the week (`f = 1`) is exactly the HTF value. Tell the user: assumes Mon-Fri; a holiday week ends slightly short; in the running week the line is only partway until Friday. Offer a `smooth` toggle (off = `f = 1`).

## 5. Pitfalls checklist

1. Forgot `select_sym(0)` before returning.
2. Used a main-series value while another symbol was selected.
3. Relied on `adopt` alone (dashes) or on the renderer bridging `NaN`.
4. Silent look-ahead from mapping the current HTF bar's final value.
5. Datafeed lacks the HTF resolution.
6. Weekly bars may not start on Monday for every exchange `[assumed]`; check the first bar's day.
7. `islast`, `isrealtime`, `barssince`, `valuewhen` are not documented; don't use them.

## 6. Verify without the library

- `node --check file.js`.
- Re-implement the maths in plain JS: simulate weeks of closes, confirm last-day value equals the HTF recursion, measure the largest last-day-to-first-day step.
- Say plainly the study was not run inside the library. First-load checks: line appears, no gaps, last day of each week matches the built-in indicator on the HTF chart.

Worked example: [`weekly_ema.js`](weekly_ema.js).
