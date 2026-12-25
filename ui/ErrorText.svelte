<!-- `.error`, led by its icon so it never relies on colour (DESIGN.md › Feedback). -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";

  let {
    id,
    role = "alert",
    hidden = false,
    extraClass = "",
    children,
  }: {
    id?: string;
    role?: "alert" | "status";
    hidden?: boolean;
    extraClass?: string;
    children: Snippet;
  } = $props();
</script>

<p {id} class={["error", extraClass]} {role} {hidden}>
  <Icon name="error" /><span>{@render children()}</span>
</p>
