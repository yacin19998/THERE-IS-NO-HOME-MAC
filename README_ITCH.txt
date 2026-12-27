THERE IS NO HOME - Chapter: The Return. Upload this ZIP to itch.io as an HTML5 game ("This file will be played in the browser").
index.html is at the ZIP root. Everything is local; no internet needed.
Three.js (MIT) is included in libs/three/.

Monster: THE RABBIT (js/rabbitMonster.js + js/rabbit/*). Built entirely in code, so there are no model or texture files to load.

=====================================================================
CHAPTER 1 EXPANSION - "THE LOWER LEVELS"
=====================================================================
The original game is unchanged up to the closing security shutter (z = -62). From there the chapter now continues
through four new areas and three new Rabbit chases, ending with a longer finale and a cliffhanger.

New files: js/level2.js (rooms, doors, nav), js/puzzles2.js (story, puzzles, chases, checkpoints/retry restore).
Changed: monsterAI.js (hiding is not fully safe, batterable doors, no back-tracking), puzzles.js, main.js, ui.js,
cinematics.js (finale), world.js, level.js, config.js, index.html, style.css.

Route (spoilers):
 1. Lounge (west of the corridor): night security log + crossed-out note + stopped wall clock = keypad code 2345
    (the log says the code is the time of the last incident, 24 h, no colon: 23:45. "1017" is a decoy that was tried and failed).
    The teddy bear on the west shelf hides the Level-2 keycard.
 2. Security office (keypad door): control board CB-7, freight-elevator override key, subject file.
 3. Toy Testing Gallery: symbol console. The plaque gives the order Sun, Moon, Heart, Star. Taking the relay (R-2) springs
    the trap: lights die, entrance slams, a rack drops across the south aisle, the Rabbit breaks in.
    CHASE 2 (dark): run the ring of racks to the green EXIT sign and hold E on the emergency bar.
 4. Generator room (keycard door): seat board + relay in the panel, wire it: red 3, blue 1, yellow 4, green 2
    (restart sheet on the desk). Start the generator (the freight key must already be in your pocket).
    CHASE 3: alarm + lockdown shutter; the Rabbit runs for the noise. Hold E at the override panel (3.5 s), duck through.
 5. Freight elevator: use the call panel with the key. CHASE 4: 30 s until the cab arrives; the Rabbit batters the shutter
    open and hunts you in the freight bay. Use the columns and the locker. Get in the cab and press the button.
 6. Finale and cliffhanger.

Rabbit AI additions: patrols the lower corridors in the background, investigates noises (keypad buzz, running, tapes),
searches when it loses you, will rattle (warning) and then open the locker you hide in if it lingers next to it.
Shutters and the emergency door are hammered; sealed ones make it give up and return to its patrol.

Checkpoints (autosave): reception, terminal, hall, panel, power, research, corridor, press, keypad, gen_door,
booth, gallery_exit, gen_wired, lockdown, elevator. Puzzle progress, items and opened doors persist across a retry;
chase triggers replay from before the trigger. The Rabbit is never placed on or next to the player on retry.

Also fixed: the research-room blueprint decal threw a WebGL texture error in the original (a texture wrapped twice).

MOBILE (Android / iOS, landscape): left thumb = move (push to the outer ring to run), drag the right side = look,
USE = interact (hold for timed actions), JUMP, CROUCH (toggle), LIGHT = flashlight, II = pause. PC controls are unchanged.
On iPhone, "Add to Home Screen" gives a full-screen view.
