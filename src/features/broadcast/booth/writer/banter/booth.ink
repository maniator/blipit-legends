// Life in the booth: food, props, superstition, partners teasing.
// How to add to it: README.md. To play it in Inky, open banter.ink.

=== booth_thermos_coffee ===
# topic:thermos # slot:pitch # when:any
JOSIE: What's in the thermos?
WALT: Coffee.
JOSIE: I've never once smelled coffee.
-> DONE

=== booth_thermos_spoon ===
# topic:thermos # slot:break # when:any # after:booth_thermos_coffee
JOSIE: Why do you have a spoon?
WALT: For the coffee. In the thermos.
JOSIE: There's a noodle on it.
WALT: That's an old noodle.
JOSIE: That doesn't help you.
-> DONE

=== booth_thermos_confession ===
# topic:thermos # slot:pitch # when:late # after:booth_thermos_spoon
WALT: It's soup.
JOSIE: What is?
WALT: The thermos. Dot's idea. Let's move along.
-> DONE

=== booth_chair_sinking ===
# topic:chair # slot:pitch # when:any
WALT: Is this chair sinking?
JOSIE: Oh, thank goodness. I thought you were sad.
-> DONE

=== booth_chair_lower ===
# topic:chair # slot:break # when:any # after:booth_chair_sinking
WALT: How low is this chair now?
JOSIE: I can see hair and a pencil.
WALT: I've still got the plate.
JOSIE: Over the desk?
WALT: Between the microphone and your nachos. Don't eat the left side.
-> DONE

=== booth_pen_grip ===
# topic:pens # slot:pitch # when:any
WALT: Somebody left a new pen on my side.
JOSIE: That's from me.
WALT: It's got a grip on it, Josie.
-> DONE

=== booth_pen_using ===
# topic:pens # slot:break # when:any # after:booth_pen_grip
JOSIE: That's the pen I gave you.
WALT: Mine ran out.
JOSIE: And?
WALT: The grip's all right.
JOSIE: I'm writing that down.
WALT: With what? I've got the pen.
-> DONE

=== booth_book_mustard ===
# topic:scorebook # slot:pitch # when:any # not:mustard_diamond
JOSIE: What's this mark in your scorebook?
WALT: Mustard.
JOSIE: You've got it down as a groundout.
-> DONE

=== booth_duck_found ===
# topic:doodle # slot:pitch # when:any
WALT: There's a duck in my scorebook.
JOSIE: Is there.
WALT: In ink.
-> DONE

=== booth_duck_catcher ===
# topic:doodle # slot:pitch # when:any # after:booth_duck_found
JOSIE: About that duck in your book.
WALT: Go on.
JOSIE: It's a catcher.
-> DONE

=== booth_duck_number ===
# topic:doodle # slot:break # when:any # after:booth_duck_catcher
JOSIE: You gave my duck a number.
WALT: You said it was a catcher. Catchers have numbers.
JOSIE: Why eight?
WALT: There was a little snowman there. I used that.
JOSIE: That was the umpire.
-> DONE

=== booth_score_k ===
# topic:scorebook # slot:break # when:any
WALT: Know why a strikeout's a K?
JOSIE: S was taken.
WALT: By the sacrifice. That's right. Who told you?
JOSIE: Nobody. I figured somebody got there first.
-> DONE

=== booth_dot_index ===
# topic:dot # slot:pitch # when:any
WALT: Dot's list of my mistakes has an index now.
JOSIE: What's under B?
WALT: Balks. And Barbara.
-> DONE

=== booth_dot_barbara ===
# topic:dot # slot:break # when:any # after:booth_dot_index
JOSIE: Who's Barbara?
WALT: What?
JOSIE: On Dot's list. Under B.
WALT: Dot's sister. I called her Brenda.
JOSIE: Once?
WALT: At her wedding. I had the microphone.
-> DONE

=== booth_cat_chair ===
# topic:cat # slot:break # when:any
JOSIE: Dot called. You left the porch door open.
WALT: Was she upset?
JOSIE: There's a cat in your armchair.
WALT: We don't have a cat.
JOSIE: I'd take that up with the cat.
-> DONE

