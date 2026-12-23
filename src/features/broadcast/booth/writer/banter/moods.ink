// How the booth changes with the shape of the game.
// How to add to it: README.md. To play it in Inky, open banter.ink.

=== quiet_both ===
# topic:quiet # slot:pitch # when:close_late
JIM: You stopped talking.
WALT: So did you.
-> DONE

=== call_my_mother ===
# topic:catching # slot:pitch # when:close_late
WALT: What would you call here?
JIM: My mother.
-> DONE

=== breathe_after ===
# topic:nerves # slot:pitch # when:close_late
JIM: Breathe, Walt.
WALT: After this one.
-> DONE

=== dot_turned_it_up ===
# topic:dot # slot:pitch # when:close_late
WALT: Dot's turned the radio up.
JIM: You can tell from here?
WALT: I can always tell.
-> DONE

=== glove_smaller ===
# topic:catching # slot:pitch # when:close_late
JIM: The glove shrinks when it's this close.
WALT: The catcher's?
JIM: Everybody's.
-> DONE

=== small_handwriting ===
# topic:scorebook # slot:pitch # when:close_late
WALT: My handwriting's gone tiny.
JIM: It does, when it's close.
WALT: You never said.
-> DONE

=== knees_gone_numb ===
# topic:knees # slot:pitch # when:close_late
WALT: How are the knees?
JIM: I can't feel them. That's how I know it's close.
-> DONE

=== dead_air ===
# topic:quiet # slot:break # when:close_late
WALT: I've got nothing.
JIM: Me neither.
WALT: They call that dead air.
JIM: Let it sit a second.
WALT: All right.
-> DONE

=== dot_iron ===
# topic:dot # slot:break # when:close_late
WALT: Dot used to iron through the close ones.
JIM: And now?
WALT: Now she stands there holding the iron.
JIM: Plugged in?
WALT: We lost a good shirt.
-> DONE

=== dent_confession ===
# topic:wagon # slot:break # when:close_late
WALT: Quick. Talk about anything.
JIM: I dented the Duchess.
WALT: You what? # engaged
JIM: Years ago. A small one.
WALT: We'll take this up after the last out.
-> DONE

=== cold_hands ===
# topic:nerves # slot:break # when:close_late
WALT: I thought I'd be used to this by now.
JIM: And?
WALT: My hands are cold.
JIM: Give me one. Good grief, Walt.
WALT: The other one's worse.
-> DONE

=== nobody_lost_yet ===
# topic:quiet # slot:break # when:close_late
JIM: You ever want it to just stay like this?
WALT: Like what?
JIM: Close. Nobody's had to lose it yet.
WALT: We'd run out of peanuts.
JIM: All right. Somebody can lose.
-> DONE

=== grocery_list ===
# topic:scorebook # slot:pitch # when:extras
WALT: Out of columns. I'm on the grocery list.
JIM: Who's up?
WALT: Onions.
-> DONE

=== knees_went_home ===
# topic:knees # slot:pitch # when:extras
WALT: Knees holding up?
JIM: They went home after the ninth.
-> DONE

=== not_tired ===
# topic:quiet # slot:pitch # when:extras
JIM: You tired?
WALT: No.
JIM: Me neither.
WALT: We ought to be.
-> DONE

=== thermos_enough ===
# topic:thermos # slot:pitch # when:extras # not:booth_thermos_confession,booth_thermos_spoon
JIM: Anything left in the thermos?
WALT: Enough.
JIM: For two?
WALT: Enough, Jim.
-> DONE

=== thermos_cap ===
# topic:thermos # slot:break # when:extras # after:thermos_enough # not:booth_thermos_confession,booth_thermos_spoon
WALT: Here. Before I change my mind.
JIM: Is that the thermos?
WALT: That's the cap. Just the cap.
JIM: Oh. So that's what's in there.
WALT: Now there's three of us who know.
-> DONE

=== hogs_by_name ===
# topic:radio # slot:break # when:extras
WALT: I did nineteen innings once, alone, at the farm station.
JIM: What'd you find to say?
WALT: By the end, hogs.
JIM: The prices?
WALT: The names.
-> DONE

=== umpire_grout ===
# topic:umpires # slot:break # when:extras
JIM: Catch long enough and the umpire starts confiding in you.
WALT: About what?
JIM: One of them was tiling a bathroom.
WALT: What do you say to that?
JIM: Your feet are crooked, too.
-> DONE

