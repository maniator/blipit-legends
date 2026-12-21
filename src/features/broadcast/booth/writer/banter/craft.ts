/** Two people who know the game, talking about what is in front of them. Format: see ./parse.ts. */
export const CRAFT = `
runner-heels [leads] pitch runner_first | W: What's a runner on first staring at? / J: Righty, the back heel. Lefty, nothing you can trust.
runner-yell [throwing] pitch runner_first | J: Half the time the catcher never sees the runner go. The first baseman yells. / W: I never knew that.
runner-slide-step [pitching] pitch runner_first | J: Slide step's a trade. Quicker to the plate, but the fastball flattens. / W: Who wins? / J: Hitters.
runner-fastballs [pitchcalling] pitch runner_first | W: Runner on, you'd call more fastballs? / J: To help the pitcher. / W: Josie. / J: To help my throw.
runner-dirt-ball [baserunning] pitch runner_first | J: See it leave the hand headed down, you go. Wait for the bounce and you're out. / W: That's nerve.
runner-gossip [chatter] pitch runner_first | J: First base gets all the gossip. / W: What does home plate get? / J: Complaints. Some of them mine.
runner-bev-throws [bev] pitch runner_first | J: Bev Ortega once threw over to first nine times in a row. / W: And the hitter? / J: Sat down.
loaded-chest [blocking] pitch loaded | J: Bases loaded, I'd still call the one in the dirt. / W: With a runner on third? / J: I had a chest protector.
loaded-foot [umpires] pitch loaded | J: Force at home, I just need a foot on the plate. / W: Umpires check? / J: My feet. Never theirs.
loaded-siding [pitchers] pitch loaded | J: Force at every base. I'd nearly rather be {pitcher}. / W: You, siding with a pitcher? / J: Nearly.
loaded-ink [scorebook] pitch loaded | W: Three runners on. I love how this page looks. / J: It looks like a spider fell in the ink. / W!: Yes!
loaded-short-horse [skip] pitch loaded | J: Bases loaded, Skip Tolliver would yell, feed the short horse. / W: And you'd do what? / J: Nod.
full-changeup [pitchcalling] pitch full_count | W: Three and two. Fastball? / J: They all think so. I liked a changeup. / W: And Bev? / J: Shook it off.
full-decide [hitting] pitch full_count | W: How long does {batter} get to decide on this one? / J: Less time than you took to say decide.
full-squeak [catching] pitch full_count | J: Full count, I'd set up late. Hitters listen for you. / W: They do not. / J: Shin guards squeak.
full-breath [habits] pitch full_count | W: I hold my breath on a full count. / J: You talk the entire time. / W: It's very difficult.
full-star [scorebook] pitch full_count | W: I put a tiny check mark by every full count. / J: What for? / W: You know, I've never been asked.
long-menu [hitting] pitch long_at_bat | J: {batter}'s seen the whole menu by now. / W: Still hasn't ordered.
long-margin [scorebook] pitch long_at_bat | W: I'm out of pitch boxes. I'm in the margin. / J: Turn the book sideways. / W: I will not.
long-first-pitch [pitchcalling] pitch long_at_bat | J: When they last this long, I'd go back to whatever I threw first. / W: Sneaky. / J: Desperate.
long-on-deck [hitting] pitch long_at_bat | J: I'd love to be on deck for this. All those free looks. / W: You'd be timing it. / J: And snacking.
two-out-fingers [fingers] pitch two_out | J: Two outs, I'd hold up two fingers. / W: Those fingers? / J: Center field thought we had one and a half.
two-out-deer [voice] pitch two_out | W: Dot says I get quieter with two outs. / J: You do. Like you've spotted a deer.
two-out-sure-one [infield] pitch two_out | J: Two down, infield can play back and take the sure out. / W: I love the sure out. / J: You iron your socks.
two-out-walking-off [pitchers] pitch two_out | J: Two outs, a pitcher's mind is already on the bench. / W: Yours wasn't? / J: Mine was at the snack bar.
two-out-cute [pitchcalling] pitch two_out | W: Two away. Go right at the hitter? / J: Always. Get cute and you're out there ten more minutes.
tiring-great [pitchers] pitch tiring | J: About now I'd walk out and ask how they felt. / W: And? / J: Great. Every one of them, every time.
tiring-finish [pitching] pitch tiring | W: Past ninety pitches. What goes first? / J: The finish. What was at the knees is at the belt.
tiring-gauge [wagon] pitch tiring | J: Time between pitches is your gas gauge. / W: The Duchess hasn't got one. / J: I know. I've pushed her.
tiring-one-more [managing] pitch tiring | W: I'd give {pitcher} one more hitter. / J: Everybody would. That's how it gets to be three more. / W: One.
dealing-trust [pitchers] pitch dealing | J: I don't trust pitchers. But {pitcher}'s making it hard. / W: Can I write that down? / J: Don't you dare.
dealing-mitt [catching] pitch dealing | W: What's it like, catching stuff like this? / J: Quiet. You put the mitt out and the ball just shows up.
dealing-early [hitting] pitch dealing | W: All these strikeouts. What would you do? / J: Swing early. Never let it get to two strikes.
dealing-ink [pens] pitch dealing | W: All these K's. My pen's running dry. / J: There's a new one right there. / W: I'll press harder.
steal-blame [throwing] pitch after_steal | J: You steal that off the pitcher. The catcher just gets the blame. / W: Still bitter? / J: Yes.
steal-prime [throwing] pitch after_steal | W!!: Safe! Do you throw that runner out? / J: In my prime? / W: In your prime. / J: No.
steal-three-steps [baserunning] pitch after_steal | J: It's all in the first three steps. / W: I've still got three steps. / J: You've got stairs, and a railing.
steal-two-seconds [throwing] pitch after_steal | W: How long has a catcher got? / J: Two seconds, mitt to glove. If the pitcher left you any.
caught-better [catching] pitch after_caught_stealing | J!!: Oh, that's the best feeling there is! / W: Better than a home run? / J: I'd need a bigger sample.
caught-knees [knees] pitch after_caught_stealing | W!!: Got the runner! Josie, you're standing up. / J: Am I? I'll pay for that.
caught-slide [baserunning] pitch after_caught_stealing | J: You always know halfway there that you're out. / W: And you slide anyway? / J: It'd be rude not to.
change-traffic [mound] pitch after_pitching_change | J: Met a new reliever at the mound once and froze up. Asked about the traffic. / W: And? / J: Light.
change-ruler [scorebook] pitch after_pitching_change | W: New pitcher. I rule a line across the page. / J: With an actual ruler. / W: I'm not an animal.
change-warmups [hitting] pitch after_pitching_change | J: If I'm up next, I'm timing every one of these warmups. / W: From on deck? / J: Creeping closer.
change-first-pitch [hitting] pitch after_pitching_change | J: New pitcher wants strike one badly. I'd swing. / W: And if it's a curve? / J: I'd still swing.
change-mound [mound] pitch after_pitching_change | W: Why warm up again out here? / J: Different mound. You're finding out where your foot lands.
change-wet-dog [skip] pitch after_pitching_change not:booth-skip-dog,booth-skip-dog-again | J: I begged Skip once to leave a pitcher in. He said, wet dog knows the porch. / W: So, no.
pinch-pockets [food] pitch after_pinch_hitter | J: Coming off the bench, your hands are ice. / W: What did you do? / J: Hot dog in each pocket.
pinch-fastball [hitting] pitch after_pinch_hitter | J: Off the bench, you hunt the first fastball you see. / W: No feeling it out? / J: With what time?
pinch-magnifier [scorebook] pitch after_pinch_hitter | W: Another name to squeeze in this box. / J: Can you read that? / W: I can. Dot needs a magnifying glass.
pinch-loosen [bench] pitch after_pinch_hitter | J: Good bench hitters stretch before anybody calls them. / W: How do they know? / J: They count, same as you.
shift-in [hitting] pitch after_shift | W: Did they ever shift on you? / J: All the time. / W: Really? Which way? / J: In.
shift-you-first [bunting] pitch after_shift | W: Just bunt it where nobody's standing. / J: With a fastball coming at your chin? You first.
shift-inside [pitchcalling] pitch after_shift | J: Now you've got to pitch so they hit it over there. / W: And if you miss? / J: Everybody looks silly.
shift-numbers [scorebook] pitch after_shift | W: If the shortstop moves over, still a six in the book? / J: You know it is. / W: I like hearing it.
deciding-grocery [skip] pitch while_deciding | J: Skip would stand like that. Arms folded, lips moving. / W: Working the matchups? / J: Grocery list.
deciding-nothing [managing] pitch while_deciding | J: Hardest thing in that job is doing nothing on purpose. / W: Nothing, on purpose. Got it.
deciding-pour [thermos] pitch while_deciding not:booth-thermos-confession,booth-thermos-spoon | W: Have I got time to pour? / J: Plenty. Smells good. / W: It does, doesn't it.
deciding-further [hitting] pitch while_deciding | J: If I'm hitting, I step out. Let them stew. / W: They might be discussing you. / J: Then I step out more.
deciding-job [managing] pitch while_deciding | W: Ever want that job? / J: And be nice to pitchers all day? / W: You could learn. / J: No.
deciding-mark [scorebook] pitch while_deciding | J: The move you don't make never gets in the book. / W: I've got a mark for it. / J: You do not.
break-bunt [bunting] break any | W: Say there's one on second, nobody out. I'm bunting. / J: That's a whole out for ninety feet. / W: Then a fly ball scores the run. / J: So does a single, and I'd get three tries. / W: Still bunting.
break-bunt-later [bunting] break any after:break-bunt | J: All right. One run wins it, weak hitter up. Then I'd bunt. / W: Say that again, slowly. Dot keeps a list. / J: Of your mistakes. / W: She could start a second page.
break-framing [framing] break any | W: This framing business. Isn't it just fibbing? / J: It's catching a strike so it still looks like one. / W: And when it wasn't a strike? / J: I caught those nicely too. / W: So, fibbing.
break-hook [managing] break any | J: Third time through the order, I go get my starter. / W: Who's cruising! / J: That's when you go. Hitters have seen it all by then. / W: And if your reliever's wild? / J: Then it was Skip's idea.
break-two-strikes [hitting] break any | W: Two strikes, choke up, put it in play. / J: With a runner on, a weak grounder's two outs. A strikeout's one. / W: Shortstops do boot them. / J: That's your plan? / W: It's got me this far.
break-three-and-oh [hitting] break any | J: Three and oh, I'm swinging. Fattest pitch all week. / W: Take it. You might walk. / J: You just like a walk. / W: I like making somebody throw a strike. / J: No, that's annoyingly good.
`;
