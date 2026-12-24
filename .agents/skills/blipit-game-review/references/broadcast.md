# 3D Broadcast

Judge every item twice: in the normal broadcast shots, and up close with `--close`. Compare with real games as you know them, or with openly licensed photos. Never use another team's footage in the game.

Many small faults show in fewer than one play in a hundred. Broadcast code and tests now live under `packages/broadcast/` after #536 merged. Find regression tests through `docs/repo-layout.md` and the package README in the checked-out commit; trust a whole-game count over three films, and ask for a test when a finding has none.

## People

- **Feet:** planted feet stay planted. No sliding, no snapping into the first step, no turning on the spot without steps.
- **Joints:** knees and elbows bend the way they can. Watch hard turns at the bags, slides, dives and the moment one movement becomes the next.
- **Hands:** fingers around the bat and the ball, glove open toward the ball, bat in the right hand.
- **Standing around:** weight shifts, looking about, ready before each pitch. Nobody frozen, nobody in step with a neighbor, no arms held away from the body.
- **Coming and going:** everyone walks or jogs on and off. Nobody appears, vanishes, stops dead or spins round.
- **Faces, bodies, clothes:** no twins on a team, athletes' builds, cloth that folds, caps and helmets that sit on the head. Expressions fit the moment.

## Ball and play

- The ball leaves the hand, meets the bat, enters the glove and touches the ground. It passes through none of them.
- Fielders take a sensible path, the right one makes the play, others back up and cover bases.
- On a tag play, slide, tag and call come in that order. On a force, the ball beats the foot to the bag. A safe runner ends on the bag.
- Rough real timings: a pitch takes 0.4 to 0.5 s to the plate; home to first a little over 4 s; catcher to second about 2 s; a home run trot 20 to 25 s.

## Cameras

- You always know where the ball is, and someone is in the picture. Nobody blocks the close-up.
- Cuts have a reason and come back before the pitch. No snap zooms, no sudden pans, no two crowd shots in a row.
- Replays show the moment that mattered.
- Works in an upright phone picture as well as a wide one.

## Nothing early

Before the result is known (white times on a film sheet), nothing gives it away: scorebug, log, stats, booth, crowd, celebrations, camera choice, or a player already walking off.

## Park and light

- Whites look white in the sun, shadows match the sun, night looks lit. Grass, dirt and chalk look used.
- Fans differ, overlap, slouch, react a moment apart, cheer for the right team. No one splits, floats or loses hands.
- Dugouts are full and alive.

## Overlay

- A normal TV corner score box, never a full-width bar. Cards never hide the batter, the ball or a decision.
- Buttons fit a small phone. New ones go in the "More" list.
- Nothing over the picture animates `transform` or `opacity`; it froze the picture for 0.3 s on a real PC.

## Sound

You cannot hear it. Check what you can and pass the rest on:

- Each sound comes with its action, and stops with pause, skip and leaving the page.
- The stadium announcer is clearly in the stadium: echoing and formal. The booth is close and relaxed. "Now batting" and "ladies and gentlemen" belong to the stadium.
- Read a few innings of the booth's lines: true to the game, no repeats, nothing given away early.
- Name the clips the owner should listen to, with links.

## Speed and size

- Software drawing says nothing about frame rate. Ask for a run on a real PC and phone when the change draws more, and say so under "Not judged".
- Note how many bytes the change adds. Nothing 3D loads until 3D is opened. It works offline after that.
