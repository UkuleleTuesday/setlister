<script lang="ts">
  import ErrorText from "./ErrorText.svelte";
  import Icon from "./Icon.svelte";
  import { devTools } from "./dev-tools.svelte.js";
  import { night } from "./night.svelte.js";
  import { organiserStatus } from "./organiser-status.svelte.js";
  import { registerFromPaste } from "./organiser.svelte.js";
  import { getAnonName } from "./presence.js";
  import { screenLock, screenLockSupported } from "./screen-lock.svelte.js";

  let {
    onName,
    onclose,
    focusName = false,
  }: {
    /** Fires on every keystroke. */
    onName: (name: string) => void;
    onclose: () => void;
    focusName?: boolean;
  } = $props();

  let panel: HTMLDivElement | undefined = $state();
  let nameInput: HTMLInputElement | undefined = $state();

  // What the room sees while the field is empty.
  const anonName = getAnonName();
  const named = $derived(Boolean(night.name.trim()));

  $effect(() => {
    if (focusName) nameInput?.focus();
  });

  // The gear's tap stops propagation in App.svelte, so it toggles instead.
  function onDocumentClick(event: MouseEvent) {
    const target = event.target as Node | null;
    if (target && !panel?.contains(target)) onclose();
  }

  let organiserLink = $state("");
  let organiserLinkBad = $state(false);

  function submitOrganiserLink() {
    organiserLinkBad = !registerFromPaste(organiserLink);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") onclose();
  }
</script>

<svelte:document onclick={onDocumentClick} onkeydown={onKeydown} />

<div
  id="settings-panel"
  class="settings-panel popover"
  role="dialog"
  aria-label="Settings"
  bind:this={panel}
>
  <section class="settings-group">
    <h3 class="eyebrow">You</h3>
    <label class="field">
      <span>Name</span>
      <input
        type="text"
        id="player-name"
        placeholder="e.g. Sam"
        autocomplete="name"
        bind:this={nameInput}
        bind:value={() => night.name, onName}
      />
    </label>
    <p id="player-name-help" class="setting-help">
      {named
        ? "Shown on songs you add, in “Here now” and on nights you start."
        : `Until you add one, the room sees you as ${anonName}.`}
    </p>
    {#if organiserStatus.isOrganiser}
      <p id="organiser-status" class="callout organiser-status">
        <Icon name="check" />Organiser on this device
      </p>
    {/if}
  </section>
  {#if screenLockSupported()}
    <section class="settings-group">
      <h3 class="eyebrow">This phone</h3>
      <label class="setting-row">
        <span class="setting-text">
          Keep the screen on
          <span class="setting-help" id="keep-screen-on-help">
            While the session is active. Uses more battery.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          class="switch"
          id="keep-screen-on-switch"
          aria-describedby="keep-screen-on-help"
          checked={screenLock.keepOn}
          onchange={(event) => screenLock.set(event.currentTarget.checked)}
        />
      </label>
    </section>
  {/if}
  {#if !organiserStatus.isOrganiser}
    <details class="disclosure" id="organiser-setting">
      <summary>Organisers<Icon name="chevron" extraClass="disclosure-chevron" /></summary>
      <label class="field">
        <span>Paste your organiser link</span>
        <input
          type="text"
          id="organiser-link"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="go"
          placeholder="https://…#organise=…"
          bind:value={organiserLink}
          oninput={() => (organiserLinkBad = false)}
          onkeydown={(event) => {
            if (event.key === "Enter") submitOrganiserLink();
          }}
        />
      </label>
      {#if organiserLinkBad}
        <ErrorText>That doesn’t look like an organiser link.</ErrorText>
      {/if}
      <div class="actions">
        <button
          id="organiser-link-register"
          class="btn btn-soft"
          disabled={!organiserLink.trim()}
          onclick={submitOrganiserLink}
        >
          Register
        </button>
      </div>
      <p class="note">
        Use this if Setlister lives on your home screen: links from the chat open in your browser
        instead.
      </p>
    </details>
  {/if}
  {#if devTools.unlocked}
    <section id="dev-tools" class="settings-group">
      <h3 class="eyebrow">Developer tools</h3>
      <label class="setting-row">
        <span class="setting-text">
          Always show the support note
          <span class="setting-help" id="force-support-help">
            On every live night on this device, whatever it has done.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          class="switch"
          id="force-support-switch"
          aria-describedby="force-support-help"
          checked={devTools.forceSupportNote}
          onchange={(event) => devTools.setForceSupportNote(event.currentTarget.checked)}
        />
      </label>
      <label class="setting-row">
        <span class="setting-text">
          One queue
          <span class="setting-help" id="single-queue-help">
            Up next and Requests as one list, on this device. Trial for the organisers.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          class="switch"
          id="single-queue-switch"
          aria-describedby="single-queue-help"
          checked={devTools.singleQueue}
          onchange={(event) => devTools.setSingleQueue(event.currentTarget.checked)}
        />
      </label>
      <button id="dev-tools-hide" class="link-button" type="button" onclick={() => devTools.lock()}>
        Hide developer tools
      </button>
    </section>
  {/if}
</div>
