// How the booth changes with the shape of the game.
// How to add to it: README.md. To play it in Inky, open banter.ink.

=== quiet_both ===
# topic:quiet # slot:pitch # when:close_late
JOSIE: You stopped talking.
WALT: So did you.
-> DONE

=== call_my_mother ===
# topic:catching # slot:pitch # when:close_late
WALT: What would you call here?
JOSIE: My mother.
-> DONE

=== breathe_after ===
# topic:nerves # slot:pitch # when:close_late
JOSIE: Breathe, Walt.
WALT: After this one.
-> DONE

=== dot_turned_it_up ===
# topic:dot # slot:pitch # when:close_late
WALT: Dot's turned the radio up.
JOSIE: You can tell from here?
WALT: I can always tell.
-> DONE

=== glove_smaller ===
# topic:catching # slot:pitch # when:close_late
JOSIE: The glove shrinks when it's this close.
WALT: The catcher's?
JOSIE: Everybody's.
-> DONE

=== small_handwriting ===
# topic:scorebook # slot:pitch # when:close_late
WALT: My handwriting's gone tiny.
JOSIE: It does, when it's close.
WALT: You never said.
-> DONE

=== knees_gone_numb ===
# topic:knees # slot:pitch # when:close_late
WALT: How are the knees?
JOSIE: I can't feel them. That's how I know it's close.
-> DONE

=== dead_air ===
# topic:quiet # slot:break # when:close_late
WALT: I've got nothing.
JOSIE: Me neither.
WALT: They call that dead air.
JOSIE: Let it sit a second.
WALT: All right.
-> DONE

=== dot_iron ===
# topic:dot # slot:break # when:close_late
WALT: Dot used to iron through the close ones.
JOSIE: And now?
WALT: Now she stands there holding the iron.
JOSIE: Plugged in?
WALT: We lost a good shirt.
-> DONE

=== dent_confession ===
# topic:wagon # slot:break # when:close_late
WALT: Quick. Talk about anything.
JOSIE: I dented the Duchess.
WALT: You what? # engaged
JOSIE: Years ago. A small one.
WALT: We'll take this up after the last out.
-> DONE

=== cold_hands ===
# topic:nerves # slot:break # when:close_late
WALT: I thought I'd be used to this by now.
JOSIE: And?
WALT: My hands are cold.
JOSIE: Give me one. Good grief, Walt.
WALT: The other one's worse.
-> DONE

=== nobody_lost_yet ===
# topic:quiet # slot:break # when:close_late
JOSIE: You ever want it to just stay like this?
WALT: Like what?
JOSIE: Close. Nobody's had to lose it yet.
WALT: We'd run out of peanuts.
JOSIE: All right. Somebody can lose.
-> DONE

=== grocery_list ===
# topic:scorebook # slot:pitch # when:extras
WALT: Out of columns. I'm on the grocery list.
JOSIE: Who's up?
WALT: Onions.
-> DONE

=== knees_went_home ===
# topic:knees # slot:pitch # when:extras
WALT: Knees holding up?
JOSIE: They went home after the ninth.
-> DONE

=== not_tired ===
# topic:quiet # slot:pitch # when:extras
JOSIE: You tired?
WALT: No.
JOSIE: Me neither.
WALT: We ought to be.
-> DONE

=== thermos_enough ===
# topic:thermos # slot:pitch # when:extras # not:booth_thermos_confession,booth_thermos_spoon
JOSIE: Anything left in the thermos?
WALT: Enough.
JOSIE: For two?
WALT: Enough, Josie.
-> DONE

=== thermos_cap ===
# topic:thermos # slot:break # when:extras # after:thermos_enough # not:booth_thermos_confession,booth_thermos_spoon
WALT: Here. Before I change my mind.
JOSIE: Is that the thermos?
WALT: That's the cap. Just the cap.
JOSIE: Oh. So that's what's in there.
WALT: Now there's three of us who know.
-> DONE

=== hogs_by_name ===
# topic:radio # slot:break # when:extras
WALT: I did nineteen innings once, alone, at the farm station.
JOSIE: What'd you find to say?
WALT: By the end, hogs.
JOSIE: The prices?
WALT: The names.
-> DONE

=== umpire_grout ===
# topic:umpires # slot:break # when:extras
JOSIE: Catch long enough and the umpire starts confiding in you.
WALT: About what?
JOSIE: One of them was tiling a bathroom.
WALT: What do you say to that?
JOSIE: Your feet are crooked, too.
-> DONE

=== all_week ===
# topic:quiet # slot:break # when:extras
JOSIE: If this went on all week, would you stay?
WALT: Somebody has to keep the book.
JOSIE: That's not why.
WALT: No.
-> DONE

