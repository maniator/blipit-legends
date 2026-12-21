/** Stories told in pieces, between pitches, and a few quick memories. Format: see ./parse.ts. */
export const STORIES = `
story-goat-1 [goat] break any | J: The outfield in Pickerel Flats had no mower. They had a goat. / W: One goat? For all that grass? / J: Deborah. She worked left to right and would not be rushed. / W: Go on.
story-goat-2 [goat] pitch any after:story-goat-1 | J: So. The goat. First pitch, she's still in left center. / W: Nobody moved her? / J: You try it.
story-goat-3 [goat] pitch any after:story-goat-2 | W: Your goat's in left center. Then what? / J: Line drive in the gap. Deborah lay down on it.
story-goat-4 [goat] pitch any after:story-goat-3 | W: What was the ruling on the goat? / J: Double. Skip argued she was ours. / W: Was she? / J: By August.
story-signs-1 [signs] pitch any | J: Bev Ortega shook me off eleven times in a row once. I only had four signs. / W: So what did you do?
story-signs-2 [signs] pitch any after:story-signs-1 | J: Bev and the eleven shakes. So I put down a thumb. / W: What's a thumb? / J: No idea. Bev nodded.
story-signs-3 [signs] pitch any after:story-signs-2 | W: So Bev nods at the thumb. And? / J: Best pitch I ever caught. / W: But what was it? / J: Well.
story-signs-4 [signs] pitch any after:story-signs-3 | J: I asked Bev for years about that thumb pitch. / W: And? / J: "You're the one who called it."
story-wedding-1 [wedding] break any | J: Our bus died outside a wedding once. Little Harmony. Forty people and a barn. / W: And you're all in uniform. / J: In spikes. The bride comes out and says, can any of you dance?
story-wedding-2 [wedding] pitch any after:story-wedding-1 | W: That wedding. Could anybody dance? / J: Our shortstop. Then Skip made a toast. / W: Oh dear.
story-wedding-3 [wedding] pitch any after:story-wedding-2 | W: Skip's wedding toast. Let's have it. / J: "Marry the bunt, but write to the triple."
story-wedding-4 [wedding] pitch any after:story-wedding-3 | J: That wedding couple still sends me a card. / W: Really? / J: Their daughter writes it. She catches.
story-finger-1 [finger] pitch any | W: That crooked finger. The true story, please. / J: Canoe. / W: Last time it was a vending machine.
story-finger-2 [finger] pitch any after:story-finger-1 | W: Your finger and the canoe. Which lake? / J: No lake. It was on top of the bus. / W: Go on.
story-finger-3 [finger] pitch any after:story-finger-2 | J: The finger? Plain old foul tip. / W: That's the real one? / J: You liked the canoe better.
story-boarding-1 [boarding] break any | J: My first season I rented a room from a Mrs. Pell. Eighty one. Kept a catcher's mitt under her bed. / W: Whose mitt? / J: I asked. She said, finish your peas.
story-boarding-2 [boarding] pitch any after:story-boarding-1 | J: Mrs. Pell's mitt, under the bed. I peeked. / W: You didn't. / J: Nineteen names inside, in ink.
story-boarding-3 [boarding] pitch any after:story-boarding-2 | W: The names in that old mitt. Whose were they? / J: Every catcher who'd had the room. Hers first.
story-boarding-4 [boarding] pitch any after:story-boarding-3 | J: My last day, that mitt was on my pillow. With a pen. / W: You signed it. / J: Took me a while.
story-map-1 [map] pitch any | J: Skip drove us to the wrong town once. There are two Bixbys. / W: You turned around? / J: We played.
story-map-2 [map] pitch any after:story-map-1 | W: In the wrong Bixby, who'd you play? / J: The fire department. In boots. / W: Any good? / J: Very.
story-map-3 [map] pitch any after:story-map-2 | J: We're losing to the Bixby fire department, and the bell goes. / W: No. / J: There went their infield.
story-map-4 [map] pitch any after:story-map-3 | W: So did the fire department win? / J: We went too. I held a hose. Skip called it a rain delay.
story-farewell-1 [farewell] break any | J: I only told one person it was my last game. Bev, in the bullpen. / W: What did Bev say? / J: "Then I'll throw whatever you put down." / W: Bev Ortega said that?
story-farewell-2 [farewell] pitch any after:story-farewell-1 | W: Your last game. Did Bev throw what you called? / J: Eight innings, nodding. I hated it.
story-farewell-3 [farewell] pitch any after:story-farewell-2 | J: Last inning of my last game, two out, I put down a fastball. / W: And Bev? / J: Shook me off. / W: Oh, good.
story-pie-1 [pie] break any | J: In Gooseneck, a home run got you a pie. A whole rhubarb pie, from Mrs. Vance in the stands. / W: I'd have choked up and swung hard. / J: Nobody took a walk in that park. Ever.
story-pie-2 [pie] pitch any after:story-pie-1 | W: Did you ever win a pie in Gooseneck? / J: I hit four homers that year. / W: How many there? / J: Four.
story-pie-3 [pie] pitch any after:story-pie-2 | J: The last pie in Gooseneck? Nobody homered. / W: Who got it? / J: Both teams. We found forks.
story-wire-1 [wire] break any | W: At the farm station I called road games off a wire. Little slips of paper. Never saw a pitch. / J: So what did people hear? / W: A pencil on a cheese box. That was the bat.
story-wire-2 [wire] pitch any after:story-wire-1 | W: So I'm calling a game off the wire, and it dies. Bases full. / J: And? / W: I put a dog on the field.
story-wire-3 [wire] pitch any after:story-wire-2 | J: Your imaginary dog. How long was it loose? / W: Half an hour. People rang in with names.
story-wire-4 [wire] pitch any after:story-wire-3 | W: That dog I invented? A boy came by with a leash. / J: What did you tell him? / W: That it got home.
story-hogs-1 [hogs] pitch any | W: My first words on the radio were the price of hogs. / J: How were hogs? / W: Up a nickel!
story-hogs-2 [hogs] pitch any after:story-hogs-1 | W: Those hogs, up a nickel? Wrong week. / J: Did anyone notice? / W: A man had just sold forty.
story-hogs-3 [hogs] pitch any after:story-hogs-2 | J: The man with forty hogs. Furious? / W: Got my price. Sent me a ham. / J: And the buyer? / W: Moved.
story-wagon-1 [wagon] break any | W: The team bus quit once, so I drove the infield to Tamarack in the Duchess. / J: The whole infield? / W: And a catcher, lying flat in the back. / J: It's always the catcher.
story-wagon-2 [wagon] pitch any after:story-wagon-1 | J: That catcher in the back of the Duchess. Comfy? / W: Asleep. So we parked, went in, and... / J: No.
story-wagon-3 [wagon] pitch any after:story-wagon-2 | J: You left your catcher in the Duchess. Who caught? / W: A dentist. He'd only come for a hot dog.
story-wagon-4 [wagon] pitch any after:story-wagon-3 | W: Fourth inning, the Duchess starts honking. / J: The catcher's up. / W: That horn's never worked since.
story-pressbox-1 [pressbox] pitch any | W: The press box in Dunmore Crossing was a chicken coop. / J: A former coop? / W: Nobody told the chickens.
story-pressbox-2 [pressbox] pitch any after:story-pressbox-1 | W: I had a hen in that press box. Sat on my scorebook for six innings. / J: You let her? / W: She was warm.
story-pressbox-3 [pressbox] pitch any after:story-pressbox-2 | J: That press box hen. Is she how the egg sandwich started? / W: It was a good egg.
story-postcard-1 [postcard] pitch any | W: Dot first wrote to me at the station. A postcard. / J: Fan mail? / W: Four corrections.
story-postcard-2 [postcard] pitch any after:story-postcard-1 | J: What did Dot's first postcard say? / W: That I'd had two men on second since Tuesday. / J: Had you?
story-postcard-3 [postcard] pitch any after:story-postcard-2 | W: Dot's next postcard had nine corrections. / J: You got worse? / W: I'd started making them on purpose.
story-postcard-4 [postcard] pitch any after:story-postcard-3 | J: Does Dot know you made those mistakes on purpose? / W: She does now. / J: Add it to the list, Dot.
story-suitcase-1 [suitcase] break any | W: In Marrow Falls a man came to every game with a suitcase. Bought it its own seat. / J: What was in it? / W: I'm getting there. The usher knew. Now, the usher's name was... / J: Walt.
story-suitcase-2 [suitcase] pitch any after:story-suitcase-1 | J: The suitcase. What was in it? / W: Brown leather. And the usher was, oh, began with an R.
story-suitcase-3 [suitcase] pitch any after:story-suitcase-2 | W: Rudy! The usher was Rudy. / J: And the suitcase? / W: Grew tomatoes like softballs, Rudy.
story-suitcase-4 [suitcase] pitch any after:story-suitcase-3 | J: Walt. The suitcase. / W: Didn't I finish that? / J: You did not. / W: Hm. Well, Rudy would know.
story-transmitter-1 [transmitter] break any | W: I once called nine innings with the transmitter dead. A mouse had got into it. / J: All nine? And nobody told you? / W: I signed off and everything. Thanked the sponsors.
story-transmitter-2 [transmitter] pitch any after:story-transmitter-1 | J: With the transmitter dead, who heard you? / W: Harold did. Mopping the hall. / J: Long hall? / W: Tiny.
story-transmitter-3 [transmitter] pitch any after:story-transmitter-2 | W: Harold, with the mop? He knew I was off the air. / J: Why not say so? / W: He wanted to know who won.
story-bridge-1 [bridge] break any | W: Our old team bus had no reverse. Eleven years, it only went forward. / J: How do you park a thing like that? / W: On a hill, and with friends. / J: You pushed it. / W: I supervised.
story-bridge-2 [bridge] pitch any after:story-bridge-1 | J: That bus with no reverse. What if you missed a turn? / W: We were in a parade once. / J: On purpose?
story-bridge-3 [bridge] pitch any after:story-bridge-2 | W: So, no reverse, and we meet another bus. One lane bridge. / J: Whose bus? / W: The team we were playing.
story-bridge-4 [bridge] pitch any after:story-bridge-3 | J: Two buses, one bridge. Who gave in? / W: We traded buses. / J: And traded back? / W: Theirs had reverse.
memory-ladder [ladder] pitch any | W: I called a game from a ladder once. / J: Who held the ladder? / W: The mayor. He had views on bunting.
memory-sayings [sayings] pitch any | J: Skip Tolliver told me once, "Never salt a borrowed boat." / W: Meaning what? / J: He traded me that Friday.
memory-scoreboard [scoreboard] pitch any | W: The scoreboard in Tarpley only went up to nine. / J: What if you scored ten? / W: Then you had one.
memory-payroll [payroll] pitch any | J: My first ball club had a cat on the payroll. / W: What did it earn? / J: More than me. It could hit.
memory-moth [moth] pitch any | W: I swallowed a moth once, in the middle of a double play. / J: Did you stop? / W: They hadn't.
memory-soup [soup] pitch any | J: Bev Ortega shook me off in a restaurant once. / W: Over what? / J: The soup. Bev was right, too.
memory-singing [singing] pitch any | W: I sang before a game once, in Cobble Corners. / J: Once? / W: They bought a record player.
memory-records [records] pitch any | W: The farm station owned one record. Bird calls. / J: Just the one? / W: I still do a decent wren. / J: No.
memory-motel [motel] pitch any | J: A motel in Sand Fork gave us one key for nine rooms. / W: Which one did it open? / J: The ice machine.
memory-eggs [eggs] pitch any | J: My aunt taught me to catch with raw eggs. / W: Did it work? / J: Soft hands by June. Lots of omelets.
memory-sack [sack] pitch any | W: I forgot my scorebook once. Kept score on a lunch sack. / J: Where is it now? / W: Dot framed it.
memory-crouch [crouch] pitch any | J: First thing I learned to watch was the hitter's back foot. / W: Why? / J: It gets nervous first.
`;
