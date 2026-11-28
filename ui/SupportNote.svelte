<script lang="ts">
  import Icon from "./Icon.svelte";
  import { SUPPORT_URL } from "./support.js";

  let { ondismiss }: { ondismiss: () => void } = $props();
</script>

<section id="support-note" class="support-note callout" aria-labelledby="support-note-label">
  <p id="support-note-label" class="eyebrow">Thanks for joining in</p>
  <p class="support-note-text">
    Requests are free and always will be. If you’d like to help keep Ukulele Tuesday going, you can
    buy us a coffee.
  </p>
  <div class="support-note-actions">
    <a
      id="support-note-link"
      class="link-button"
      href={SUPPORT_URL}
      target="_blank"
      rel="noopener noreferrer"
    >
      Buy us a coffee<Icon name="forward" />
    </a>
    <button id="support-note-dismiss" class="link-button" type="button" onclick={ondismiss}>
      Not now
    </button>
  </div>
</section>