=== turnip ===
# topic:silly # slot:pitch # when:blowout
JOSIE: Name a vegetable you'd trust with the signs.
WALT: Turnip. # engaged
JOSIE: That was quick.
-> DONE

=== gerald ===
# topic:silly # slot:pitch # when:blowout
JOSIE: I've started naming the bats.
WALT: What's that one?
JOSIE: Lorraine. # engaged
WALT: Huh. It is.
-> DONE

=== hello_dot ===
# topic:dot # slot:pitch # when:blowout
WALT: You suppose anyone's still listening?
JOSIE: Dot is.
WALT: Hello, Dot.
-> DONE

=== dot_stove ===
# topic:dot # slot:pitch # when:blowout # after:hello_dot
WALT: Dot, did I leave the stove on?
JOSIE: She's in the house, Walt. She'd know.
-> DONE

=== peanut_balance ===
# topic:fingers # slot:pitch # when:blowout
JOSIE: I can balance a peanut on this finger.
WALT: The crooked one?
JOSIE: It's got a shelf.
-> DONE

=== hog_ask ===
# topic:hogs # slot:pitch # when:blowout
WALT: Ask me what a hog cost.
JOSIE: No.
WALT: Any year you like.
JOSIE: No, Walt.
-> DONE

=== hog_answer ===
# topic:hogs # slot:break # when:blowout # after:hog_ask
JOSIE: Fine. What did a hog cost?
WALT: On the hoof or dressed?
JOSIE: I've changed my mind.
WALT: On the hoof, then. It was a strong spring.
-> DONE

=== beetle_race ===
# topic:bev # slot:break # when:blowout
JOSIE: In the lopsided ones, our bullpen raced beetles.
WALT: Who had the fast one?
JOSIE: Bev. Took her ages to pick.
WALT: Why's that?
JOSIE: She shook off the first four.
-> DONE

=== which_base ===
# topic:silly # slot:break # when:blowout
JOSIE: If you were a base, which one?
WALT: First. People are so glad to get there.
JOSIE: I'd be third.
WALT: Why third?
JOSIE: I'm used to folks looking past me at the plate.
-> DONE

=== down_nine ===
# topic:catching # slot:break # when:blowout
JOSIE: I did my best catching ever down nine runs.
WALT: Who saw it?
JOSIE: Bev. Blocked everything she bounced.
WALT: She thank you?
JOSIE: She said I looked busy.
-> DONE

=== clean_page ===
# topic:scorebook # slot:pitch # when:scoreless
JOSIE: You draw a lovely zero.
WALT: I close them at the top. Some people don't.
-> DONE

=== somebody_score ===
# topic:quiet # slot:pitch # when:scoreless
WALT: Somebody has to score eventually.
JOSIE: Why?
WALT: Let me think.
-> DONE

=== legs_crossed ===
# topic:superstition # slot:pitch # when:scoreless
JOSIE: You haven't uncrossed your legs in ages.
WALT: I'm comfortable.
JOSIE: You're purple.
-> DONE

=== legs_asleep ===
# topic:superstition # slot:pitch # when:scoreless # after:legs_crossed
WALT: I can't feel my foot.
JOSIE: So uncross them.
WALT: With nobody on the board? No.
-> DONE

=== wrong_finger ===
# topic:fingers # slot:break # when:scoreless
JOSIE: No runs, you get scared of your own hand.
WALT: How do you mean?
JOSIE: Put down one wrong finger and that's the ballgame.
WALT: Did you ever?
JOSIE: Bev shook it off. Only time I was grateful.
-> DONE

=== hogs_unchanged ===
# topic:radio # slot:break # when:scoreless
WALT: Some mornings the hog sheet came in with no change at all.
JOSIE: What did you read?
WALT: Hogs, unchanged. Sheep, unchanged.
JOSIE: So you've trained for this.
WALT: This I'd do for free.
-> DONE

=== fog_game ===
# topic:memory # slot:break # when:scoreless
JOSIE: Ever see one finish nothing to nothing?
WALT: Once. Fog. They lost sight of center field.
JOSIE: The field or the fielder?
WALT: He walked in an hour later.
-> DONE

=== eraser_gone ===
# topic:scorebook # slot:pitch # when:slugfest
WALT: My eraser's gone.
JOSIE: Gone where?
WALT: Into the page, mostly.
-> DONE

=== almost_sorry ===
# topic:pitchers # slot:pitch # when:slugfest
JOSIE: I nearly felt sorry for the pitchers.
WALT: Nearly?
JOSIE: It passed.
-> DONE

