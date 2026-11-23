<script lang="ts">
  import type { Snippet } from "svelte";
  import {
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
  } from "@ui-sdk/svelte/accordion";

  interface Props {
    sectionKey: string;
    title: string;
    onDelete: (key: string) => void;
    children: Snippet;
  }

  let { sectionKey, title, onDelete, children }: Props = $props();

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== "Delete" && event.key !== "Backspace") return;
    event.preventDefault();
    event.stopPropagation();
    onDelete(sectionKey);
  }
</script>

<AccordionItem value={sectionKey} class="atlas-watchlist__section-item">
  <div class="atlas-watchlist__section-wrap">
    <AccordionHeader>
      <AccordionTrigger class="atlas-watchlist__section" onkeydown={onKeydown}>
        <span class="atlas-watchlist__section-label">
          <svg class="atlas-watchlist__chevron" viewBox="0 0 12 12" aria-hidden="true">
            <path
              d="M3 4.5 6 7.5 9 4.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
          </svg>
          <span>{title}</span>
        </span>
      </AccordionTrigger>
    </AccordionHeader>

    <button
      class="atlas-watchlist__row-delete"
      type="button"
      tabindex="-1"
      title="Delete section"
      aria-label={`Delete section ${title}`}
      onclick={() => onDelete(sectionKey)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3.5 4.5h9M6 4.5V3h4v1.5M5 4.5l.5 8h5l.5-8M7 7v3.5M9 7v3.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>
  </div>

  <AccordionPanel class="atlas-watchlist__section-panel">
    {@render children()}
  </AccordionPanel>
</AccordionItem>
