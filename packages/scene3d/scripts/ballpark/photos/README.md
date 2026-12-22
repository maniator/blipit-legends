# Ballpark photographs

`build.py` turns ambientCG 1K photographs into the files in `packages/scene3d/public/broadcast/ballpark/photos/`. Ground pictures are stored relative to their own average so the tuned field colours, mowing pattern and damp patches survive.

| File            | Source                                        | Used for                      |
| --------------- | --------------------------------------------- | ----------------------------- |
| `grass.webp`    | Grass004                                      | Outfield and infield grass    |
| `clay.webp`     | Ground054                                     | Infield clay, warning track   |
| `concrete.webp` | Concrete034                                   | Stands and other masonry      |
| `facades.webp`  | Facade018A, Facade019A, Facade020A, Facade006 | City buildings, one per layer |

All are from [ambientCG](https://ambientcg.com), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). They were read from the CC0 mirror `nyuuzyou/ambientcg` on Hugging Face.
