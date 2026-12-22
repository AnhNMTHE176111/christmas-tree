/**
 * Default background music (plan 02 §Nhạc, plan 08). Copy these into `content.music` when wiring.
 *
 * Source: "Jingle Bells Calm" by Kevin MacLeod (incompetech.com), downloaded from
 * https://incompetech.com/music/royalty-free/mp3-royaltyfree/Jingle%20Bells%20Calm.mp3
 * License: Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/).
 * Changes: trimmed 0.6 s – 137.2 s (removed leading/trailing silence), +11 dB gain, re-encoded to
 * 96 kbps MP3 (1.6 MB). TODO(owner): replace public/audio/bgm.mp3 with your own track if you like
 * (then update the credit and loop points, or delete loopStart/loopEnd to loop the whole file).
 */
export const BGM_CREDIT = 'Nhạc: "Jingle Bells Calm" – Kevin MacLeod (incompetech.com) · CC BY 4.0';

/** Full attribution in the form incompetech asks for. */
export const BGM_CREDIT_FULL =
  '"Jingle Bells Calm" Kevin MacLeod (incompetech.com)\n' +
  'Licensed under Creative Commons: By Attribution 4.0 License\n' +
  'http://creativecommons.org/licenses/by/4.0/';

/**
 * Loop points (seconds) in public/audio/bgm.mp3: skip the 3.3 s intro + its 0.6 s rest, and end just
 * before the final silence so the loop has no audible gap (Howler sprite, plan 08).
 */
export const BGM_LOOP_START = 3.85;
export const BGM_LOOP_END = 136.4;
