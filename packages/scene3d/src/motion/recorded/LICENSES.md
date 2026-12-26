# Recorded movement

`people.json`, `habits.json`, `running.json`, `fielding.json`, `celebrating.json` and `swing.ts` hold recorded human
movement, converted by the scripts in `packages/scene3d/scripts/motion/recorded/`. The recordings keep their own licenses and
are not covered by this repository's GPL-3.0 license.

## Swinging, running, pitching, fielding, jumping and greeting: Carnegie Mellon motion capture

"The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from
NSF EIA-0196217." Subject 124, trial 7 (swinging); subject 9, trials 4, 7, 9 and 11, subject 35, trials 20, 22
and 24, and subject 102, trial 10 (running); subject 124, trials 1 and 2 (pitching, also behind every hard
throw), subject 26, trial 9 (reaching for the ground) and subject 34, trial 1 (an easy throw); subject 49, trials 2
and 3 (jumping up and down); subjects 20 and 21, trial 11 (high fives); subject 18, trial 1 and subject 19, trial 2
(handshakes). Free for research and commercial projects; the data may not be resold directly, even in converted form.
Taken from the BVH copy at https://github.com/una-dinosauria/cmu-mocap.
Changes: hip and chest angles of two swings were measured and re-timed; single strides were cut out, averaged and fitted to another skeleton; hops and greetings were cut out and fitted to it. Pitches, throws and the reach were cut out, re-timed, lengthened and fitted to another skeleton, one of them mirrored.

## Walking: 100STYLE

"100STYLE" by Ian Mason, Sebastian Starke and Taku Komura (2022), https://www.ianxmason.com/100style/,
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Taken from the SOMA conversion at
https://huggingface.co/datasets/seu-zuxing/100STYLE-SOMA. Changes: six strides of the "Neutral" forward walk
were cut out, resampled and fitted to another skeleton.

## Standing, fidgeting, habits, talk, sitting, cheering, clapping and sulking: Microsoft Rocketbox

https://github.com/microsoft/Microsoft-Rocketbox. Changes: cut, mirrored, resampled and fitted to another skeleton.

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