=== all_week ===
# topic:quiet # slot:break # when:extras
JIM: If this went on all week, would you stay?
WALT: Somebody has to keep the book.
JIM: That's not why.
WALT: No.
-> DONE

=== turnip ===
# topic:silly # slot:pitch # when:blowout
JIM: Name a vegetable you'd trust with the signs.
WALT: Turnip. # engaged
JIM: That was quick.
-> DONE

=== gerald ===
# topic:silly # slot:pitch # when:blowout
JIM: I've started naming the bats.
WALT: What's that one?
JIM: Lorraine. # engaged
WALT: Huh. It is.
-> DONE

=== hello_dot ===
# topic:dot # slot:pitch # when:blowout
WALT: You suppose anyone's still listening?
JIM: Dot is.
WALT: Hello, Dot.
-> DONE

=== dot_stove ===
# topic:dot # slot:pitch # when:blowout # after:hello_dot
WALT: Dot, did I leave the stove on?
JIM: She's in the house, Walt. She'd know.
-> DONE

=== peanut_balance ===
# topic:fingers # slot:pitch # when:blowout
JIM: I can balance a peanut on this finger.
WALT: The crooked one?
JIM: It's got a shelf.
-> DONE

=== hog_ask ===
# topic:hogs # slot:pitch # when:blowout
WALT: Ask me what a hog cost.
JIM: No.
WALT: Any year you like.
JIM: No, Walt.
-> DONE

=== hog_answer ===
# topic:hogs # slot:break # when:blowout # after:hog_ask
JIM: Fine. What did a hog cost?
WALT: On the hoof or dressed?
JIM: I've changed my mind.
WALT: On the hoof, then. It was a strong spring.
-> DONE

=== beetle_race ===
# topic:gus # slot:break # when:blowout
JIM: In the lopsided ones, our bullpen raced beetles.
WALT: Who had the fast one?
JIM: Gus. Took him ages to pick.
WALT: Why's that?
JIM: He shook off the first four.
-> DONE

=== which_base ===
# topic:silly # slot:break # when:blowout
JIM: If you were a base, which one?
WALT: First. People are so glad to get there.
JIM: I'd be third.
WALT: Why third?
JIM: I'm used to folks looking past me at the plate.
-> DONE

=== down_nine ===
# topic:catching # slot:break # when:blowout
JIM: I did my best catching ever down nine runs.
WALT: Who saw it?
JIM: Gus. Blocked everything he bounced.
WALT: He thank you?
JIM: He said I looked busy.
-> DONE

=== clean_page ===
# topic:scorebook # slot:pitch # when:scoreless
JIM: You draw a lovely zero.
WALT: I close them at the top. Some people don't.
-> DONE

=== somebody_score ===
# topic:quiet # slot:pitch # when:scoreless
WALT: Somebody has to score eventually.
JIM: Why?
WALT: Let me think.
-> DONE

=== legs_crossed ===
# topic:superstition # slot:pitch # when:scoreless
JIM: You haven't uncrossed your legs in ages.
WALT: I'm comfortable.
JIM: You're purple.
-> DONE

=== legs_asleep ===
# topic:superstition # slot:pitch # when:scoreless # after:legs_crossed
WALT: I can't feel my foot.
JIM: So uncross them.
WALT: With nobody on the board? No.
-> DONE

=== wrong_finger ===
# topic:fingers # slot:break # when:scoreless
JIM: No runs, you get scared of your own hand.
WALT: How do you mean?
JIM: Put down one wrong finger and that's the ballgame.
WALT: Did you ever?
JIM: Gus shook it off. Only time I was grateful.
-> DONE

=== hogs_unchanged ===
# topic:radio # slot:break # when:scoreless
WALT: Some mornings the hog sheet came in with no change at all.
JIM: What did you read?
WALT: Hogs, unchanged. Sheep, unchanged.
JIM: So you've trained for this.
WALT: This I'd do for free.
-> DONE

=== fog_game ===
# topic:memory # slot:break # when:scoreless
JIM: Ever see one finish nothing to nothing?
WALT: Once. Fog. They lost sight of center field.
JIM: The field or the fielder?
WALT: He walked in an hour later.
-> DONE

=== eraser_gone ===
# topic:scorebook # slot:pitch # when:slugfest
WALT: My eraser's gone.
JIM: Gone where?
WALT: Into the page, mostly.
-> DONE

=== almost_sorry ===
# topic:pitchers # slot:pitch # when:slugfest
JIM: I nearly felt sorry for the pitchers.
WALT: Nearly?
JIM: It passed.
-> DONE

