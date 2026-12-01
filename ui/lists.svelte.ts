import { devTools } from "./dev-tools.svelte.js";
import type { DuplicateWhere } from "./dupes.js";
import { exportedRows } from "./export.js";
import { features } from "./features.js";
import { night } from "./night.svelte.js";
import * as presence from "./presence.js";
import { openingSoonNote, organiserLockedNote, requestsClosedNote } from "./request-window.js";
import { session } from "./session.svelte.js";
import type { Row } from "./types.js";
import { organiserStatus } from "./organiser-status.svelte.js";
import { view } from "./view.svelte.js";
import { hasVoted, voteCount } from "./votes.js";

/** The want button's state for one row. */
export interface RowVote {
  count: number;
  mine: boolean;
}

class Lists {
  /** One queue (#277): Up next, then the unarranged requests. Same data, so devices can differ. */
  queue = $derived(features.singleQueue && !devTools.twoLists);
  room = $derived(!organiserStatus.isOrganiser);
  // A View-only link promises the room can only watch. Closing the link
  // doesn't stop the organiser voting.
  votingEnabled = $derived(!this.room || session.link.open);
  // Organisers can't add before requests open either. Editing a past night is
  // the exception: backfilling it is the point.
  addLocked = $derived(
    features.organiserAddSchedule &&
      !this.room &&
      !session.link.organiserOpen &&
      !(session.past && view.editingPast),
  );
  addLockedNote = $derived(organiserLockedNote(session.link.window, session.now));
  // Copying "" or downloading `{rows: []}` would be traps, so export disables.
  exportEmpty = $derived(exportedRows(night.upNext, night.requests).length === 0);
  /** Why the room can't request right now, or "" while it can. */
  roomShutNote = $derived(
    !this.room || session.link.open
      ? ""
      : session.link.soonMinutes === null
        ? requestsClosedNote(session.link.status, session.now)
        : openingSoonNote(session.link.soonMinutes),
  );
}

export const lists = new Lists();

/** In one queue, the unarranged requests are just the end of Up next. */
export function shownWhere(where: DuplicateWhere): DuplicateWhere {
  return lists.queue && where === "requests" ? "upnext" : where;
}

export function rowVote(row: Row): RowVote | null {
  if (!lists.votingEnabled) return null;
  return {
    count: voteCount(night.votes, row.uid),
    mine: hasVoted(night.votes, row.uid, presence.getClientId()),
  };
}