=== booth_cat_facing ===
# topic:cat # slot:pitch # when:any # after:booth_cat_chair
WALT: Any word on the cat?
JOSIE: Still in your armchair.
WALT: Which way's it facing?
JOSIE: The radio.
-> DONE

=== booth_cat_name ===
# topic:cat # slot:break # when:late # after:booth_cat_facing
JOSIE: Dot's named that cat.
WALT: Then it's staying. What'd she name it?
JOSIE: Walt.
WALT: After me?
JOSIE: It talks all through supper and it won't get out of the chair.
-> DONE

=== booth_wagon_sound ===
# topic:wagon # slot:pitch # when:any
WALT: The Duchess made a new sound on the way in.
JOSIE: Bad?
WALT: Cheerful. I didn't care for it.
-> DONE

=== booth_wagon_door ===
# topic:wagon # slot:break # when:any
JOSIE: The passenger door on your wagon doesn't open.
WALT: From the outside it does.
JOSIE: I was inside.
WALT: You got out.
JOSIE: Over the seat, past a spare tire and a birdbath.
-> DONE

=== booth_wagon_birdbath ===
# topic:wagon # slot:break # when:any # after:booth_wagon_door # not:booth_sandwich_bread
WALT: Say, that birdbath in the wagon.
JOSIE: The one I climbed over?
WALT: It's a surprise for Dot. Not a word.
JOSIE: Walt. She's listening.
WALT: It's for... a different Dot.
-> DONE

=== booth_cup_moved ===
# topic:superstition # slot:pitch # when:any
WALT: Put your cup back where it was.
JOSIE: Is this a superstition?
WALT: No. Little to the left.
-> DONE

=== booth_cup_drink ===
# topic:superstition # slot:pitch # when:any # after:booth_cup_moved
JOSIE: Am I allowed to drink from my cup yet?
WALT: Of course.
JOSIE: You flinched.
-> DONE

=== booth_pickle_nine ===
# topic:pickle # slot:pitch # when:any
JOSIE: I gave the pickle a nine.
WALT: You never give a nine.
JOSIE: The pickle lady knew my name.
-> DONE

=== booth_pickle_eight ===
# topic:pickle # slot:pitch # when:any # after:booth_pickle_nine
JOSIE: I went back. Pickle's an eight.
WALT: What happened?
JOSIE: She called me Janice.
-> DONE

=== booth_pretzel_four ===
# topic:food # slot:pitch # when:any
JOSIE: This pretzel's a four.
WALT: You finished it.
JOSIE: I had to be sure.
-> DONE

=== booth_macaroni_dog ===
# topic:food # slot:break # when:any
JOSIE: They've got a hot dog with macaroni on it.
WALT: On the side.
JOSIE: On it.
WALT: What did you give it?
JOSIE: A minute to explain itself.
WALT: How'd it do?
-> DONE

=== booth_potato ===
# topic:potato # slot:break # when:any
WALT: Is that a whole baked potato?
JOSIE: They sell them by section twelve.
WALT: Who eats a potato at a ballgame?
JOSIE: Me and one usher. We nod.
-> DONE

=== booth_peanut_bag ===
# topic:peanuts # slot:pitch # when:any
WALT: You're putting peanut shells in my bag.
JOSIE: In a bag.
WALT: It has a zipper, Josie.
-> DONE

=== booth_sandwich_missing ===
# topic:sandwich # slot:pitch # when:any
WALT: Have you seen my sandwich?
JOSIE: Egg salad? Wax paper?
WALT: Yes.
JOSIE: No.
-> DONE

=== booth_sandwich_napkin ===
# topic:sandwich # slot:break # when:any # after:booth_sandwich_missing
WALT: My sandwich is gone. There's just a napkin in there.
JOSIE: Anything on the napkin?
WALT: It says seven.
JOSIE: Well. Somebody's tough but honest.
-> DONE

