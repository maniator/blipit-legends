"""Render the short, directed Kitten Nano 0.8 takes for each pair.

Run offline with the pinned model directory and a scratch directory.
Use scripts/build-broadcast-local.mjs pack only after listening to the WAVs.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import onnx
from onnx import TensorProto as Tensor, helper
import onnxruntime as ort
import soundfile as sf

HERE = Path(__file__).resolve().parent
RATE = 24000
MODEL_SHA256 = "f7b0afcbee92870b32b8e0276d855b954dc25470c9f051b376ac7eee537c76fc"
VOICES_SHA256 = "8aa7cee235abb0739cb51e6559685f65a4dacd95568833d05699b1633f519b3f"


def verified(filename, sha256):
    if hashlib.sha256(filename.read_bytes()).hexdigest() != sha256:
        raise ValueError(f"Expected the pinned Kitten Nano 0.8 INT8 file: {filename.name}")
    return filename


def directed_graph(directory):
    """Add controls between the predictor and the decoder in memory only."""
    model = onnx.load(verified(directory / "kitten_tts_nano_v0_8.onnx", MODEL_SHA256))
    graph = model.graph
    # These node names are private to the exact revision checked above.
    controls = [
        ("duration", "hold", "Add", Tensor.INT64),
        ("/If_output_0", "pitch", "Mul", Tensor.FLOAT),
        ("/If_1_output_0", "energy", "Add", Tensor.FLOAT),
    ]
    for source, control, operation, dtype in controls:
        index = next(i for i, node in enumerate(graph.node) if source in node.output)
        graph.input.append(helper.make_tensor_value_info(control, dtype, [None]))
        name = "predicted_" + control
        graph.node[index].output[0] = name
        graph.node.insert(index + 1, helper.make_node(operation, [name, control], [source]))
        if control != "hold":
            graph.output.append(helper.make_tensor_value_info(name, dtype, [1, None]))
    return model


def direct(model, inputs, reading):
    """Map the line's semitone contour onto the actor's own voiced frames."""
    options = ort.RunOptions()
    options.only_execute_path_to_fetches = True
    duration, pitch, energy = model.run(
        ["duration", "predicted_pitch", "predicted_energy"], inputs, options
    )
    pitch = pitch.ravel()
    energy = energy.ravel()
    # Exclude the lead-in and the four tokens for space, punctuation and end.
    start = round(duration[0] * len(pitch) / duration.sum())
    end = round(duration[:-4].sum() * len(pitch) / duration.sum())
    active = np.flatnonzero(pitch > 55)
    active = active[(active >= start) & (active <= end)]
    if not len(active):
        raise ValueError(f"No voiced frames for {reading['text']}")
    marks = np.linspace(active[0], active[-1], len(reading["contour"]))
    curve = np.interp(np.arange(len(pitch)), marks, reading["contour"])
    inputs["pitch"] = np.float32(np.power(2, curve * reading["pitchGain"] / 12))
    inputs["energy"] = np.float32(curve / 10 * reading["energyGain"])
    # Keep a held vowel from fading to a whisper mid-syllable. Interpolate
    # toward the voice's sustained pitch only where its predictor is voiced.
    voicing = np.clip((energy - 2.25) / 3.2, 0, 1) * np.clip((pitch - 45) / 35, 0, 1)
    stress = np.clip((curve - 1) / 7, 0, 1) * voicing
    target = np.clip(reading["sustainedHz"] / np.maximum(pitch, 1), 0.8, 1.75)
    inputs["pitch"] *= np.float32(1 + 0.69 * stress * (target - 1))
    inputs["energy"] += np.float32(stress * np.clip(9 - energy, 0, 4) * 0.52)


def render(model, voices, reading):
    row = len(reading["text"])
    inputs = {
        "input_ids": np.array([reading["ids"]], dtype=np.int64),
        "style": voices[reading["style"].removesuffix(".npy")][row:row + 1],
        "speed": np.float32([reading["speed"]]),
        "hold": np.rint(np.array(reading["holds"]) * reading["hold"]).astype(np.int64),
        "pitch": np.float32([1]),
        "energy": np.float32([0]),
    }
    direct(model, inputs, reading)
    take = model.run(["waveform"], inputs)[0].ravel()[:-5000]
    # Mirror trimTake() in the browser pack to preserve initial consonants.
    onset = np.flatnonzero(np.abs(take) > 0.032)
    if not np.isfinite(take).all() or not len(onset):
        raise ValueError(f"Empty or invalid take for {reading['text']}")
    end = np.flatnonzero(np.abs(take) > 0.002)[-1]
    return take[max(0, onset[0] - 2400):end + 1680]


def balanced(take):
    """Match the two sentences before joining them for the walk-off."""
    gain = min(0.7 / np.max(np.abs(take)), 0.115 / np.sqrt(np.mean(take * take)))
    samples = take * gain
    fade = np.linspace(0, 1, 120, dtype=np.float32)
    samples[:120] *= fade
    samples[-120:] *= fade[::-1]
    return samples


def build(directory, scratch):
    score = json.loads(subprocess.check_output(["node", str(HERE / "broadcast-directions.mjs")]))
    options = ort.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    ort.set_seed(272)
    model = ort.InferenceSession(
        directed_graph(directory).SerializeToString(), options, providers=["CPUExecutionProvider"]
    )
    with np.load(verified(directory / "voices.npz", VOICES_SHA256)) as voices:
        for pair, lines in score.items():
            out = scratch / ("directed-" + pair)
            out.mkdir(parents=True, exist_ok=True)
            takes = {key: render(model, voices, line) for key, line in lines.items()}
            # A single prompt smeared the final n into the next word. Give
            # the crowd another 300 ms of space between complete sentences.
            takes["walkOffHomer"] = np.concatenate([
                balanced(takes["gone"]), np.zeros(round(RATE * 0.3)), balanced(takes["walkOff"])
            ])
            for key, take in takes.items():
                take.astype("<f4").tofile(out / f"{key}.f32")
                sf.write(out / f"{key}.wav", balanced(take), RATE)
                print(pair, key, round(len(take) / RATE, 3), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("scratch", type=Path)
    args = parser.parse_args()
    build(args.directory, args.scratch)
