// Off hides the UI only: the `listed` flag, sessionIndex and the rules stay live,
// so flipping one back needs no data change.
export const features = {
  /** The Visibility picker on New session and the share panel. */
  unlistedSessions: false,
  /** Runner-up matches as one-tap chips in scan review, on rows that aren't a clean match. */
  reviewSuggestions: true,
  /** Copy and Download on Up next and the recap. Off: needs a rework, and may go for a Firestore sync (#265). */
  exportButtons: false,
  /** The room's Buy Me a Coffee note, after someone has asked for or backed a tune (#84). */
  supportNote: true,
  /** Organisers add tunes only on the request link's schedule, like the room. */
  organiserAddSchedule: true,
  /** An organiser's Add a tune lands at the bottom of Up next, not in Requests. Scans still go to Requests. */
  organiserAddsToUpNext: false,
  /** One karaoke-style queue: Up next, then unarranged requests, in arrival order (#277). Developer tools can turn it off per device. */
  singleQueue: true,
  /** The songbook's Newest first switch, from the book's changes.json. Shows only once the API sends dates. */
  songbookNewestFirst: true,
};
