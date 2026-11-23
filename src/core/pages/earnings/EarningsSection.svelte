<script lang="ts">
  import type { Snippet } from "svelte";
  import {
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
  } from "@ui-sdk/svelte/accordion";

  interface Props {
    dateKey: string;
    title: string;
    count: number;
    children: Snippet;
  }

  let { dateKey, title, count, children }: Props = $props();
</script>

<AccordionItem value={dateKey} class="atlas-earnings__section-item">
  <div class="atlas-watchlist__section-wrap atlas-earnings__section-wrap">
    <AccordionHeader>
      <AccordionTrigger class="atlas-watchlist__section atlas-earnings__section">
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
          <span class="atlas-earnings__section-title">{title}</span>
          <span class="atlas-earnings__section-count">{count}</span>
        </span>
      </AccordionTrigger>
    </AccordionHeader>
  </div>

  <AccordionPanel class="atlas-watchlist__section-panel">
    {@render children()}
  </AccordionPanel>
</AccordionItem>