=== no_pen ===
# topic:pencils # slot:pitch # when:slugfest
WALT: I'm down to the wood on this pencil.
JOSIE: I've got a pen.
WALT: I'll use my thumb.
-> DONE

=== next_sign ===
# topic:catching # slot:pitch # when:slugfest
WALT: All these runs, where does a catcher look?
JOSIE: At the next sign. Never up at the board.
-> DONE

=== bev_every_pitch ===
# topic:bev # slot:break # when:slugfest
JOSIE: Bev gave up a dozen runs once. Went over every pitch on the bus.
WALT: With you?
JOSIE: Four hours. She was right about one.
WALT: Which one?
JOSIE: The one I dropped.
-> DONE

=== chili_visit ===
# topic:mound # slot:break # when:slugfest # not:memory_soup
WALT: What do you say out there, with runs all over the place?
JOSIE: I asked Bev what was in her chili.
WALT: Did it settle her?
JOSIE: Two quick grounders.
WALT: And the chili?
JOSIE: She shook me off.
-> DONE

=== dot_other_side ===
# topic:dot # slot:break # when:slugfest
WALT: All this scoring, Dot'll have filled her page.
JOSIE: The mistakes page?
WALT: More runs, more chances.
JOSIE: What does she do when it's full?
WALT: Reads it to me.
-> DONE

=== smell_the_page ===
# topic:scorebook # slot:pitch # when:early
WALT: Smell that. New page.
JOSIE: I'm not smelling it.
WALT: You're missing out.
-> DONE

=== early_feet ===
# topic:umpires # slot:pitch # when:early
WALT: Watching the umpire's feet already?
JOSIE: They don't warm up, Walt. I've checked.
-> DONE

=== stairs_knees ===
# topic:knees # slot:pitch # when:early
WALT: Settled in?
JOSIE: Most of me. The knees are still on the stairs.
-> DONE

=== four_pencils ===
# topic:pencils # slot:pitch # when:early # not:booth_early_pencil
JOSIE: Four pencils? For one game?
WALT: I've been hurt before.
-> DONE

=== say_egg_salad ===
# topic:sandwich # slot:break # when:early # not:booth_sandwich_missing,booth_sandwich_napkin,booth_sandwich_bread
JOSIE: What's in the sandwich?
WALT: You know what's in it.
JOSIE: I like to hear you say it.
WALT: Egg salad.
JOSIE: There he is.
-> DONE

=== missing_curve ===
# topic:catching # slot:break # when:early
JOSIE: I'd spend the early innings finding out which pitch didn't show up.
WALT: There's always one?
JOSIE: Usually the one they bragged about.
WALT: Do you tell them?
JOSIE: I just stop asking for it.
-> DONE

=== hello_microphone ===
# topic:nerves # slot:break # when:early
WALT: I say hello to the microphone before you get here.
JOSIE: I know.
WALT: You know?
JOSIE: I wait in the hall till you're done.
-> DONE

=== scored_a_wedding ===
# topic:memory # slot:break # when:early
WALT: When I was eight I kept score of my uncle's wedding.
JOSIE: How'd he do?
WALT: Reached on an error.
JOSIE: Did he see the book?
WALT: My aunt did. She kept it.
-> DONE

=== last_pencil ===
# topic:pencils # slot:pitch # when:late # after:four_pencils # not:booth_early_pencil
WALT: This is the last pencil.
JOSIE: Out of four?
WALT: Don't say it like that.
-> DONE

=== last_fry ===
# topic:food # slot:pitch # when:late
JOSIE: Last french fry. Here.
WALT: You have it.
JOSIE: I'm holding it out, Walt.
-> DONE

=== which_door ===
# topic:wagon # slot:pitch # when:late # after:dent_confession
WALT: Which door?
JOSIE: What?
WALT: The dent, Josie.
JOSIE: Passenger side. I always get in quick.
-> DONE

=== humming ===
# topic:singing # slot:pitch # when:late # after:stretch_pretzel # not:re_single_humming
JOSIE: What's that tune?
WALT: What tune?
JOSIE: Dot will have it written down.
-> DONE

=== late_guessing ===
# topic:hitting # slot:break # when:late
JOSIE: Late in a game, tired pitchers get clever.
WALT: Is that bad?
JOSIE: Clever's slower. As a hitter I lived on clever.
WALT: So what do you tell them?
JOSIE: Throw the one you're sick of.
-> DONE

=== start_missing_it ===
# topic:quiet # slot:break # when:late
WALT: This is about when I start missing it.
JOSIE: It isn't over.
WALT: I know. I like to get ahead of it.
JOSIE: Move your chair in.
-> DONE

