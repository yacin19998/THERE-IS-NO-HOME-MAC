// Shared constants: quality presets, default settings, story documents.

export const QUALITY = {
  low:    { pixelRatio: 1,   shadows: 'off',    rain: 500,  lights: 4, aa: false, aniso: 1, dust: 0,   shafts: false, env: false },
  medium: { pixelRatio: 1.5, shadows: 'medium', rain: 1400, lights: 6, aa: true,  aniso: 4, dust: 120, shafts: false, env: true },
  high:   { pixelRatio: 2,   shadows: 'high',   rain: 2800, lights: 8, aa: true,  aniso: 8, dust: 260, shafts: true,  env: true },
};
export const SHADOW_SIZES = { off: 0, low: 512, medium: 1024, high: 2048 };

export const DEFAULTS = {
  sensitivity: 1, master: 0.8, sfx: 1, brightness: 1, resScale: 1,
  quality: 'medium', shadows: 'medium', voice: true,
};

// Player start + objective text per story stage
export const START = { x: 0, z: 46, yaw: 0 };

export const OBJECTIVES = {
  enter:   'Find a way into the factory.',
  badge:   'Search the reception. Someone left in a hurry.',
  terminal:'Find a working terminal and use the badge.',
  hall:    'Power is back in part of the factory. Find a way through the production floor.',
  fuse:    'Find the missing fuse (F-7).',
  panel:   'Put the fuse in the electrical panel on the east wall.',
  levers:  'Restore power with the breakers. Check the maintenance note for the order.',
  research:'Something opened in the west wall. Investigate.',
  recording:'Listen to the recording.',
  escape:  'Get out. Find the elevator.',
  button:  'Use the elevator.',
  // ---- expansion: lower corridors
  lower:   'The security door held. Find a way to the freight elevator through the lower corridors.',
  power:   'The elevator is dead. Restore power at the generator room (it needs a Level 2 keycard).',
  parts:   'The generator is missing a control board and a relay. Search the security office and the testing gallery.',
  parts_b: 'The generator is still missing the control board (security office).',
  parts_r: 'The generator is still missing the relay (toy testing gallery).',
  install: 'Install the parts in the generator room and start it.',
  lockdown:'LOCKDOWN. Override the security door by the freight elevator before it finds you.',
  key:     'The elevator needs the override key. Search the security office.',
  call:    'Call the freight elevator. Then survive until it arrives.',
  board:   'Get into the cab and press the button.',
};

// Hints shown by interactables that are not ready yet
export const SEC_CODE = '2345';
export const SYMBOL_ORDER = ['sun', 'moon', 'heart', 'star'];
export const WIRING = { red: 3, blue: 1, yellow: 4, green: 2 };

