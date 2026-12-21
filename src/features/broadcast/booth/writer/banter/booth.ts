/** Life in the booth: food, props, superstition, partners teasing. Format: see ./parse.ts. */
export const BOOTH = `
booth-thermos-coffee [thermos] pitch any | J: What's in the thermos? / W: Coffee. / J: I've never once smelled coffee.
booth-thermos-spoon [thermos] break any after:booth-thermos-coffee | J: Why do you have a spoon? / W: For the coffee. In the thermos. / J: There's a noodle on it. / W: That's an old noodle. / J: That doesn't help you.
booth-thermos-confession [thermos] pitch late after:booth-thermos-spoon | W: It's soup. / J: What is? / W: The thermos. Dot's idea. Let's move along.
booth-chair-sinking [chair] pitch any | W: Is this chair sinking? / J: Oh, thank goodness. I thought you were sad.
booth-chair-lower [chair] break any after:booth-chair-sinking | W: How low is this chair now? / J: I can see hair and a pencil. / W: I've still got the plate. / J: Over the desk? / W: Between the microphone and your nachos. Don't eat the left side.
booth-pen-grip [pens] pitch any | W: Somebody left a new pen on my side. / J: That's from me. / W: It's got a grip on it, Josie.
booth-pen-using [pens] break any after:booth-pen-grip | J: That's the pen I gave you. / W: Mine ran out. / J: And? / W: The grip's all right. / J: I'm writing that down. / W: With what? I've got the pen.
booth-book-mustard [scorebook] pitch any not:mustard-diamond | J: What's this mark in your scorebook? / W: Mustard. / J: You've got it down as a groundout.
booth-duck-found [doodle] pitch any | W: There's a duck in my scorebook. / J: Is there. / W: In ink.
booth-duck-catcher [doodle] pitch any after:booth-duck-found | J: About that duck in your book. / W: Go on. / J: It's a catcher.
booth-duck-number [doodle] break any after:booth-duck-catcher | J: You gave my duck a number. / W: You said it was a catcher. Catchers have numbers. / J: Why eight? / W: There was a little snowman there. I used that. / J: That was the umpire.
booth-score-k [scorebook] break any | W: Know why a strikeout's a K? / J: S was taken. / W: By the sacrifice. That's right. Who told you? / J: Nobody. I figured somebody got there first.
booth-dot-index [dot] pitch any | W: Dot's list of my mistakes has an index now. / J: What's under B? / W: Balks. And Barbara.
booth-dot-barbara [dot] break any after:booth-dot-index | J: Who's Barbara? / W: What? / J: On Dot's list. Under B. / W: Dot's sister. I called her Brenda. / J: Once? / W: At her wedding. I had the microphone.
booth-cat-chair [cat] break any | J: Dot called. You left the porch door open. / W: Was she upset? / J: There's a cat in your armchair. / W: We don't have a cat. / J: I'd take that up with the cat.
booth-cat-facing [cat] pitch any after:booth-cat-chair | W: Any word on the cat? / J: Still in your armchair. / W: Which way's it facing? / J: The radio.
booth-cat-name [cat] break late after:booth-cat-facing | J: Dot's named that cat. / W: Then it's staying. What'd she name it? / J: Walt. / W: After me? / J: It talks all through supper and it won't get out of the chair.
booth-wagon-sound [wagon] pitch any | W: The Duchess made a new sound on the way in. / J: Bad? / W: Cheerful. I didn't care for it.
booth-wagon-door [wagon] break any | J: The passenger door on your wagon doesn't open. / W: From the outside it does. / J: I was inside. / W: You got out. / J: Over the seat, past a spare tire and a birdbath.
booth-wagon-birdbath [wagon] break any after:booth-wagon-door not:booth-sandwich-bread | W: Say, that birdbath in the wagon. / J: The one I climbed over? / W: It's a surprise for Dot. Not a word. / J: Walt. She's listening. / W: It's for... a different Dot.
booth-cup-moved [superstition] pitch any | W: Put your cup back where it was. / J: Is this a superstition? / W: No. Little to the left.
booth-cup-drink [superstition] pitch any after:booth-cup-moved | J: Am I allowed to drink from my cup yet? / W: Of course. / J: You flinched.
booth-pickle-nine [pickle] pitch any | J: I gave the pickle a nine. / W: You never give a nine. / J: The pickle lady knew my name.
booth-pickle-eight [pickle] pitch any after:booth-pickle-nine | J: I went back. Pickle's an eight. / W: What happened? / J: She called me Janice.
booth-pretzel-four [food] pitch any | J: This pretzel's a four. / W: You finished it. / J: I had to be sure.
booth-macaroni-dog [food] break any | J: They've got a hot dog with macaroni on it. / W: On the side. / J: On it. / W: What did you give it? / J: A minute to explain itself. / W: How'd it do?
booth-potato [potato] break any | W: Is that a whole baked potato? / J: They sell them by section twelve. / W: Who eats a potato at a ballgame? / J: Me and one usher. We nod.
booth-peanut-bag [peanuts] pitch any | W: You're putting peanut shells in my bag. / J: In a bag. / W: It has a zipper, Josie.
booth-sandwich-missing [sandwich] pitch any | W: Have you seen my sandwich? / J: Egg salad? Wax paper? / W: Yes. / J: No.
booth-sandwich-napkin [sandwich] break any after:booth-sandwich-missing | W: My sandwich is gone. There's just a napkin in there. / J: Anything on the napkin? / W: It says seven. / J: Well. Somebody's tough but honest.
booth-sandwich-bread [sandwich] break any after:booth-sandwich-napkin | W: Seven. For my sandwich. / J: The egg's an eight. The bread dragged it down. / W: Dot bakes that bread. / J: Oh. / W: She's listening. / J: Nine.
booth-sandwich-memory [sandwich] break any after:booth-sandwich-bread not:say-egg-salad | J: What was in the sandwich? / W: You know what was in it. / J: I like to hear you say it. / W: Egg salad. / J: There he is.
booth-elevator-buns [elevator] break any | W: Where were you before the game? / J: Stuck in the elevator with a cart of hot dog buns. / W: How long? / J: Four buns.
booth-hook-key [key] break any | W: There's one coat hook in here. Your coat's on it. / J: Use the nail. / W: The nail's for the key. / J: What's the key for? / W: Nobody knows. It came with the nail.
booth-key-hooks [key] break any after:booth-hook-key | J: I found out what that old key opens. / W: The one on the nail? / J: Closet down the hall. / W: What's in it? / J: Coat hooks.
booth-binoculars [binoculars] pitch any | W: What are you watching with my binoculars? / J: Pretzel line. / W: How's it look? / J: Loose.
booth-moth [moth] pitch any | J: There's a moth on your monitor. / W: I've been reading that as a decimal point.
booth-vending-owes [vending] break any | J: That vending machine still owes me a granola bar. / W: Row C? / J: How'd you know? / W: It gave me two. / J: When was this? / W: I thought it liked me.
booth-vending-square [vending] pitch any after:booth-vending-owes | J: There's a granola bar on my chair. / W: The machine asked me to pass it along.
booth-crossword-six [crossword] pitch any | W: Six letters. Stubborn. / J: Walter.
booth-crossword-mulish [crossword] pitch any after:booth-crossword-six | W: It was mulish. Six letters, stubborn. / J: Did you try Walter? / W: It fit.
booth-clock-fast [clock] pitch any | J: That clock's four minutes fast. / W: I set it that way. I like to be early.
booth-clock-fixed [clock] pitch any after:booth-clock-fast | J: I fixed your clock. / W: I know. I've felt late ever since.
booth-bev-postcard [mail] break any | J: Got a postcard from Bev Ortega. / W: Your old roommate. What's it say? / J: It says no. / W: No what? / J: I don't know. I asked her something years ago.
booth-bev-question [mail] pitch any after:booth-bev-postcard | J: I remembered what I asked Bev. / W: The postcard that said no? / J: Curveball?
booth-humming [humming] pitch any not:humming,re-single-humming | J: You're humming. / W: That's the refrigerator. / J: It just did a key change.
booth-fridge-humming [humming] pitch any after:booth-humming not:re-single-humming,humming | W: Now I'm humming, I suppose. / J: No, that's the refrigerator. It's in tune.
booth-handwriting [handwriting] pitch any | W: What does this say? / J: That's your handwriting. / W: I know whose it is. What's it say?
booth-door-sign [nameplate] break any | W: They put an extra N on my name. On the door. / J: Where? / W: At the end. Brannigann. / J: Like it doesn't know when to stop. / W: I'm having it fixed. / J: I paid for that.
booth-ice-knee [knees] pitch any | W: What's the ice for, your drink? / J: Left knee. Right one had it first.
booth-finger-mailbox [fingers] pitch any not:story-finger-1,story-finger-2,story-finger-3 | W: How'd you bend that finger, again? / J: Umbrella. / W: Last time it was a mailbox. / J: In the rain.
booth-skip-dog [skip] break any | J: Skip Tolliver used to say a wet dog knows his own porch. / W: Meaning what? / J: We think it meant bunt. / W: You think? / J: We bunted. He looked surprised.
booth-skip-dog-again [skip] pitch any after:booth-skip-dog | W: That wet dog of Skip's. On the porch. / J: Yeah? / W: Was the dog coming or going?
booth-paper-ball [wastebasket] pitch any | W: You've missed that wastebasket six times. / J: I'm seeing it well, though.
booth-paper-ball-in [wastebasket] break any after:booth-paper-ball | J: I made one. In the wastebasket. / W: I didn't see it. / J: It's in there. Look. / W: I see paper in a basket. I can't score a rumor.
booth-card-sign [card] pitch any | J: Sign this. Lou in the mailroom's retiring. / W: What should I put? / J: Good luck, Lou.
booth-card-envelope [card] break any after:booth-card-sign | J: You filled up Lou's whole card. / W: I had a few memories. / J: Nobody else can sign it. / W: There's room on the back. / J: The back says see envelope.
booth-mustache [photograph] break any | J: Who's this in the photo with the mustache? / W: That's me. Minor-league days. The whole bus grew one. / J: For luck? / W: We'd lost nine straight. / J: Did it help? / W: It itched.
booth-notebook-wise [notebook] pitch any | J: You hear a good fastball before you see it. / W: Say that again, slower. / J: Say what?
booth-view-curve [view] pitch any | W: From up here, every curveball looks hittable. / J: Everything's hittable from a chair.
booth-installments [catching] pitch any | J: You can spot a tired catcher by how they stand up. / W: How's that? / J: In stages.
booth-slippers [slippers] pitch any | J: Are those slippers? / W: Indoor loafers. / J: They've got fleece in them. / W: Indoors.
booth-label-chair [labels] break any | J: Why does my chair have a label on it? / W: I got a label maker. / J: It says chair. / W: I was practicing.
booth-label-popcorn [labels] pitch any after:booth-label-chair | J: Now there's a label on my popcorn. / W: What's it say? / J: Walt.
booth-label-thermos [labels] pitch any after:booth-label-popcorn | W: Who's been at my label maker? / J: Why? / W: My thermos says "suspicious."
booth-gerald [ceiling] break any | W: Did you hear something in the ceiling? / J: That's Gerald. / W: Who's Gerald? / J: No idea. He goes left to right. / W: Every game? / J: Around now.
booth-gerald-home [ceiling] pitch any after:booth-gerald | W: There's Gerald in the ceiling again. Right to left. / J: Huh. Heading home.
booth-letter-chewing [letters] break any | W: We got a letter about you. / J: A nice one? / W: Says you chew on the air. / J: Signed? / W: A concerned listener. In my wife's handwriting.
booth-letter-reply [letters] pitch any after:booth-letter-chewing | J: I wrote back to that concerned listener. / W: Dot? What'd you say? / J: Sent her a pretzel.
booth-bobblehead [bobblehead] pitch any | W: They're making a bobblehead of me. / J: Does it look like you? / W: It nods. / J: Then no.
booth-shortcut-lake [shortcut] pitch any | J: I tried your shortcut. I passed a lake. / W: Which side? / J: Both.
booth-nap-gravy [nap] break any | J: You were asleep before the game. / W: I was going over the lineups. / J: You asked for gravy. / W: How did I ask? / J: Very politely.
booth-sing-stretch [singing] break stretch | J: You're taking a breath, Walt. / W: I might sing. / J: Dot's on the phone. / W: What's she say? / J: She just says "Walter." / W: I'll hum.
booth-early-pencil [pencil] pitch early | J: That pencil's an inch long. / W: It's got nine innings in it. / J: And then? / W: Dot has a jar.
booth-early-snack-plan [planning] break early | W: What's all this on the napkin? / J: My eating order. Pretzel early, nachos in the middle. / W: Who's this at the end? / J: Pie. You don't bring in pie with nobody on.
booth-late-pie [planning] break late after:booth-early-snack-plan | W: Did you ever get to the pie? / J: They were out. / W: You waited too long. / J: I left the nachos in one inning too many. / W: Everybody could see it but you.
booth-bat-sound [sound] pitch any | J: The bat sounds different from up here. / W: Different how? / J: Late.
booth-miss-crouch [catching] break any | W: Do you ever miss it? Being down there? / J: When somebody blocks a bad one and nobody claps. / W: You'd clap? / J: I'd know.
booth-listening [quiet] pitch any | W: Sometimes I just sit and listen. / J: What do you hear? / W: You, mostly. Chewing.
booth-macaroni-verdict [food] pitch any after:booth-macaroni-dog | J: Six, by the way. / W: What is? / J: The macaroni hot dog. It argued well.
`;
