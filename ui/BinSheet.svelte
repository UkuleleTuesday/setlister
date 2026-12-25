<script lang="ts">
  import Sheet from "./Sheet.svelte";
  import { night } from "./night.svelte.js";
  import { binRow } from "./rows.js";

  let { uid, onclose }: { uid: string; onclose: () => void } = $props();

  const row = $derived([...night.upNext, ...night.requests].find((e) => e.uid === uid));
  const title = $derived(row ? (row.match?.title ?? row.raw_title) : "");

  // A peer binned it first: nothing left to ask about.
  $effect(() => {
    if (!row) onclose();
  });

  function bin() {
    binRow(uid);
    onclose();
  }
</script>

<Sheet id="bin-sheet" labelledby="bin-title" {onclose}>
  <h2 id="bin-title">Bin “{title}”?</h2>
  <p class="note">
    It leaves the list for everyone, thumbs up and all, and there’s no getting it back.
  </p>
  <div class="actions">
    <button id="bin-confirm" class="btn btn-danger" onclick={bin}>Bin tune</button>
    <button id="bin-keep" class="btn btn-soft" onclick={onclose}>Keep it</button>
  </div>
</Sheet>