=== booth_sandwich_bread ===
# topic:sandwich # slot:break # when:any # after:booth_sandwich_napkin
WALT: Seven. For my sandwich.
JOSIE: The egg's an eight. The bread dragged it down.
WALT: Dot bakes that bread.
JOSIE: Oh.
WALT: She's listening.
JOSIE: Nine.
-> DONE

=== booth_sandwich_memory ===
# topic:sandwich # slot:break # when:any # after:booth_sandwich_bread # not:say_egg_salad
JOSIE: What was in the sandwich?
WALT: You know what was in it.
JOSIE: I like to hear you say it.
WALT: Egg salad.
JOSIE: There he is.
-> DONE

=== booth_elevator_buns ===
# topic:elevator # slot:break # when:any
WALT: Where were you before the game?
JOSIE: Stuck in the elevator with a cart of hot dog buns.
WALT: How long?
JOSIE: Four buns.
-> DONE

=== booth_hook_key ===
# topic:key # slot:break # when:any
WALT: There's one coat hook in here. Your coat's on it.
JOSIE: Use the nail.
WALT: The nail's for the key.
JOSIE: What's the key for?
WALT: Nobody knows. It came with the nail.
-> DONE

=== booth_key_hooks ===
# topic:key # slot:break # when:any # after:booth_hook_key
JOSIE: I found out what that old key opens.
WALT: The one on the nail?
JOSIE: Closet down the hall.
WALT: What's in it?
JOSIE: Coat hooks.
-> DONE

=== booth_binoculars ===
# topic:binoculars # slot:pitch # when:any
WALT: What are you watching with my binoculars?
JOSIE: Pretzel line.
WALT: How's it look?
JOSIE: Loose.
-> DONE

=== booth_moth ===
# topic:moth # slot:pitch # when:any
JOSIE: There's a moth on your monitor.
WALT: I've been reading that as a decimal point.
-> DONE

=== booth_vending_owes ===
# topic:vending # slot:break # when:any
JOSIE: That vending machine still owes me a granola bar.
WALT: Row C?
JOSIE: How'd you know?
WALT: It gave me two.
JOSIE: When was this?
WALT: I thought it liked me.
-> DONE

=== booth_vending_square ===
# topic:vending # slot:pitch # when:any # after:booth_vending_owes
JOSIE: There's a granola bar on my chair.
WALT: The machine asked me to pass it along.
-> DONE

=== booth_crossword_six ===
# topic:crossword # slot:pitch # when:any
WALT: Six letters. Stubborn.
JOSIE: Walter.
-> DONE

=== booth_crossword_mulish ===
# topic:crossword # slot:pitch # when:any # after:booth_crossword_six
WALT: It was mulish. Six letters, stubborn.
JOSIE: Did you try Walter?
WALT: It fit.
-> DONE

=== booth_clock_fast ===
# topic:clock # slot:pitch # when:any
JOSIE: That clock's four minutes fast.
WALT: I set it that way. I like to be early.
-> DONE

=== booth_clock_fixed ===
# topic:clock # slot:pitch # when:any # after:booth_clock_fast
JOSIE: I fixed your clock.
WALT: I know. I've felt late ever since.
-> DONE

=== booth_bev_postcard ===
# topic:mail # slot:break # when:any
JOSIE: Got a postcard from Bev Ortega.
WALT: Your old roommate. What's it say?
JOSIE: It says no.
WALT: No what?
JOSIE: I don't know. I asked her something years ago.
-> DONE

=== booth_bev_question ===
# topic:mail # slot:pitch # when:any # after:booth_bev_postcard
JOSIE: I remembered what I asked Bev.
WALT: The postcard that said no?
JOSIE: Curveball?
-> DONE

=== booth_humming ===
# topic:humming # slot:pitch # when:any # not:humming,re_single_humming
JOSIE: You're humming.
WALT: That's the refrigerator.
JOSIE: It just did a key change.
-> DONE

=== booth_fridge_humming ===
# topic:humming # slot:pitch # when:any # after:booth_humming # not:re_single_humming,humming
WALT: Now I'm humming, I suppose.
JOSIE: No, that's the refrigerator. It's in tune.
-> DONE

