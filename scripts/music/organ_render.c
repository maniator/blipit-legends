/* Offline setBfree renderer (GPL-2.0-or-later, links setBfree sources).
 * usage: organ_render events.txt out.wav seconds [setBfree.cfg]
 * event lines, time-sorted:  T M b0 b1 b2 | T F function.name 0-127 | T D manual(0-2) nine-digits */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#include <stdint.h>
#include "global_inst.h"
#include "main.h"
#include "midi.h"
#include "cfgParser.h"
#include "program.h"
#include "pgmParser.h"
#include "state.h"
#include "vibrato.h"
#include "tonegen.h"
double SampleRateD = 48000.0;
const ConfigDoc* mainDoc () { return NULL; }
int mainConfig (ConfigContext* c) { (void)c; return 0; }
int main (int argc, char** argv) {
	if (argc < 4) return 2;
	FILE* ev = fopen (argv[1], "r"); FILE* o = fopen (argv[2], "wb");
	if (!ev || !o) { perror ("open"); return 2; }
	long total = (long)(atof (argv[3]) * SampleRateD), n = 0;
	srand (1908);
	struct b_instance I = {0};
	I.state = allocRunningConfig (); I.progs = allocProgs (); I.reverb = allocReverb ();
	I.whirl = allocWhirl (); I.midicfg = allocMidiCfg (I.state); I.synth = allocTonegen ();
	I.preamp = allocPreamp ();
	initControllerTable (I.midicfg); midiPrimeControllerMapping (I.midicfg);
	if (argc > 4 && parseConfigurationFile (&I, argv[4]) < 0) return 3;
	initToneGenerator (I.synth, I.midicfg); initVibrato (I.synth, I.midicfg);
	initPreamp (I.preamp, I.midicfg); initReverb (I.reverb, I.midicfg, SampleRateD);
	initWhirl (I.whirl, I.midicfg, SampleRateD); initRunningConfig (I.state, I.midicfg);
	initMidiTables (I.midicfg);
	uint32_t br = 48000 * 8, sr = 48000, dl = total * 8, rl = dl + 36, f = 16;
	uint16_t fmt = 3, ch = 2, ba = 8, bits = 32; /* float32 stereo */
	fwrite ("RIFF", 1, 4, o); fwrite (&rl, 4, 1, o); fwrite ("WAVEfmt ", 1, 8, o); fwrite (&f, 4, 1, o);
	fwrite (&fmt, 2, 1, o); fwrite (&ch, 2, 1, o); fwrite (&sr, 4, 1, o); fwrite (&br, 4, 1, o);
	fwrite (&ba, 2, 1, o); fwrite (&bits, 2, 1, o); fwrite ("data", 1, 4, o); fwrite (&dl, 4, 1, o);
	float a[128], b[128], c[128], l[128], r[128], t1[128], t2[128], out[256];
	char line[256]; int have = fgets (line, 256, ev) != NULL;
	clock_t t0 = clock ();
	while (n < total) {
		while (have && atof (line) * SampleRateD <= n) {
			double t; char k, nm[128]; int x, y, z;
			if (sscanf (line, "%lf %c", &t, &k) == 2) {
				if (k == 'M' && sscanf (line, "%lf %c %d %d %d", &t, &k, &x, &y, &z) == 5) {
					uint8_t m[3] = { x, y, z }; parse_raw_midi_data (&I, m, 3);
				} else if (k == 'F' && sscanf (line, "%lf %c %127s %d", &t, &k, nm, &x) == 4) {
					callMIDIControlFunction (I.midicfg, nm, x);
				} else if (k == 'D' && sscanf (line, "%lf %c %d %127s", &t, &k, &x, nm) == 4 && strlen (nm) == 9) {
					unsigned d[9]; for (int i = 0; i < 9; ++i) d[i] = nm[i] - '0';
					setDrawBars (&I, x, d);
				} else { fprintf (stderr, "bad event: %s", line); return 4; }
			}
			have = fgets (line, 256, ev) != NULL;
		}
		oscGenerateFragment (I.synth, a, 128); preamp (I.preamp, a, b, 128);
		reverb (I.reverb, b, c, 128); whirlProc3 (I.whirl, c, l, r, t1, t2, 128);
		int w = total - n < 128 ? total - n : 128;
		for (int i = 0; i < w; ++i) { out[2*i] = l[i]; out[2*i+1] = r[i]; }
		fwrite (out, 8, w, o); n += w;
	}
	double s = (double)(clock () - t0) / CLOCKS_PER_SEC;
	fprintf (stderr, "rendered %.2f s audio in %.3f s CPU = %.0fx realtime\n", total / SampleRateD, s, total / SampleRateD / s);
	fclose (o); return 0;
}
