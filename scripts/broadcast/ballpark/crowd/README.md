# Spectator pipeline

`build.py` turns CC0 MakeHuman data into `public/broadcast/ballpark/crowd.bin`: thirteen body types at four levels of detail, plus one matrix texture holding every key pose for every body. The command and pinned versions are at the top of the file, and the input wheel is checked by hash.

| File          | Role                                                                    |
| ------------- | ----------------------------------------------------------------------- |
| `mpfb.py`     | Reads the base mesh, targets and rig; blends age, sex, build and height |
| `cast.py`     | The body types                                                          |
| `body.py`     | Clothing shell, shoes, face and hands. No unclothed body is assembled   |
| `headwear.py` | Hair, caps, sunglasses and hand props                                   |
| `skeleton.py` | Twenty-bone skeleton and the inverse-kinematics solver                  |
| `poses.py`    | Key poses as goals, solved separately for each body                     |

Everything personal (skin, hair colour, clothing length and pattern, accessories, face proportions) is chosen in the browser, so it costs no download.

`mouth.py` decides how far each point of the face follows the jaw. The shader swings the jaw and shapes the lips from that, following the vowels in `crowd/lyrics.ts`; `joined.test.ts` checks that hands and heads stay on their bodies in every pose and that people in the aisles stand on the steps.