export const DOCS = {
  memo_voss: {
    title: 'INTERNAL MEMO - DR. A. VOSS',
    text: `TO: All Division Heads
RE: Everplay, Phase 2

Winter line production is unchanged. Hall 2 stays on schedule.

Division C is NOT to be discussed with floor staff. Sublevel access is revoked for everyone without my signature.

Parent complaints are to be answered with the standard statement: the toys are working as designed.

The Board wants the complaints gone by Christmas. They will be.

- A.V.`,
  },
  photo_staff: {
    title: 'FRAMED PHOTOGRAPH',
    text: 'WONDERLAND FAMILY DAY - OCTOBER 17, 2024\n\nSomeone has scratched out several faces. A small girl in a yellow raincoat stands at the edge of the frame, holding a toy rabbit.\n\nShe is the only one not looking at the camera.\n\nOn the back, in pencil: "Aml wants to open the rabbit up to see how it thinks. Yacin says let her."',
    image: 'photo',
  },
  drawing: {
    title: 'CHILD\'S DRAWING',
    text: 'Crayon on paper. A very tall blue figure holds hands with a small girl.\n\nAt the bottom, in a child\'s handwriting: "ME AND MR. GRIN. HE IS NICE WHEN NOBODY LOOKS."\n\nOn the back, in tidy block capitals: "HE ANSWERS QUESTIONS I NEVER TAUGHT HIM."',
    image: 'drawing',
  },
  note_fuses: {
    title: 'MAINTENANCE NOTE - M. OKAFOR',
    text: `ELECTRICAL - HALL 2

If the lights trip again:

1) Seat fuse F-7 in the panel.
2) Breakers in this order: 2 (LIGHTING), 3 (DRIVES), then 1 (MAIN).

Never start with MAIN. It blows the fuse.`,
  },
  reed_file: {
    title: 'PROJECT EVERPLAY - SUBJECT 001',
    text: `SUBJECT 001 - MR. GRIN
LEAD ENGINEER: THOMAS REED
STATUS: BEHAVIOUR UNEXPLAINED

First-generation Everplay companion. Adaptive learning core, trained on child interaction logs.
Voice module not yet adapted.
Unit repeats one phrase unprompted: "let me out".
The phrase is in no script and no training set.
Facial expression fixed since assembly. Firmware correction has no effect.

Reed's note: "I have checked every build. I cannot find where it learned this."`,
    image: 'grin',
  },
  // ---------------------------------------------------------------- expansion documents
  log_incident: {
    title: 'NIGHT SECURITY LOG - M. OKAFOR',
    text: `FAMILY DAY - 10/17/2024

19:00  Visitors leaving. Buses late.
21:30  Voss orders Division C sealed. Not by me.
22:15  Children still on site. Nobody can find the buses.
22:50  Remaining units gathered for the burn. Count is two short.
23:45  MAIN BREAKER TRIPPED. All comms lost. Doors held.

Logging it the way Voss wants it.

NOTE TO SELF: Voss' rule for every office door code: the time of the LAST incident of the night. 24-hour clock, no colon. He thinks nobody reads the log.`,
  },
  note_crossed: {
    title: 'PINNED NOTE',
    text: `Tried the date. 1017.
Door buzzed red.
Voss isn't that lazy.

- Dev (night shift)`,
  },
  note_diary: {
    title: 'M. OKAFOR - PERSONAL',
    text: `I found a little girl hiding in the end locker of the lounge. Yellow raincoat. She wouldn't tell me where her parents were.

She said her name was Aml. Her father is Yacin, from the software team. She had a screwdriver and one of the little circuit boards, and said she had found something in the toys' code and had to tell him.

She said the big bunny was looking for her. She said it only likes to play when you run.

I told her to stay put and keep quiet. I went to find help.

I took the key and locked the door behind me. God forgive me if that was wrong.`,
  },
  subject_002: {
    title: 'PROJECT EVERPLAY - SUBJECT 002',
    text: `SUBJECT 002 - REDACTED
DESIGNATION: BUNNY
STATUS: ACTIVE - UNSTABLE

Behaviour has drifted far outside its profile. Rollbacks change nothing. Cause unknown.
Subject does not respond to staff. It responds to children.

Containment: Division C, sublevel. Do not make eye contact with the facial seam.
Do not run. Running is interpreted as play.

Subject 001 appears to keep it company.
Whether that is protection or supervision is not established.`,
  },
  wiring_gen: {
    title: 'GEN-1 CONTROL WIRING - OKAFOR',
    text: `GENERATOR 1 - RESTART SHEET

Seat the CONTROL BOARD (CB-7) and the RELAY (R-2) first.
Then wire the board to the relay terminals:

   RED     ->  terminal 3
   BLUE    ->  terminal 1
   YELLOW  ->  terminal 4
   GREEN   ->  terminal 2

Wrong order and the board burns out. Do not start it under load.
Starting it wakes the whole building. You have been warned.`,
  },
  rhyme_gallery: {
    title: 'PLAQUE - THE WAKE-UP SONG',
    text: `Every toy wakes in turn when the sound box plays.

   The Star is never first to wake.
   The Moon always follows the Sun.
   The Heart goes third, for goodness sake.
   And when all four have shone, we're done.

Press the four sleepers in the order they wake.`,
  },
  card_note: {
    title: 'TAG ON THE TEDDY',
    text: `"MR. BUTTONS - HANDS OFF"

Something hard is sewn into his belly. A stiff plastic edge shows through a torn stitch.`,
  },
  ending_note: {
    title: 'SCRAP OF PAPER',
    text: `Scratched in crayon on the back of a Family Day poster:

"The bunny is nice when nobody runs."`,
  },
};

export const SECURITY_TERMINAL_LINES = [
  'WONDERLAND INDUSTRIES  -  FACILITY CONTROL  v2.3',
  '',
  '> BADGE DETECTED: M. OKAFOR / MAINTENANCE',
  '> AUXILIARY POWER ......... RESTORING',
  '> RECEPTION DOORS ......... OK',
  '> HALL 2 CONVEYORS ........ ONLINE',
  '> HALL 2 LIGHTING ......... PARTIAL',
  '> WARNING: FULL POWER REQUIRES FUSE F-7 (NOT FOUND)',
  '',
  '> LAST ENTRY: 10/17/2024  23:45  -  ALL COMMUNICATIONS LOST',
];
