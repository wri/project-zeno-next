/**
 * Whether voice dictation can work here. Brave and Opera ship
 * `webkitSpeechRecognition` but have no speech service behind it, so every
 * take ends in a network error: the mic would only ever lead to the error
 * panel, so they count as unsupported, like Firefox.
 */
export function canDictate(
  hasRecognition: boolean,
  userAgent: string,
  isBrave: boolean
): boolean {
  return hasRecognition && !isBrave && !/\bOPR\//.test(userAgent);
}