=== booth_handwriting ===
# topic:handwriting # slot:pitch # when:any
WALT: What does this say?
JOSIE: That's your handwriting.
WALT: I know whose it is. What's it say?
-> DONE

=== booth_door_sign ===
# topic:nameplate # slot:break # when:any
WALT: They put an extra N on my name. On the door.
JOSIE: Where?
WALT: At the end. Brannigann.
JOSIE: Like it doesn't know when to stop.
WALT: I'm having it fixed.
JOSIE: I paid for that.
-> DONE

=== booth_ice_knee ===
# topic:knees # slot:pitch # when:any
WALT: What's the ice for, your drink?
JOSIE: Left knee. Right one had it first.
-> DONE

=== booth_finger_mailbox ===
# topic:fingers # slot:pitch # when:any # not:story_finger_1,story_finger_2,story_finger_3
WALT: How'd you bend that finger, again?
JOSIE: Umbrella.
WALT: Last time it was a mailbox.
JOSIE: In the rain.
-> DONE

=== booth_skip_dog ===
# topic:skip # slot:break # when:any
JOSIE: Skip Tolliver used to say a wet dog knows his own porch.
WALT: Meaning what?
JOSIE: We think it meant bunt.
WALT: You think?
JOSIE: We bunted. He looked surprised.
-> DONE

=== booth_skip_dog_again ===
# topic:skip # slot:pitch # when:any # after:booth_skip_dog
WALT: That wet dog of Skip's. On the porch.
JOSIE: Yeah?
WALT: Was the dog coming or going?
-> DONE

=== booth_paper_ball ===
# topic:wastebasket # slot:pitch # when:any
WALT: You've missed that wastebasket six times.
JOSIE: I'm seeing it well, though.
-> DONE

=== booth_paper_ball_in ===
# topic:wastebasket # slot:break # when:any # after:booth_paper_ball
JOSIE: I made one. In the wastebasket.
WALT: I didn't see it.
JOSIE: It's in there. Look.
WALT: I see paper in a basket. I can't score a rumor.
-> DONE

=== booth_card_sign ===
# topic:card # slot:pitch # when:any
JOSIE: Sign this. Lou in the mailroom's retiring.
WALT: What should I put?
JOSIE: Good luck, Lou.
-> DONE

=== booth_card_envelope ===
# topic:card # slot:break # when:any # after:booth_card_sign
JOSIE: You filled up Lou's whole card.
WALT: I had a few memories.
JOSIE: Nobody else can sign it.
WALT: There's room on the back.
JOSIE: The back says see envelope.
-> DONE

=== booth_mustache ===
# topic:photograph # slot:break # when:any
JOSIE: Who's this in the photo with the mustache?
WALT: That's me. Minor-league days. The whole bus grew one.
JOSIE: For luck?
WALT: We'd lost nine straight.
JOSIE: Did it help?
WALT: It itched.
-> DONE

=== booth_notebook_wise ===
# topic:notebook # slot:pitch # when:any
JOSIE: You hear a good fastball before you see it.
WALT: Say that again, slower.
JOSIE: Say what?
-> DONE

=== booth_view_curve ===
# topic:view # slot:pitch # when:any
WALT: From up here, every curveball looks hittable.
JOSIE: Everything's hittable from a chair.
-> DONE

=== booth_installments ===
# topic:catching # slot:pitch # when:any
JOSIE: You can spot a tired catcher by how they stand up.
WALT: How's that?
JOSIE: In stages.
-> DONE

=== booth_slippers ===
# topic:slippers # slot:pitch # when:any
JOSIE: Are those slippers?
WALT: Indoor loafers.
JOSIE: They've got fleece in them.
WALT: Indoors.
-> DONE

=== booth_label_chair ===
# topic:labels # slot:break # when:any
JOSIE: Why does my chair have a label on it?
WALT: I got a label maker.
JOSIE: It says chair.
WALT: I was practicing.
-> DONE

=== booth_label_popcorn ===
# topic:labels # slot:pitch # when:any # after:booth_label_chair
JOSIE: Now there's a label on my popcorn.
WALT: What's it say?
JOSIE: Walt.
-> DONE

