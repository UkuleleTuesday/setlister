<script lang="ts">
  import Sheet from "./Sheet.svelte";
  import { registerWithKey } from "./organiser.svelte.js";
  import { organiserStatus } from "./organiser-status.svelte.js";
  import { TEST_ORGANISER_KEY } from "./test-data.js";

  let { onclose }: { onclose: () => void } = $props();

  function organise() {
    onclose();
    registerWithKey(TEST_ORGANISER_KEY);
  }
</script>

<Sheet id="test-data-sheet" labelledby="test-data-title" {onclose}>
  <h2 id="test-data-title">A test version of Setlister</h2>
  <p class="note">
    Everything here is test data, kept apart from the club’s real nights. Try anything: you can’t
    break a real one.
  </p>
  {#if organiserStatus.isOrganiser}
    <p class="note">You’re an organiser here.</p>
  {/if}
  <div class="actions">
    {#if !organiserStatus.isOrganiser}
      <button id="test-data-organise" class="btn btn-primary" type="button" onclick={organise}>
        Be an organiser here
      </button>
    {/if}
    <button id="test-data-close" class="btn btn-soft" type="button" onclick={onclose}>Close</button>
  </div>
</Sheet>