=== no_pen ===
# topic:pencils # slot:pitch # when:slugfest
WALT: I'm down to the wood on this pencil.
JIM: I've got a pen.
WALT: I'll use my thumb.
-> DONE

=== next_sign ===
# topic:catching # slot:pitch # when:slugfest
WALT: All these runs, where does a catcher look?
JIM: At the next sign. Never up at the board.
-> DONE

=== bev_every_pitch ===
# topic:gus # slot:break # when:slugfest
JIM: Gus gave up a dozen runs once. Went over every pitch on the bus.
WALT: With you?
JIM: Four hours. He was right about one.
WALT: Which one?
JIM: The one I dropped.
-> DONE

=== chili_visit ===
# topic:mound # slot:break # when:slugfest # not:memory_soup
WALT: What do you say out there, with runs all over the place?
JIM: I asked Gus what was in his chili.
WALT: Did it settle him?
JIM: Two quick grounders.
WALT: And the chili?
JIM: He shook me off.
-> DONE

=== dot_other_side ===
# topic:dot # slot:break # when:slugfest
WALT: All this scoring, Dot'll have filled her page.
JIM: The mistakes page?
WALT: More runs, more chances.
JIM: What does she do when it's full?
WALT: Reads it to me.
-> DONE

=== smell_the_page ===
# topic:scorebook # slot:pitch # when:early
WALT: Smell that. New page.
JIM: I'm not smelling it.
WALT: You're missing out.
-> DONE

=== early_feet ===
# topic:umpires # slot:pitch # when:early
WALT: Watching the umpire's feet already?
JIM: They don't warm up, Walt. I've checked.
-> DONE

=== stairs_knees ===
# topic:knees # slot:pitch # when:early
WALT: Settled in?
JIM: Most of me. The knees are still on the stairs.
-> DONE

=== four_pencils ===
# topic:pencils # slot:pitch # when:early # not:booth_early_pencil
JIM: Four pencils? For one game?
WALT: I've been hurt before.
-> DONE

=== say_egg_salad ===
# topic:sandwich # slot:break # when:early # not:booth_sandwich_missing,booth_sandwich_napkin,booth_sandwich_bread
JIM: What's in the sandwich?
WALT: You know what's in it.
JIM: I like to hear you say it.
WALT: Egg salad.
JIM: There he is.
-> DONE

=== missing_curve ===
# topic:catching # slot:break # when:early
JIM: I'd spend the early innings finding out which pitch didn't show up.
WALT: There's always one?
JIM: Usually the one they bragged about.
WALT: Do you tell them?
JIM: I just stop asking for it.
-> DONE

=== hello_microphone ===
# topic:nerves # slot:break # when:early
WALT: I say hello to the microphone before you get here.
JIM: I know.
WALT: You know?
JIM: I wait in the hall till you're done.
-> DONE

=== scored_a_wedding ===
# topic:memory # slot:break # when:early
WALT: When I was eight I kept score of my uncle's wedding.
JIM: How'd he do?
WALT: Reached on an error.
JIM: Did he see the book?
WALT: My aunt did. She kept it.
-> DONE

=== last_pencil ===
# topic:pencils # slot:pitch # when:late # after:four_pencils # not:booth_early_pencil
WALT: This is the last pencil.
JIM: Out of four?
WALT: Don't say it like that.
-> DONE

=== last_fry ===
# topic:food # slot:pitch # when:late
JIM: Last french fry. Here.
WALT: You have it.
JIM: I'm holding it out, Walt.
-> DONE

=== which_door ===
# topic:wagon # slot:pitch # when:late # after:dent_confession
WALT: Which door?
JIM: What?
WALT: The dent, Jim.
JIM: Passenger side. I always get in quick.
-> DONE

=== humming ===
# topic:singing # slot:pitch # when:late # after:stretch_pretzel # not:re_single_humming
JIM: What's that tune?
WALT: What tune?
JIM: Dot will have it written down.
-> DONE

=== late_guessing ===
# topic:hitting # slot:break # when:late
JIM: Late in a game, tired pitchers get clever.
WALT: Is that bad?
JIM: Clever's slower. As a hitter I lived on clever.
WALT: So what do you tell them?
JIM: Throw the one you're sick of.
-> DONE

=== start_missing_it ===
# topic:quiet # slot:break # when:late
WALT: This is about when I start missing it.
JIM: It isn't over.
WALT: I know. I like to get ahead of it.
JIM: Move your chair in.
-> DONE