=== booth_label_thermos ===
# topic:labels # slot:pitch # when:any # after:booth_label_popcorn
WALT: Who's been at my label maker?
JOSIE: Why?
WALT: My thermos says "suspicious."
-> DONE

=== booth_gerald ===
# topic:ceiling # slot:break # when:any
WALT: Did you hear something in the ceiling?
JOSIE: That's Gerald.
WALT: Who's Gerald?
JOSIE: No idea. He goes left to right.
WALT: Every game?
JOSIE: Around now.
-> DONE

=== booth_gerald_home ===
# topic:ceiling # slot:pitch # when:any # after:booth_gerald
WALT: There's Gerald in the ceiling again. Right to left.
JOSIE: Huh. Heading home.
-> DONE

=== booth_letter_chewing ===
# topic:letters # slot:break # when:any
WALT: We got a letter about you.
JOSIE: A nice one?
WALT: Says you chew on the air.
JOSIE: Signed?
WALT: A concerned listener. In my wife's handwriting.
-> DONE

=== booth_letter_reply ===
# topic:letters # slot:pitch # when:any # after:booth_letter_chewing
JOSIE: I wrote back to that concerned listener.
WALT: Dot? What'd you say?
JOSIE: Sent her a pretzel.
-> DONE

=== booth_bobblehead ===
# topic:bobblehead # slot:pitch # when:any
WALT: They're making a bobblehead of me.
JOSIE: Does it look like you?
WALT: It nods.
JOSIE: Then no.
-> DONE

=== booth_shortcut_lake ===
# topic:shortcut # slot:pitch # when:any
JOSIE: I tried your shortcut. I passed a lake.
WALT: Which side?
JOSIE: Both.
-> DONE

=== booth_nap_gravy ===
# topic:nap # slot:break # when:any
JOSIE: You were asleep before the game.
WALT: I was going over the lineups.
JOSIE: You asked for gravy.
WALT: How did I ask?
JOSIE: Very politely.
-> DONE

=== booth_sing_stretch ===
# topic:singing # slot:break # when:stretch
JOSIE: You're taking a breath, Walt.
WALT: I might sing.
JOSIE: Dot's on the phone.
WALT: What's she say?
JOSIE: She just says "Walter."
WALT: I'll hum.
-> DONE

=== booth_early_pencil ===
# topic:pencil # slot:pitch # when:early
JOSIE: That pencil's an inch long.
WALT: It's got nine innings in it.
JOSIE: And then?
WALT: Dot has a jar.
-> DONE

=== booth_early_snack_plan ===
# topic:planning # slot:break # when:early
WALT: What's all this on the napkin?
JOSIE: My eating order. Pretzel early, nachos in the middle.
WALT: Who's this at the end?
JOSIE: Pie. You don't bring in pie with nobody on.
-> DONE

=== booth_late_pie ===
# topic:planning # slot:break # when:late # after:booth_early_snack_plan
WALT: Did you ever get to the pie?
JOSIE: They were out.
WALT: You waited too long.
JOSIE: I left the nachos in one inning too many.
WALT: Everybody could see it but you.
-> DONE

=== booth_bat_sound ===
# topic:sound # slot:pitch # when:any
JOSIE: The bat sounds different from up here.
WALT: Different how?
JOSIE: Late.
-> DONE

=== booth_miss_crouch ===
# topic:catching # slot:break # when:any
WALT: Do you ever miss it? Being down there?
JOSIE: When somebody blocks a bad one and nobody claps.
WALT: You'd clap?
JOSIE: I'd know.
-> DONE

=== booth_listening ===
# topic:quiet # slot:pitch # when:any
WALT: Sometimes I just sit and listen.
JOSIE: What do you hear?
WALT: You, mostly. Chewing.
-> DONE

=== booth_macaroni_verdict ===
# topic:food # slot:pitch # when:any # after:booth_macaroni_dog
JOSIE: Six, by the way.
WALT: What is?
JOSIE: The macaroni hot dog. It argued well.
-> DONE
