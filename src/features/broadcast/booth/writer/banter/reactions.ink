// The seconds after a play.
// How to add to it: README.md. To play it in Inky, open banter.ink.

=== re_homerun_teeth ===
# topic:awe # slot:pitch # when:after_homerun
JOSIE: Oh! Oh my. # excited
WALT: Did you hear that? # excited
JOSIE: Hear it? I felt it in my teeth! # excited
-> DONE

=== re_homerun_chair ===
# topic:chair # slot:pitch # when:after_homerun
WALT: I'm standing. When did I stand up? # excited
JOSIE: Your chair's on the floor! # excited
-> DONE

=== re_homerun_chair_again ===
# topic:chair # slot:pitch # when:after_homerun # after:re_homerun_chair
JOSIE: You're up again. # excited
WALT: I'm up! Leave me up! # excited
-> DONE

=== re_homerun_hush ===
# topic:quiet # slot:pitch # when:after_homerun # not:re_homerun_sound
JOSIE: Ohh, {batter}. Oh, that's pretty. # engaged
WALT: You're whispering. # engaged
JOSIE: Let me have it a second.
-> DONE

=== re_homerun_right_here ===
# topic:laughing # slot:pitch # when:after_homerun
WALT: Ha! Ha ha! Did you... # excited
JOSIE: I saw it! I was right here! # excited
WALT: Well, I had to tell somebody! # excited
-> DONE

=== re_homerun_mustard ===
# topic:mustard # slot:pitch # when:after_homerun
WALT: You got mustard on my scorebook! # excited
JOSIE: Worth it! # excited
WALT: It is not... okay. Yes. Worth it! # excited
-> DONE

=== re_homerun_not_fair ===
# topic:unfair # slot:pitch # when:after_homerun
JOSIE: That's not fair. Nobody should get to do that! # excited
WALT: You're laughing. # excited
JOSIE: I know I am! # excited
-> DONE

=== re_homerun_sound ===
# topic:sound # slot:pitch # when:after_homerun
JOSIE: That sound. Oh, that sound. # engaged
WALT: Shh. It's still in my ears. # engaged
-> DONE

=== re_homerun_goosebumps ===
# topic:goosebumps # slot:pitch # when:after_homerun
JOSIE: Look at my arm. Look at it! # excited
WALT: Goosebumps! # excited
JOSIE: Every time! It's ridiculous! # excited
-> DONE

=== re_homerun_voice_crack ===
# topic:voice # slot:pitch # when:after_homerun
WALT: Oh, my voice cracked. # excited
JOSIE: Like a rooster! # excited
WALT: Dot heard that. # excited
JOSIE: Everybody heard that! # excited
-> DONE

=== re_homerun_stay_down ===
# topic:catching # slot:pitch # when:after_homerun
WALT: Did you turn and watch those, back there?
JOSIE: No. You know. You just stay down a second.
-> DONE

=== re_homerun_ouch_pitcher ===
# topic:sympathy # slot:pitch # when:after_homerun
JOSIE: I don't even like pitchers, and... ouch. # engaged
WALT: Was that sympathy? # engaged
JOSIE: Don't tell Bev.
-> DONE

=== re_homerun_had_a_line ===
# topic:speechless # slot:pitch # when:after_homerun
WALT: I had a line ready for that! # excited
JOSIE: And? # excited
WALT: Gone! I just yelled! # excited
JOSIE: Good yell, though! # excited
-> DONE

=== re_homerun_shaky_hand ===
# topic:scorebook # slot:pitch # when:after_homerun
WALT: Come on, hand. Write. # excited
JOSIE: Are you shaking? # excited
WALT: A little! Let me be! # excited
-> DONE

=== re_strikeout_rude ===
# topic:nasty # slot:pitch # when:after_strikeout
JOSIE: Oh, that's nasty. That's just rude! # excited
WALT: You're grinning. # engaged
JOSIE: I know. I can't stop! # excited
-> DONE

=== re_strikeout_taking_it_hard ===
# topic:sympathy # slot:pitch # when:after_strikeout
JOSIE: Oh, no. No, no, {batter}. # engaged
WALT: You're taking it hard.
JOSIE: Well, somebody ought to.
-> DONE

=== re_strikeout_chair_k ===
# topic:scorebook # slot:pitch # when:after_strikeout
WALT: Strikeout! Ha! Look at that K! # excited
JOSIE: That's a K? That's a lawn chair! # excited
WALT: I was excited! # excited
-> DONE

=== re_strikeout_long_walk ===
# topic:mothers # slot:pitch # when:after_strikeout
JOSIE: Long way back to the bench.
WALT: What do you think about?
JOSIE: Whether your mother came.
-> DONE

=== re_strikeout_oof ===
# topic:wince # slot:pitch # when:after_strikeout
JOSIE: Oof.
WALT: Yeah.
JOSIE: No, but... oof.
-> DONE