=== bus_driver ===
# topic:bus # slot:break # when:late
WALT: We had a bus driver nobody spoke to after a loss.
JIM: Out of respect?
WALT: He thought we hated him.
JIM: Did you ever tell him?
WALT: I sent a card. It said, nice driving.
-> DONE

=== still_writing ===
# topic:scorebook # slot:break # when:break_runs
WALT: Hang on, I'm still writing that in.
JIM: Take your time.
WALT: Don't talk.
JIM: All I said was...
WALT: I've put you down as a run batted in.
-> DONE

=== one_back ===
# topic:catching # slot:break # when:break_runs
WALT: When runs score, what's the catcher thinking on the way in?
JIM: About the one pitch you'd like back.
WALT: Just one?
JIM: You pick one. Or you're up all night with all of them.
-> DONE

=== wet_hen ===
# topic:skip # slot:break # when:break_runs
WALT: What do you tell a pitcher after runs come in?
JIM: The smart ones hand over a towel and sit down.
WALT: And Skip?
JIM: He told Gus the ladder's only tall once.
WALT: Did it help?
JIM: He's still asking.
-> DONE

=== lemonade_cord ===
# topic:booth # slot:break # when:break_runs
JIM: You stood up when they scored.
WALT: I never stand up. # engaged
JIM: Your cord took my lemonade.
WALT: Was there much in it?
JIM: There was all of it in it.
-> DONE

=== mustard_diamond ===
# topic:scorebook # slot:break # when:break_runs
WALT: Look at that. A little diamond, all filled in.
JIM: You went outside the line.
WALT: Where?
JIM: The yellow bit.
WALT: That's mustard. That's you. # engaged
-> DONE

=== knees_bill ===
# topic:knees # slot:break # when:break_quiet
JIM: Three up, three down. My knees used to love a half like that.
WALT: And now?
JIM: They were sitting down for it and they still said thanks.
-> DONE

=== dog_in_left ===
# topic:fielding # slot:break # when:break_quiet
WALT: Do fielders like it quick like that?
JIM: Love it. Nobody drifts off.
WALT: And the slow ones?
JIM: I once had a left fielder come in knowing the name of a dog.
-> DONE

=== dot_for_dot ===
# topic:dot # slot:break # when:break_quiet
JIM: What's that mark in the corner?
WALT: When they go in order, I leave a dot.
JIM: A dot. For Dot?
WALT: It's just a mark.
JIM: Does she know?
WALT: She counts them.
-> DONE

=== story_too_long ===
# topic:stories # slot:break # when:break_quiet
WALT: Three up, three down, and I had a story ready.
JIM: So tell it. # engaged
WALT: It needs two walks and a trip to the mound.
JIM: Is it the one with the ferry?
WALT: Not anymore.
-> DONE

=== barely_sat ===
# topic:food # slot:break # when:break_quiet
JIM: That was so quick my nachos are still hot.
WALT: Is that a good thing?
JIM: I've never had them hot. I don't care for it.
-> DONE

=== stretch_hum ===
# topic:singing # slot:break # when:stretch
JIM: Just hum, then.
WALT: I hummed once. The organist stopped.
JIM: Out of respect?
WALT: To see what was wrong with the organ.
-> DONE

=== stretch_wedding ===
# topic:singing # slot:break # when:stretch
JIM: Dot tells me you sang at your wedding.
WALT: She tells people that as a warning.
JIM: What was the song?
WALT: Nobody could say for certain.
-> DONE

=== stretch_pretzel ===
# topic:singing # slot:break # when:stretch
JIM: Half my pretzel if you sing.
WALT: The salty half?
JIM: One verse.
WALT: I'll move my lips.
JIM: That's a quarter of a pretzel.
-> DONE

=== stretch_low_part ===
# topic:singing # slot:break # when:stretch
JIM: What is it you're afraid of? The high part?
WALT: The high part's fine.
JIM: Everybody misses the high part.
WALT: I miss the low part.
-> DONE

=== stretch_duchess ===
# topic:singing # slot:break # when:stretch
JIM: All these years and I've never heard you sing.
WALT: No.
JIM: Not even in the car?
WALT: The Duchess has heard things.
JIM: Is that why the radio left?
-> DONE

=== stretch_hand_up ===
# topic:knees # slot:break # when:stretch
WALT: Hand up?
JIM: I've got it.
WALT: I know you've got it.
JIM: Pull.
WALT: There. And I'm still not singing.
-> DONE
