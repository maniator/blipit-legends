/** The seconds after a play. Format: see ./parse.ts. */
export const REACTIONS = `
re-homerun-teeth [awe] pitch after_homerun | J!!: Oh! Oh my. / W!!: Did you hear that? / J!!: Hear it? I felt it in my teeth!
re-homerun-chair [chair] pitch after_homerun | W!!: I'm standing. When did I stand up? / J!!: Your chair's on the floor!
re-homerun-chair-again [chair] pitch after_homerun after:re-homerun-chair | J!!: You're up again. / W!!: I'm up! Leave me up!
re-homerun-hush [quiet] pitch after_homerun not:re-homerun-sound | J!: Ohh, {batter}. Oh, that's pretty. / W!: You're whispering. / J: Let me have it a second.
re-homerun-right-here [laughing] pitch after_homerun | W!!: Ha! Ha ha! Did you... / J!!: I saw it! I was right here! / W!!: Well, I had to tell somebody!
re-homerun-mustard [mustard] pitch after_homerun | W!!: You got mustard on my scorebook! / J!!: Worth it! / W!!: It is not... okay. Yes. Worth it!
re-homerun-not-fair [unfair] pitch after_homerun | J!!: That's not fair. Nobody should get to do that! / W!!: You're laughing. / J!!: I know I am!
re-homerun-sound [sound] pitch after_homerun | J!: That sound. Oh, that sound. / W!: Shh. It's still in my ears.
re-homerun-goosebumps [goosebumps] pitch after_homerun | J!!: Look at my arm. Look at it! / W!!: Goosebumps! / J!!: Every time! It's ridiculous!
re-homerun-voice-crack [voice] pitch after_homerun | W!!: Oh, my voice cracked. / J!!: Like a rooster! / W!!: Dot heard that. / J!!: Everybody heard that!
re-homerun-stay-down [catching] pitch after_homerun | W: Did you turn and watch those, back there? / J: No. You know. You just stay down a second.
re-homerun-ouch-pitcher [sympathy] pitch after_homerun | J!: I don't even like pitchers, and... ouch. / W!: Was that sympathy? / J: Don't tell Bev.
re-homerun-had-a-line [speechless] pitch after_homerun | W!!: I had a line ready for that! / J!!: And? / W!!: Gone! I just yelled! / J!!: Good yell, though!
re-homerun-shaky-hand [scorebook] pitch after_homerun | W!!: Come on, hand. Write. / J!!: Are you shaking? / W!!: A little! Let me be!
re-strikeout-rude [nasty] pitch after_strikeout | J!!: Oh, that's nasty. That's just rude! / W!: You're grinning. / J!!: I know. I can't stop!
re-strikeout-taking-it-hard [sympathy] pitch after_strikeout | J!: Oh, no. No, no, {batter}. / W: You're taking it hard. / J: Well, somebody ought to.
re-strikeout-chair-k [scorebook] pitch after_strikeout | W!!: Strikeout! Ha! Look at that K! / J!!: That's a K? That's a lawn chair! / W!!: I was excited!
re-strikeout-long-walk [mothers] pitch after_strikeout | J: Long way back to the bench. / W: What do you think about? / J: Whether your mother came.
re-strikeout-oof [wince] pitch after_strikeout | J: Oof. / W: Yeah. / J: No, but... oof.
re-strikeout-whoo [voice] pitch after_strikeout | W!!: Whoo! Oh, excuse me. / J!!: Did you just whoo? / W!!: It got out!
re-strikeout-sandwich-ok [sandwich] pitch after_strikeout | J: Nobody talk to {batter} for five minutes. / W: What if you've brought a sandwich? / J: Sandwich is fine.
re-strikeout-said-good [praise] pitch after_strikeout | J!: All right. That was good. / W!: You just praised a pitcher! / J: I coughed.
re-strikeout-still [heart] pitch after_strikeout | W!!: Ooh, my heart! / J!: On a strikeout? Still? / W!: Still! Is that silly? / J: No. Not a bit.
re-strikeout-water-cooler [temper] pitch after_strikeout | W: What'd you do after those? / J: Apologized to a water cooler, once. / W: What'd you do to it? / J: Plenty.
re-strikeout-traitor [loyalty] pitch after_strikeout | J!!: Yes! Ooh. Sorry, hitters. / W!!: Traitor! / J!!: The catcher got loose! It happens!
re-strikeout-bouncing [bouncing] pitch after_strikeout | W!!: Got it! Oh, I love this job! / J!!: You're bouncing. / W!!: I am not! / J!!: My peanuts are bouncing, Walt!
re-strikeout-look-at-bat [bats] pitch after_strikeout | J: I'd stare at my bat after those. / W: Like it did something? / J: Like it owed me money.
re-strikeout-bev-winked [bev] pitch after_strikeout | J: Bev would shake me off, get the strikeout, then wink. / W: Wink! / J!: I was furious. I'm still furious.
re-walk-itches [catching] pitch after_walk | J!: Ball four. Ooh, that itches. / W: Where? / J: Right in the old catcher.
re-walk-technically [walking] pitch after_walk | J!: Take it, {batter}. Take it and run. / W: Well, walk. / J: Oh, hush.
re-walk-dot-sighs [dot] pitch after_walk | W: That was Dot, sighing. / J: From home? / W: She can't stand a walk. I felt a draft.
re-walk-lie-awake [sleep] pitch after_walk | J: A hit, I sleep fine. A walk, I'm up till dawn. / W: Still? / J: There's one I'm not over.
re-walk-breathe-at-her [bev] pitch after_walk | W: What'd you say to Bev after a walk? / J: Nothing. I'd just breathe at her. / W!: Oh, that's worse.
re-walk-proud [pride] pitch after_walk | J!: Good for you, {batter}! / W: That was a walk. / J!: I know what it was. I'm proud!
re-walk-little-mad [grumbling] pitch after_walk | W!: Oh, come on. / J: Are you mad? / W!: I'm not mad. I just... four of them? / J: You're a little mad.
re-walk-grim-w [scorebook] pitch after_walk | W: There. That's a walk. / J: You pressed awfully hard on that. / W: Did I? / J: It's on the next page, Walt.
re-single-quiet-clap [clapping] pitch after_single | J!: There we go. There we go! / W: You're clapping. / J: Quietly.
re-single-hands [hands] pitch after_single | W: Do your hands remember those? / J: The good ones, no. You don't feel a thing. / W: Huh.
re-single-framed [keepsakes] pitch after_single | J!: I'd have framed that. / W: A single? / J: I framed a worse one. It's in my hallway.
re-single-good-time [joy] pitch after_single | W!: {batter}'s on! Oh, I like that. / J: You like everything. / W!: I'm having a nice time!
re-single-take-that [pitchers] pitch after_single | J!: Ha! Take that. / W: Take that, who? / J: Pitchers. Generally.
re-single-held-breath [breath] pitch after_single | W!: Base hit! Phew, I held my breath. / J: I noticed. It was lovely and quiet.
re-single-humming [humming] pitch after_single | J: You hum when there's a hit. / W: I do not. / J: You're doing it now. / W: That's breathing.
re-single-tiny-yes [voice] pitch after_single | W!: Yes! Hit! / J!: Two words. You're getting better. / W: I had nine more. I swallowed them.
re-double-elbow [leaning] pitch after_double | W!!: A double! I ran every step of that! / J!: You did. I've got your elbow in my ribs.
re-double-about-me [knees] pitch after_double | J: Ooh. My knees felt that. / W: The runner's fine. / J: I'm telling you about me.
re-double-looking [awe] pitch after_double | W!!: {batter}! Would you look at that! / J!!: I'm looking! I'm looking!
re-double-brought-chairs [running] pitch after_double | J!: Oh, I love a double. / W: Did you hit many? / J: A few. I'd get there eventually. People sat down.
re-double-smiling-back [scorebook] pitch after_double | W!: Oh, that's going to look good in ink. / J: You're smiling at your scorebook. / W: It started it.
re-double-chewing [food] pitch after_double | J!: I stopped chewing for that. / W!: You never stop chewing! / J!: I know! Write it down!
re-double-mask [catching] pitch after_double | J!: Ha. I reached for my mask just now. / W: Did you? Still? / J: Still. Hand went right up.
re-triple-say-it-again [joy] pitch after_triple | W!!: A triple! A triple, a triple! / J!!: I heard you! / W!!: I'm not done! A triple!
re-triple-not-running [knees] pitch after_triple | J!!: Go, go, go! Oh, my knees! / W!!: You're sitting down! / J!!: Tell them that!
re-triple-out-of-breath [breath] pitch after_triple | W!!: Hoo. I'm out of breath! / J!!: You never left your chair! / W!!: I sat very hard!
re-triple-just-one [memory] pitch after_triple | J!: I hit one of those. One, ever. / W: What was it like? / J!: Long. Oh, Walt, it was so long.
re-double-play-second-favorite [dot] pitch after_double_play | W!!: Two! That's my favorite thing in the world! / J!: Dot's listening. / W!!: Second favorite!
re-double-play-read-the-room [sympathy] pitch after_double_play | J!: Oh, that's awful. Poor {batter}. / W!!: That was gorgeous! / J: I'm grieving over here.
re-double-play-do-it-again [joy] pitch after_double_play | W!!: Again! Make them do that again! / J: I don't think {batter} will agree to it.
re-double-play-two-spoons [skip] pitch after_double_play | J: Skip had a saying for those. "Two spoons, no soup." / W: Huh. That one's almost something.
re-double-play-pink [blushing] pitch after_double_play | J: You've gone all pink. / W!: It was a double play! I'm happy! / J: I know. It's sweet.
re-double-play-stomach [wince] pitch after_double_play | J!: Gah. Hitting into two. That sits in your stomach. / W: How long? / J: I'll let you know.
re-double-play-nine-dinners [bev] pitch after_double_play | J: Those cost a pitcher dinner. Bev owes me nine. / W: Nine dinners? / J: I've kept the menus.
re-line-out-no [unfair] pitch after_line_out | J!: Oh, you're kidding me! Oh, that hurts. / W: You all right? / J!: No!
re-line-out-peanut [food] pitch after_line_out | W!: Ahh. Right at somebody. / J: I hate that. I hate it. / W: Peanut? / J: Yeah.
re-line-out-star [scorebook] pitch after_line_out | J!: Don't write that down as an out. / W: It's an out. / J: Put a little star, then. / W: One star.
re-line-out-star-again [scorebook] pitch after_line_out after:re-line-out-star | J: Does that one get a star too? / W: Already drew it. / J: Oh, you softy.
re-line-out-heard-the-buh [voice] pitch after_line_out | W!: I'd started saying base hit! / J: I know. I heard the buh.
re-line-out-buzzing [hands] pitch after_line_out | W!: Ooh. How's that glove hand? / J: Buzzing for an hour. / W: Bad buzz? / J: No. Great buzz.
re-fly-out-never-mind [voice] pitch after_fly_out | W!: Oh! Oh... oh. Never mind. / J: You do that every time. / W!: Well, it goes up every time!
re-fly-out-nice-second [hope] pitch after_fly_out | J: For a second there, I thought... / W: Me too. / J: Nice second, though.
re-fly-out-look-at-shoes [running] pitch after_fly_out | J: Loneliest jog there is, while it's up there. / W: You still run? / J: You run. You look at your shoes.
re-fly-out-thursday [skip] pitch after_fly_out | J: Whenever one went up, Skip would yell "Thursday." / W: Why? / J: We caught it. We didn't ask.
re-fly-out-chin-up [scorebook] pitch after_fly_out | W: I just drew that whole fly ball with my chin. / J: I saw. Up, up, and down into your collar.
re-ground-out-left-foot [running] pitch after_ground_out | J!: Run, run, run... ah. / W: Your foot was going. / J: Just the left one. The right one knew.
re-ground-out-pickle [food] pitch after_ground_out | W!: Ooh, that was crisp. / J: Like a good pickle. / W: Well, now I want a pickle.
re-ground-out-happy [infield] pitch after_ground_out | W: I could watch ground balls forever. / J: You have. / W: And look how nicely I've turned out.
re-ground-out-mutter [muttering] pitch after_ground_out | J: You mutter all the way back after those. / W: Mutter what? / J: Not with Dot listening.
re-ground-out-my-line [sympathy] pitch after_ground_out | W: Poor {batter}. / J: Hey. That's my line. / W: You had your mouth full.
re-ground-out-fathers-list [family] pitch after_ground_out | J: I made that out so often my dad numbered them. / W: How high did he get? / J: He bought a second notebook.
`;