=== re_strikeout_whoo ===
# topic:voice # slot:pitch # when:after_strikeout
WALT: Whoo! Oh, excuse me. # excited
JOSIE: Did you just whoo? # excited
WALT: It got out! # excited
-> DONE

=== re_strikeout_sandwich_ok ===
# topic:sandwich # slot:pitch # when:after_strikeout
JOSIE: Nobody talk to {batter} for five minutes.
WALT: What if you've brought a sandwich?
JOSIE: Sandwich is fine.
-> DONE

=== re_strikeout_said_good ===
# topic:praise # slot:pitch # when:after_strikeout
JOSIE: All right. That was good. # engaged
WALT: You just praised a pitcher! # engaged
JOSIE: I coughed.
-> DONE

=== re_strikeout_still ===
# topic:heart # slot:pitch # when:after_strikeout
WALT: Ooh, my heart! # excited
JOSIE: On a strikeout? Still? # engaged
WALT: Still! Is that silly? # engaged
JOSIE: No. Not a bit.
-> DONE

=== re_strikeout_water_cooler ===
# topic:temper # slot:pitch # when:after_strikeout
WALT: What'd you do after those?
JOSIE: Apologized to a water cooler, once.
WALT: What'd you do to it?
JOSIE: Plenty.
-> DONE

=== re_strikeout_traitor ===
# topic:loyalty # slot:pitch # when:after_strikeout
JOSIE: Yes! Ooh. Sorry, hitters. # excited
WALT: Traitor! # excited
JOSIE: The catcher got loose! It happens! # excited
-> DONE

=== re_strikeout_bouncing ===
# topic:bouncing # slot:pitch # when:after_strikeout
WALT: Got it! Oh, I love this job! # excited
JOSIE: You're bouncing. # excited
WALT: I am not! # excited
JOSIE: My peanuts are bouncing, Walt! # excited
-> DONE

=== re_strikeout_look_at_bat ===
# topic:bats # slot:pitch # when:after_strikeout
JOSIE: I'd stare at my bat after those.
WALT: Like it did something?
JOSIE: Like it owed me money.
-> DONE

=== re_strikeout_bev_winked ===
# topic:bev # slot:pitch # when:after_strikeout
JOSIE: Bev would shake me off, get the strikeout, then wink.
WALT: Wink!
JOSIE: I was furious. I'm still furious. # engaged
-> DONE

=== re_walk_itches ===
# topic:catching # slot:pitch # when:after_walk
JOSIE: Ball four. Ooh, that itches. # engaged
WALT: Where?
JOSIE: Right in the old catcher.
-> DONE

=== re_walk_technically ===
# topic:walking # slot:pitch # when:after_walk
JOSIE: Take it, {batter}. Take it and run. # engaged
WALT: Well, walk.
JOSIE: Oh, hush.
-> DONE

=== re_walk_dot_sighs ===
# topic:dot # slot:pitch # when:after_walk
WALT: That was Dot, sighing.
JOSIE: From home?
WALT: She can't stand a walk. I felt a draft.
-> DONE

=== re_walk_lie_awake ===
# topic:sleep # slot:pitch # when:after_walk
JOSIE: A hit, I sleep fine. A walk, I'm up till dawn.
WALT: Still?
JOSIE: There's one I'm not over.
-> DONE

=== re_walk_breathe_at_her ===
# topic:bev # slot:pitch # when:after_walk
WALT: What'd you say to Bev after a walk?
JOSIE: Nothing. I'd just breathe at her.
WALT: Oh, that's worse. # engaged
-> DONE

=== re_walk_proud ===
# topic:pride # slot:pitch # when:after_walk
JOSIE: Good for you, {batter}! # engaged
WALT: That was a walk.
JOSIE: I know what it was. I'm proud! # engaged
-> DONE

=== re_walk_little_mad ===
# topic:grumbling # slot:pitch # when:after_walk
WALT: Oh, come on. # engaged
JOSIE: Are you mad?
WALT: I'm not mad. I just... four of them? # engaged
JOSIE: You're a little mad.
-> DONE

=== re_walk_grim_w ===
# topic:scorebook # slot:pitch # when:after_walk
WALT: There. That's a walk.
JOSIE: You pressed awfully hard on that.
WALT: Did I?
JOSIE: It's on the next page, Walt.
-> DONE

=== re_single_quiet_clap ===
# topic:clapping # slot:pitch # when:after_single
JOSIE: There we go. There we go! # engaged
WALT: You're clapping.
JOSIE: Quietly.
-> DONE

=== re_single_hands ===
# topic:hands # slot:pitch # when:after_single
WALT: Do your hands remember those?
JOSIE: The good ones, no. You don't feel a thing.
WALT: Huh.
-> DONE

