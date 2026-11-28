<script lang="ts">
  import Icon from "./Icon.svelte";
  import { SUPPORT_URL } from "./support.js";

  let { ondismiss }: { ondismiss: () => void } = $props();
</script>

<section id="support-note" class="support-note" aria-labelledby="support-note-title">
  <div class="support-note-head">
    <span class="support-note-icon"><Icon name="support" /></span>
    <div>
      <h2 id="support-note-title" class="support-note-title">Enjoying the night?</h2>
      <p class="support-note-text">
        Ukulele Tuesday is run by volunteers in their free time. If you’d like to chip in, it goes
        on house ukes and sound gear.
      </p>
    </div>
  </div>
  <div class="support-note-actions">
    <a
      id="support-note-link"
      class="btn btn-soft"
      href={SUPPORT_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chip in €3 on Buy Me a Coffee, opens in a new tab"
    >
      Chip in €3<Icon name="external" />
    </a>
    <button id="support-note-dismiss" class="link-button" type="button" onclick={ondismiss}>
      Not now
    </button>
  </div>
</section>