=== bus_driver ===
# topic:bus # slot:break # when:late
WALT: We had a bus driver nobody spoke to after a loss.
JOSIE: Out of respect?
WALT: He thought we hated him.
JOSIE: Did you ever tell him?
WALT: I sent a card. It said, nice driving.
-> DONE

=== still_writing ===
# topic:scorebook # slot:break # when:break_runs
WALT: Hang on, I'm still writing that in.
JOSIE: Take your time.
WALT: Don't talk.
JOSIE: All I said was...
WALT: I've put you down as a run batted in.
-> DONE

=== one_back ===
# topic:catching # slot:break # when:break_runs
WALT: When runs score, what's the catcher thinking on the way in?
JOSIE: About the one pitch you'd like back.
WALT: Just one?
JOSIE: You pick one. Or you're up all night with all of them.
-> DONE

=== wet_hen ===
# topic:skip # slot:break # when:break_runs
WALT: What do you tell a pitcher after runs come in?
JOSIE: The smart ones hand over a towel and sit down.
WALT: And Skip?
JOSIE: He told Bev the ladder's only tall once.
WALT: Did it help?
JOSIE: She's still asking.
-> DONE

=== lemonade_cord ===
# topic:booth # slot:break # when:break_runs
JOSIE: You stood up when they scored.
WALT: I never stand up. # engaged
JOSIE: Your cord took my lemonade.
WALT: Was there much in it?
JOSIE: There was all of it in it.
-> DONE

=== mustard_diamond ===
# topic:scorebook # slot:break # when:break_runs
WALT: Look at that. A little diamond, all filled in.
JOSIE: You went outside the line.
WALT: Where?
JOSIE: The yellow bit.
WALT: That's mustard. That's you. # engaged
-> DONE

=== knees_bill ===
# topic:knees # slot:break # when:break_quiet
JOSIE: Three up, three down. My knees used to love a half like that.
WALT: And now?
JOSIE: They were sitting down for it and they still said thanks.
-> DONE

=== dog_in_left ===
# topic:fielding # slot:break # when:break_quiet
WALT: Do fielders like it quick like that?
JOSIE: Love it. Nobody drifts off.
WALT: And the slow ones?
JOSIE: I once had a left fielder come in knowing the name of a dog.
-> DONE

=== dot_for_dot ===
# topic:dot # slot:break # when:break_quiet
JOSIE: What's that mark in the corner?
WALT: When they go in order, I leave a dot.
JOSIE: A dot. For Dot?
WALT: It's just a mark.
JOSIE: Does she know?
WALT: She counts them.
-> DONE

=== story_too_long ===
# topic:stories # slot:break # when:break_quiet
WALT: Three up, three down, and I had a story ready.
JOSIE: So tell it. # engaged
WALT: It needs two walks and a trip to the mound.
JOSIE: Is it the one with the ferry?
WALT: Not anymore.
-> DONE

=== barely_sat ===
# topic:food # slot:break # when:break_quiet
JOSIE: That was so quick my nachos are still hot.
WALT: Is that a good thing?
JOSIE: I've never had them hot. I don't care for it.
-> DONE

=== stretch_hum ===
# topic:singing # slot:break # when:stretch
JOSIE: Just hum, then.
WALT: I hummed once. The organist stopped.
JOSIE: Out of respect?
WALT: To see what was wrong with the organ.
-> DONE

=== stretch_wedding ===
# topic:singing # slot:break # when:stretch
JOSIE: Dot tells me you sang at your wedding.
WALT: She tells people that as a warning.
JOSIE: What was the song?
WALT: Nobody could say for certain.
-> DONE

=== stretch_pretzel ===
# topic:singing # slot:break # when:stretch
JOSIE: Half my pretzel if you sing.
WALT: The salty half?
JOSIE: One verse.
WALT: I'll move my lips.
JOSIE: That's a quarter of a pretzel.
-> DONE

=== stretch_low_part ===
# topic:singing # slot:break # when:stretch
JOSIE: What is it you're afraid of? The high part?
WALT: The high part's fine.
JOSIE: Everybody misses the high part.
WALT: I miss the low part.
-> DONE

=== stretch_duchess ===
# topic:singing # slot:break # when:stretch
JOSIE: All these years and I've never heard you sing.
WALT: No.
JOSIE: Not even in the car?
WALT: The Duchess has heard things.
JOSIE: Is that why the radio left?
-> DONE

=== stretch_hand_up ===
# topic:knees # slot:break # when:stretch
WALT: Hand up?
JOSIE: I've got it.
WALT: I know you've got it.
JOSIE: Pull.
WALT: There. And I'm still not singing.
-> DONE