=== re_single_framed ===
# topic:keepsakes # slot:pitch # when:after_single
JOSIE: I'd have framed that. # engaged
WALT: A single?
JOSIE: I framed a worse one. It's in my hallway.
-> DONE

=== re_single_good_time ===
# topic:joy # slot:pitch # when:after_single
WALT: {batter}'s on! Oh, I like that. # engaged
JOSIE: You like everything.
WALT: I'm having a nice time! # engaged
-> DONE

=== re_single_take_that ===
# topic:pitchers # slot:pitch # when:after_single
JOSIE: Ha! Take that. # engaged
WALT: Take that, who?
JOSIE: Pitchers. Generally.
-> DONE

=== re_single_held_breath ===
# topic:breath # slot:pitch # when:after_single
WALT: Base hit! Phew, I held my breath. # engaged
JOSIE: I noticed. It was lovely and quiet.
-> DONE

=== re_single_humming ===
# topic:humming # slot:pitch # when:after_single
JOSIE: You hum when there's a hit.
WALT: I do not.
JOSIE: You're doing it now.
WALT: That's breathing.
-> DONE

=== re_single_tiny_yes ===
# topic:voice # slot:pitch # when:after_single
WALT: Yes! Hit! # engaged
JOSIE: Two words. You're getting better. # engaged
WALT: I had nine more. I swallowed them.
-> DONE

=== re_double_elbow ===
# topic:leaning # slot:pitch # when:after_double
WALT: A double! I ran every step of that! # excited
JOSIE: You did. I've got your elbow in my ribs. # engaged
-> DONE

=== re_double_about_me ===
# topic:knees # slot:pitch # when:after_double
JOSIE: Ooh. My knees felt that.
WALT: The runner's fine.
JOSIE: I'm telling you about me.
-> DONE

=== re_double_looking ===
# topic:awe # slot:pitch # when:after_double
WALT: {batter}! Would you look at that! # excited
JOSIE: I'm looking! I'm looking! # excited
-> DONE

=== re_double_brought_chairs ===
# topic:running # slot:pitch # when:after_double
JOSIE: Oh, I love a double. # engaged
WALT: Did you hit many?
JOSIE: A few. I'd get there eventually. People sat down.
-> DONE

=== re_double_smiling_back ===
# topic:scorebook # slot:pitch # when:after_double
WALT: Oh, that's going to look good in ink. # engaged
JOSIE: You're smiling at your scorebook.
WALT: It started it.
-> DONE

=== re_double_chewing ===
# topic:food # slot:pitch # when:after_double
JOSIE: I stopped chewing for that. # engaged
WALT: You never stop chewing! # engaged
JOSIE: I know! Write it down! # engaged
-> DONE

=== re_double_mask ===
# topic:catching # slot:pitch # when:after_double
JOSIE: Ha. I reached for my mask just now. # engaged
WALT: Did you? Still?
JOSIE: Still. Hand went right up.
-> DONE

=== re_triple_say_it_again ===
# topic:joy # slot:pitch # when:after_triple
WALT: A triple! A triple, a triple! # excited
JOSIE: I heard you! # excited
WALT: I'm not done! A triple! # excited
-> DONE

=== re_triple_not_running ===
# topic:knees # slot:pitch # when:after_triple
JOSIE: Go, go, go! Oh, my knees! # excited
WALT: You're sitting down! # excited
JOSIE: Tell them that! # excited
-> DONE

=== re_triple_out_of_breath ===
# topic:breath # slot:pitch # when:after_triple
WALT: Hoo. I'm out of breath! # excited
JOSIE: You never left your chair! # excited
WALT: I sat very hard! # excited
-> DONE

=== re_triple_just_one ===
# topic:memory # slot:pitch # when:after_triple
JOSIE: I hit one of those. One, ever. # engaged
WALT: What was it like?
JOSIE: Long. Oh, Walt, it was so long. # engaged
-> DONE

=== re_double_play_second_favorite ===
# topic:dot # slot:pitch # when:after_double_play
WALT: Two! That's my favorite thing in the world! # excited
JOSIE: Dot's listening. # engaged
WALT: Second favorite! # excited
-> DONE

=== re_double_play_read_the_room ===
# topic:sympathy # slot:pitch # when:after_double_play
JOSIE: Oh, that's awful. Poor {batter}. # engaged
WALT: That was gorgeous! # excited
JOSIE: I'm grieving over here.
-> DONE

=== re_double_play_do_it_again ===
# topic:joy # slot:pitch # when:after_double_play
WALT: Again! Make them do that again! # excited
JOSIE: I don't think {batter} will agree to it.
-> DONE

=== re_double_play_two_spoons ===
# topic:skip # slot:pitch # when:after_double_play
JOSIE: Skip had a saying for those. "Two spoons, no soup."
WALT: Huh. That one's almost something.
-> DONE

