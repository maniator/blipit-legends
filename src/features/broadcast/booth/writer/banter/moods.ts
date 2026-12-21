/** How the booth changes with the shape of the game. Format: see ./parse.ts. */
export const MOODS = `
quiet-both [quiet] pitch close_late | J: You stopped talking. / W: So did you.
call-my-mother [catching] pitch close_late | W: What would you call here? / J: My mother.
breathe-after [nerves] pitch close_late | J: Breathe, Walt. / W: After this one.
dot-turned-it-up [dot] pitch close_late | W: Dot's turned the radio up. / J: You can tell from here? / W: I can always tell.
glove-smaller [catching] pitch close_late | J: The glove shrinks when it's this close. / W: The catcher's? / J: Everybody's.
small-handwriting [scorebook] pitch close_late | W: My handwriting's gone tiny. / J: It does, when it's close. / W: You never said.
knees-gone-numb [knees] pitch close_late | W: How are the knees? / J: I can't feel them. That's how I know it's close.
dead-air [quiet] break close_late | W: I've got nothing. / J: Me neither. / W: They call that dead air. / J: Let it sit a second. / W: All right.
dot-iron [dot] break close_late | W: Dot used to iron through the close ones. / J: And now? / W: Now she stands there holding the iron. / J: Plugged in? / W: We lost a good shirt.
dent-confession [wagon] break close_late | W: Quick. Talk about anything. / J: I dented the Duchess. / W!: You what? / J: Years ago. A small one. / W: We'll take this up after the last out.
cold-hands [nerves] break close_late | W: I thought I'd be used to this by now. / J: And? / W: My hands are cold. / J: Give me one. Good grief, Walt. / W: The other one's worse.
nobody-lost-yet [quiet] break close_late | J: You ever want it to just stay like this? / W: Like what? / J: Close. Nobody's had to lose it yet. / W: We'd run out of peanuts. / J: All right. Somebody can lose.
grocery-list [scorebook] pitch extras | W: Out of columns. I'm on the grocery list. / J: Who's up? / W: Onions.
knees-went-home [knees] pitch extras | W: Knees holding up? / J: They went home after the ninth.
not-tired [quiet] pitch extras | J: You tired? / W: No. / J: Me neither. / W: We ought to be.
thermos-enough [thermos] pitch extras not:booth-thermos-confession,booth-thermos-spoon | J: Anything left in the thermos? / W: Enough. / J: For two? / W: Enough, Josie.
thermos-cap [thermos] break extras after:thermos-enough not:booth-thermos-confession,booth-thermos-spoon | W: Here. Before I change my mind. / J: Is that the thermos? / W: That's the cap. Just the cap. / J: Oh. So that's what's in there. / W: Now there's three of us who know.
hogs-by-name [radio] break extras | W: I did nineteen innings once, alone, at the farm station. / J: What'd you find to say? / W: By the end, hogs. / J: The prices? / W: The names.
umpire-grout [umpires] break extras | J: Catch long enough and the umpire starts confiding in you. / W: About what? / J: One of them was tiling a bathroom. / W: What do you say to that? / J: Your feet are crooked, too.
all-week [quiet] break extras | J: If this went on all week, would you stay? / W: Somebody has to keep the book. / J: That's not why. / W: No.
turnip [silly] pitch blowout | J: Name a vegetable you'd trust with the signs. / W!: Turnip. / J: That was quick.
gerald [silly] pitch blowout | J: I've started naming the bats. / W: What's that one? / J!: Lorraine. / W: Huh. It is.
hello-dot [dot] pitch blowout | W: You suppose anyone's still listening? / J: Dot is. / W: Hello, Dot.
dot-stove [dot] pitch blowout after:hello-dot | W: Dot, did I leave the stove on? / J: She's in the house, Walt. She'd know.
peanut-balance [fingers] pitch blowout | J: I can balance a peanut on this finger. / W: The crooked one? / J: It's got a shelf.
hog-ask [hogs] pitch blowout | W: Ask me what a hog cost. / J: No. / W: Any year you like. / J: No, Walt.
hog-answer [hogs] break blowout after:hog-ask | J: Fine. What did a hog cost? / W: On the hoof or dressed? / J: I've changed my mind. / W: On the hoof, then. It was a strong spring.
beetle-race [bev] break blowout | J: In the lopsided ones, our bullpen raced beetles. / W: Who had the fast one? / J: Bev. Took her ages to pick. / W: Why's that? / J: She shook off the first four.
which-base [silly] break blowout | J: If you were a base, which one? / W: First. People are so glad to get there. / J: I'd be third. / W: Why third? / J: I'm used to folks looking past me at the plate.
down-nine [catching] break blowout | J: I did my best catching ever down nine runs. / W: Who saw it? / J: Bev. Blocked everything she bounced. / W: She thank you? / J: She said I looked busy.
clean-page [scorebook] pitch scoreless | J: You draw a lovely zero. / W: I close them at the top. Some people don't.
somebody-score [quiet] pitch scoreless | W: Somebody has to score eventually. / J: Why? / W: Let me think.
legs-crossed [superstition] pitch scoreless | J: You haven't uncrossed your legs in ages. / W: I'm comfortable. / J: You're purple.
legs-asleep [superstition] pitch scoreless after:legs-crossed | W: I can't feel my foot. / J: So uncross them. / W: With nobody on the board? No.
wrong-finger [fingers] break scoreless | J: No runs, you get scared of your own hand. / W: How do you mean? / J: Put down one wrong finger and that's the ballgame. / W: Did you ever? / J: Bev shook it off. Only time I was grateful.
hogs-unchanged [radio] break scoreless | W: Some mornings the hog sheet came in with no change at all. / J: What did you read? / W: Hogs, unchanged. Sheep, unchanged. / J: So you've trained for this. / W: This I'd do for free.
fog-game [memory] break scoreless | J: Ever see one finish nothing to nothing? / W: Once. Fog. They lost sight of center field. / J: The field or the fielder? / W: He walked in an hour later.
eraser-gone [scorebook] pitch slugfest | W: My eraser's gone. / J: Gone where? / W: Into the page, mostly.
almost-sorry [pitchers] pitch slugfest | J: I nearly felt sorry for the pitchers. / W: Nearly? / J: It passed.
no-pen [pencils] pitch slugfest | W: I'm down to the wood on this pencil. / J: I've got a pen. / W: I'll use my thumb.
next-sign [catching] pitch slugfest | W: All these runs, where does a catcher look? / J: At the next sign. Never up at the board.
bev-every-pitch [bev] break slugfest | J: Bev gave up a dozen runs once. Went over every pitch on the bus. / W: With you? / J: Four hours. She was right about one. / W: Which one? / J: The one I dropped.
chili-visit [mound] break slugfest not:memory-soup | W: What do you say out there, with runs all over the place? / J: I asked Bev what was in her chili. / W: Did it settle her? / J: Two quick grounders. / W: And the chili? / J: She shook me off.
dot-other-side [dot] break slugfest | W: All this scoring, Dot'll have filled her page. / J: The mistakes page? / W: More runs, more chances. / J: What does she do when it's full? / W: Reads it to me.
smell-the-page [scorebook] pitch early | W: Smell that. New page. / J: I'm not smelling it. / W: You're missing out.
early-feet [umpires] pitch early | W: Watching the umpire's feet already? / J: They don't warm up, Walt. I've checked.
stairs-knees [knees] pitch early | W: Settled in? / J: Most of me. The knees are still on the stairs.
four-pencils [pencils] pitch early not:booth-early-pencil | J: Four pencils? For one game? / W: I've been hurt before.
say-egg-salad [sandwich] break early not:booth-sandwich-missing,booth-sandwich-napkin,booth-sandwich-bread | J: What's in the sandwich? / W: You know what's in it. / J: I like to hear you say it. / W: Egg salad. / J: There he is.
missing-curve [catching] break early | J: I'd spend the early innings finding out which pitch didn't show up. / W: There's always one? / J: Usually the one they bragged about. / W: Do you tell them? / J: I just stop asking for it.
hello-microphone [nerves] break early | W: I say hello to the microphone before you get here. / J: I know. / W: You know? / J: I wait in the hall till you're done.
scored-a-wedding [memory] break early | W: When I was eight I kept score of my uncle's wedding. / J: How'd he do? / W: Reached on an error. / J: Did he see the book? / W: My aunt did. She kept it.
last-pencil [pencils] pitch late after:four-pencils not:booth-early-pencil | W: This is the last pencil. / J: Out of four? / W: Don't say it like that.
last-fry [food] pitch late | J: Last french fry. Here. / W: You have it. / J: I'm holding it out, Walt.
which-door [wagon] pitch late after:dent-confession | W: Which door? / J: What? / W: The dent, Josie. / J: Passenger side. I always get in quick.
humming [singing] pitch late after:stretch-pretzel not:re-single-humming | J: What's that tune? / W: What tune? / J: Dot will have it written down.
late-guessing [hitting] break late | J: Late in a game, tired pitchers get clever. / W: Is that bad? / J: Clever's slower. As a hitter I lived on clever. / W: So what do you tell them? / J: Throw the one you're sick of.
start-missing-it [quiet] break late | W: This is about when I start missing it. / J: It isn't over. / W: I know. I like to get ahead of it. / J: Move your chair in.
bus-driver [bus] break late | W: We had a bus driver nobody spoke to after a loss. / J: Out of respect? / W: He thought we hated him. / J: Did you ever tell him? / W: I sent a card. It said, nice driving.
still-writing [scorebook] break break_runs | W: Hang on, I'm still writing that in. / J: Take your time. / W: Don't talk. / J: All I said was... / W: I've put you down as a run batted in.
one-back [catching] break break_runs | W: When runs score, what's the catcher thinking on the way in? / J: About the one pitch you'd like back. / W: Just one? / J: You pick one. Or you're up all night with all of them.
wet-hen [skip] break break_runs | W: What do you tell a pitcher after runs come in? / J: The smart ones hand over a towel and sit down. / W: And Skip? / J: He told Bev the ladder's only tall once. / W: Did it help? / J: She's still asking.
lemonade-cord [booth] break break_runs | J: You stood up when they scored. / W!: I never stand up. / J: Your cord took my lemonade. / W: Was there much in it? / J: There was all of it in it.
mustard-diamond [scorebook] break break_runs | W: Look at that. A little diamond, all filled in. / J: You went outside the line. / W: Where? / J: The yellow bit. / W!: That's mustard. That's you.
knees-bill [knees] break break_quiet | J: Three up, three down. My knees used to love a half like that. / W: And now? / J: They were sitting down for it and they still said thanks.
dog-in-left [fielding] break break_quiet | W: Do fielders like it quick like that? / J: Love it. Nobody drifts off. / W: And the slow ones? / J: I once had a left fielder come in knowing the name of a dog.
dot-for-dot [dot] break break_quiet | J: What's that mark in the corner? / W: When they go in order, I leave a dot. / J: A dot. For Dot? / W: It's just a mark. / J: Does she know? / W: She counts them.
story-too-long [stories] break break_quiet | W: Three up, three down, and I had a story ready. / J!: So tell it. / W: It needs two walks and a trip to the mound. / J: Is it the one with the ferry? / W: Not anymore.
barely-sat [food] break break_quiet | J: That was so quick my nachos are still hot. / W: Is that a good thing? / J: I've never had them hot. I don't care for it.
stretch-hum [singing] break stretch | J: Just hum, then. / W: I hummed once. The organist stopped. / J: Out of respect? / W: To see what was wrong with the organ.
stretch-wedding [singing] break stretch | J: Dot tells me you sang at your wedding. / W: She tells people that as a warning. / J: What was the song? / W: Nobody could say for certain.
stretch-pretzel [singing] break stretch | J: Half my pretzel if you sing. / W: The salty half? / J: One verse. / W: I'll move my lips. / J: That's a quarter of a pretzel.
stretch-low-part [singing] break stretch | J: What is it you're afraid of? The high part? / W: The high part's fine. / J: Everybody misses the high part. / W: I miss the low part.
stretch-duchess [singing] break stretch | J: All these years and I've never heard you sing. / W: No. / J: Not even in the car? / W: The Duchess has heard things. / J: Is that why the radio left?
stretch-hand-up [knees] break stretch | W: Hand up? / J: I've got it. / W: I know you've got it. / J: Pull. / W: There. And I'm still not singing.
`;
