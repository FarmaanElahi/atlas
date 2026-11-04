/**
 * Weekly EMA - custom study for the TradingView Advanced Charts library.
 *
 * Plots an EMA calculated on WEEKLY bars of the same symbol on top of the
 * current chart (intended for a daily chart, works on any lower timeframe).
 *
 * Usage (widget constructor):
 *
 *   new TradingView.widget({
 *     // ...your other options...
 *     custom_indicators_getter: function (PineJS) {
 *       return Promise.resolve([ weeklyEmaIndicator(PineJS) ]);
 *     },
 *   });
 *
 * Then add "Weekly EMA" from the Indicators dialog, or from code:
 *   chart.createStudy('Weekly EMA', false, false, { length: 10 });
 *
 * Your datafeed must support the '1W' resolution for the symbol
 * (include '1W' in supported_resolutions and return weekly bars).
 */
function weeklyEmaIndicator(PineJS) {
  return {
    name: 'Weekly EMA',

    metainfo: {
      _metainfoVersion: 51,
      id: 'WeeklyEMA@tv-basicstudies-1',
      name: 'Weekly EMA',
      description: 'Weekly EMA',
      shortDescription: 'Weekly EMA',
      is_price_study: true, // draw on the main price pane
      isCustomIndicator: true,
      format: { type: 'inherit' },

      plots: [{ id: 'plot_0', type: 'line' }],

      defaults: {
        styles: {
          plot_0: {
            linestyle: 0,
            visible: true,
            linewidth: 2,
            plottype: 2, // line
            trackPrice: false,
            color: '#FF9800',
          },
        },
        inputs: {
          length: 10,
          smooth: true,
        },
      },

      styles: {
        plot_0: {
          title: 'Weekly EMA',
          histogramBase: 0,
        },
      },

      // The order here is the index used by inputCallback() in main().
      inputs: [
        {
          id: 'length',
          name: 'Length',
          defval: 10,
          type: 'integer',
          min: 1,
          max: 500,
        },
        {
          id: 'smooth',
          name: 'Smooth across the week (no Friday-Monday jump)',
          defval: true,
          type: 'bool',
        },
      ],
    },

    constructor: function () {
      this.init = function (ctx, inputCallback) {
        this._context = ctx;
        this._input = inputCallback;

        // Secondary series (index 1): same ticker, weekly resolution.
        ctx.new_sym(PineJS.Std.ticker(ctx), '1W');
      };

      this.main = function (ctx, inputCallback) {
        this._context = ctx;
        this._input = inputCallback;

        var length = inputCallback(0);
        var smooth = inputCallback(1);

        // --- Main series (daily): its times and close ---
        ctx.select_sym(0);
        var mainTime = ctx.new_var(ctx.symbol.time);
        var dailyClose = PineJS.Std.close(ctx);

        // --- Secondary series (weekly): EMA of weekly closes ---
        ctx.select_sym(1);
        var weeklyTime = ctx.new_var(ctx.symbol.time);
        var weeklyClose = ctx.new_var(PineJS.Std.close(ctx));
        var weeklyEma = ctx.new_var(PineJS.Std.ema(weeklyClose, length, ctx));

        // EMA of the previous weekly bar. Mapping this one onto daily bars
        // means every daily bar in week W sees the EMA as of the end of week
        // W-1, i.e. a value that was fully known at the time (no look-ahead).
        var prevWeeklyEma = ctx.new_var(weeklyEma.get(1));

        // Map weekly values onto daily bars. Mode 1 is "continuous" mapping
        // (as in the docs' "Requesting data for another ticker" example):
        // each weekly value is held across all daily bars until the next
        // weekly bar starts.
        var adopted = prevWeeklyEma.adopt(weeklyTime, mainTime, 1);

        // Back to the main series before returning.
        ctx.select_sym(0);

        // The adopt() above can land on only ONE daily bar per week (which is
        // what produced disconnected dashes). Forward-fill: when there is no
        // new weekly value on this bar, reuse the one from the previous bar,
        // so the value is held for the whole week and the line is connected.
        var held = ctx.new_var();
        var lastCompletedWeekEma = isNaN(adopted) ? held.get(1) : adopted;
        held.set(lastCompletedWeekEma);

        // Weekly EMA recursion, with this bar's close standing in for the week's
        // close:   weekEma = base + a * (close - base),   a = 2 / (n + 1),
        // where base = EMA of the last completed week.
        //
        // Applying the whole weekly move (a * (close - base)) on Monday makes the
        // line jump between Friday and Monday, especially in a strong trend. So
        // the move is spread over the trading week instead:
        //   value = base + f * alpha * (close - base)
        // with f = 1/5 on Monday ... 5/5 on Friday. On Friday f = 1, so the
        // value is exactly that week's weekly EMA; Monday starts from there and
        // moves only 1/5 of a weekly step, like every other day.
        // (Assumes a Monday-Friday week; with a holiday the last trading day of
        // the week ends slightly short of the full weekly value.)
        // With "smooth" off, f is always 1 (full current-week value each day).
        var result = NaN;
        if (!isNaN(lastCompletedWeekEma)) {
          var alpha = 2 / (length + 1);
          var f = 1;
          if (smooth) {
            // PineJS.Std.dayofweek: Sunday = 1, Monday = 2 ... Friday = 6.
            var dow = PineJS.Std.dayofweek(ctx);
            f = isNaN(dow) ? 1 : Math.min(1, Math.max(0, (dow - 1) / 5));
          }
          result = lastCompletedWeekEma + f * alpha * (dailyClose - lastCompletedWeekEma);
        }

        return [result];
      };
    },
  };
}

// Allow use from both <script> tags and module bundlers.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = weeklyEmaIndicator;
}
