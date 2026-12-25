export type Tone = "info" | "error";

/** A line that retires itself `ms` after it's shown (never, for 0). */
class Notice {
  text = $state("");
  tone = $state<Tone>("info");
  #ms: number;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ms = 0) {
    this.#ms = ms;
  }

  show(text: string, tone: Tone = "info") {
    this.text = text;
    this.tone = tone;
    clearTimeout(this.#timer);
    if (this.#ms) this.#timer = setTimeout(() => (this.text = ""), this.#ms);
  }

  clear() {
    clearTimeout(this.#timer);
    this.text = "";
  }
}

export const notices = {
  // Long enough to read across the room, short enough not to look permanent.
  requests: new Notice(8000),
  upNext: new Notice(8000),
  songbook: new Notice(6000),
  /** Page lines (DESIGN.md › Feedback): why home was bounced to, and what's wrong with this session. */
  home: new Notice(),
  session: new Notice(),
};
