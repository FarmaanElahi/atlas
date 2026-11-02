const NAVIGATION_KEYS = ["ArrowDown", "ArrowUp", "Home", "End"];

/**
 * Move focus within a flat row list. Returns the next row, or null when the key
 * is not a navigation key or the current row is not inside the container.
 */
export function navigateTableRows(
  event: KeyboardEvent,
  options: { containerSelector: string; rowSelector: string },
): HTMLElement | null {
  if (!NAVIGATION_KEYS.includes(event.key)) return null;

  const current = event.currentTarget as HTMLElement | null;
  const container = current?.closest(options.containerSelector);
  if (!current || !container) return null;

  const rows = [...container.querySelectorAll<HTMLElement>(options.rowSelector)];
  if (!rows.length) return null;

  const index = rows.indexOf(current);
  let next = index;

  if (event.key === "ArrowDown") next = index < 0 ? 0 : Math.min(index + 1, rows.length - 1);
  else if (event.key === "ArrowUp") next = index <= 0 ? 0 : index - 1;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = rows.length - 1;

  event.preventDefault();
  event.stopPropagation();
  return rows[next] ?? null;
}
