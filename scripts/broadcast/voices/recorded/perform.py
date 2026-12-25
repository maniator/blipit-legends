"""Performs a script with VibeVoice-1.5B, in the announcers' own voices.

usage: perform.py takes.json model_dir

`takes.json` is a list of takes: {"out", "seed", "max", "voices": {"0": clip, "1": clip},
"lines": [["0", text], ["1", text], ...]}. "0" is play-by-play and "1" is color. A take that
exists is left alone, so an interrupted run carries on. About 4 seconds of work per second of
speech on four CPU cores.
"""
import json, os, sys, time
from itertools import groupby

import torch
from transformers import AutoProcessor, VibeVoiceForConditionalGeneration

HALF, FULL = torch.bfloat16, torch.float32


def cast(value, kind):
    if isinstance(value, tuple): return tuple(cast(v, kind) for v in value)
    return value.to(kind) if torch.is_tensor(value) and value.is_floating_point() else value


def halve(layer):
    """The language model runs well in bfloat16. The sound itself does not: it comes out empty."""
    layer.to(HALF); run = layer.forward
    layer.forward = lambda *a, **k: cast(
        run(*[cast(x, HALF) for x in a], **{n: cast(v, HALF) for n, v in k.items()}), FULL)


def main():
    takes, model_dir = json.load(open(sys.argv[1])), sys.argv[2]
    torch.set_num_threads(os.cpu_count() or 4)
    processor = AutoProcessor.from_pretrained(model_dir)
    model = VibeVoiceForConditionalGeneration.from_pretrained(model_dir, dtype=FULL).eval()
    for layer in model.model.language_model.layers: halve(layer)
    for take in takes:
        if os.path.exists(take["out"]): continue
        began = time.time(); torch.manual_seed(take["seed"]); introduced, chat = set(), []
        # One turn for everything somebody says in a row: a turn per sentence brings in room noise.
        # The dots make him stop between sentences. Run together, they cannot be cut apart whole.
        turns = [(role, take.get("join", " ... ").join(text for _, text in said)) for role, said in groupby(take["lines"], lambda l: l[0])]
        for role, text in turns:
            content = [{"type": "text", "text": text}]
            if role not in introduced: content.append({"type": "audio", "path": take["voices"][role]})
            introduced.add(role); chat.append({"role": role, "content": content})
        inputs = processor.apply_chat_template(
            chat, return_dict=True, tokenize=True, add_generation_prompt=True).to(model.device, model.dtype)
        with torch.inference_mode():
            sound = model.generate(**inputs, guidance_scale=take.get("cfg", 1.4), max_new_tokens=take["max"])
        processor.save_audio(sound, take["out"])
        print(take["out"], round(time.time() - began), "s", flush=True)


if __name__ == "__main__":
    main()
