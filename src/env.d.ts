/// <reference types="vite/client" />

// Photos are imported as `./images/name.jpg?photo`; vite.config.ts expands `photo`
// into responsive AVIF sources with a JPEG fallback (vite-imagetools `as=picture`).
declare module "*?photo" {
  const picture: import("./types/trip").Picture;
  export default picture;
}

declare module "@trip/theme.css";
