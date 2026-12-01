/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Unset in production builds. CI sets "preview" for PR previews (README > Test data). */
  readonly VITE_FIRESTORE_DATABASE?: string;
}
