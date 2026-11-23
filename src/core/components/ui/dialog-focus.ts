/**
 * ui-sdk traps Tab inside a modal dialog with a listener on its own document.
 * Atlas pages render into the chart iframe, but the component code runs in the
 * top-level realm, so that trap never sees the iframe's focus and Tab walks out
 * into the chart. Wrap Tab at the iframe document instead.
 *
 * Only the ends of the tab order are intercepted: the browser still moves
 * focus between the fields, and the first or last control wraps.
 */
export function installDialogFocusTrap(doc: Document): void {
  if (doc.documentElement.dataset.atlasDialogFocus !== undefined) return;
  doc.documentElement.dataset.atlasDialogFocus = "";

  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Tab" || event.defaultPrevented) return;

      const dialogs = [...doc.querySelectorAll<HTMLElement>('[data-slot="dialog-content"]')].filter(
        (element) => element.getBoundingClientRect().width > 0,
      );
      if (!dialogs.length) return;

      // A nested dialog stacks above its parent; only the top one holds focus.
      let dialog = dialogs[0]!;
      let stack = Number.NEGATIVE_INFINITY;
      for (const candidate of dialogs) {
        const value = Number(getComputedStyle(candidate).getPropertyValue("--dialog-stack")) || 0;
        if (value >= stack) {
          stack = value;
          dialog = candidate;
        }
      }

      const focusables = [
        ...dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ].filter(
        (element) =>
          element.getBoundingClientRect().width > 0 &&
          element.getAttribute("aria-hidden") !== "true",
      );

      const first = focusables[0];
      const last = focusables.at(-1);
      if (!first || !last) return;

      const active = doc.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    },
    true,
  );
}