=== re_double_play_pink ===
# topic:blushing # slot:pitch # when:after_double_play
JOSIE: You've gone all pink.
WALT: It was a double play! I'm happy! # engaged
JOSIE: I know. It's sweet.
-> DONE

=== re_double_play_stomach ===
# topic:wince # slot:pitch # when:after_double_play
JOSIE: Gah. Hitting into two. That sits in your stomach. # engaged
WALT: How long?
JOSIE: I'll let you know.
-> DONE

=== re_double_play_nine_dinners ===
# topic:bev # slot:pitch # when:after_double_play
JOSIE: Those cost a pitcher dinner. Bev owes me nine.
WALT: Nine dinners?
JOSIE: I've kept the menus.
-> DONE

=== re_line_out_no ===
# topic:unfair # slot:pitch # when:after_line_out
JOSIE: Oh, you're kidding me! Oh, that hurts. # engaged
WALT: You all right?
JOSIE: No! # engaged
-> DONE

=== re_line_out_peanut ===
# topic:food # slot:pitch # when:after_line_out
WALT: Ahh. Right at somebody. # engaged
JOSIE: I hate that. I hate it.
WALT: Peanut?
JOSIE: Yeah.
-> DONE

=== re_line_out_star ===
# topic:scorebook # slot:pitch # when:after_line_out
JOSIE: Don't write that down as an out. # engaged
WALT: It's an out.
JOSIE: Put a little star, then.
WALT: One star.
-> DONE

=== re_line_out_star_again ===
# topic:scorebook # slot:pitch # when:after_line_out # after:re_line_out_star
JOSIE: Does that one get a star too?
WALT: Already drew it.
JOSIE: Oh, you softy.
-> DONE

=== re_line_out_heard_the_buh ===
# topic:voice # slot:pitch # when:after_line_out
WALT: I'd started saying base hit! # engaged
JOSIE: I know. I heard the buh.
-> DONE

=== re_line_out_buzzing ===
# topic:hands # slot:pitch # when:after_line_out
WALT: Ooh. How's that glove hand? # engaged
JOSIE: Buzzing for an hour.
WALT: Bad buzz?
JOSIE: No. Great buzz.
-> DONE

=== re_fly_out_never_mind ===
# topic:voice # slot:pitch # when:after_fly_out
WALT: Oh! Oh... oh. Never mind. # engaged
JOSIE: You do that every time.
WALT: Well, it goes up every time! # engaged
-> DONE

=== re_fly_out_nice_second ===
# topic:hope # slot:pitch # when:after_fly_out
JOSIE: For a second there, I thought...
WALT: Me too.
JOSIE: Nice second, though.
-> DONE

=== re_fly_out_look_at_shoes ===
# topic:running # slot:pitch # when:after_fly_out
JOSIE: Loneliest jog there is, while it's up there.
WALT: You still run?
JOSIE: You run. You look at your shoes.
-> DONE

=== re_fly_out_thursday ===
# topic:skip # slot:pitch # when:after_fly_out
JOSIE: Whenever one went up, Skip would yell "Thursday."
WALT: Why?
JOSIE: We caught it. We didn't ask.
-> DONE

=== re_fly_out_chin_up ===
# topic:scorebook # slot:pitch # when:after_fly_out
WALT: I just drew that whole fly ball with my chin.
JOSIE: I saw. Up, up, and down into your collar.
-> DONE

=== re_ground_out_left_foot ===
# topic:running # slot:pitch # when:after_ground_out
JOSIE: Run, run, run... ah. # engaged
WALT: Your foot was going.
JOSIE: Just the left one. The right one knew.
-> DONE

=== re_ground_out_pickle ===
# topic:food # slot:pitch # when:after_ground_out
WALT: Ooh, that was crisp. # engaged
JOSIE: Like a good pickle.
WALT: Well, now I want a pickle.
-> DONE

=== re_ground_out_happy ===
# topic:infield # slot:pitch # when:after_ground_out
WALT: I could watch ground balls forever.
JOSIE: You have.
WALT: And look how nicely I've turned out.
-> DONE

=== re_ground_out_mutter ===
# topic:muttering # slot:pitch # when:after_ground_out
JOSIE: You mutter all the way back after those.
WALT: Mutter what?
JOSIE: Not with Dot listening.
-> DONE

=== re_ground_out_my_line ===
# topic:sympathy # slot:pitch # when:after_ground_out
WALT: Poor {batter}.
JOSIE: Hey. That's my line.
WALT: You had your mouth full.
-> DONE

=== re_ground_out_fathers_list ===
# topic:family # slot:pitch # when:after_ground_out
JOSIE: I made that out so often my dad numbered them.
WALT: How high did he get?
JOSIE: He bought a second notebook.
-> DONE
