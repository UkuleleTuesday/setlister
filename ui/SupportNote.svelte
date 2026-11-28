<script lang="ts">
  import Icon from "./Icon.svelte";
  import { SUPPORT_URL } from "./support.js";

  let { ondismiss }: { ondismiss: () => void } = $props();
</script>

<section id="support-note" class="aside" aria-labelledby="support-note-title">
  <h2 id="support-note-title" class="aside-title">
    <Icon name="support" />Enjoying the night?
  </h2>
  <p class="aside-text">
    Ukulele Tuesday is run by volunteers in their free time. If you’d like to chip in, it goes on
    house ukes and sound gear.
  </p>
  <div class="aside-actions">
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
