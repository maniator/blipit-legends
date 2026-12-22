"""Kit atlas: tangent normals, and a mask of (shade, trim amount, roughness)."""

import numpy as np
from garments import collar, ramp, sleeve
from meshops import Nearest, edges, hollows, smooth as even
from part import ZONES
from scans import SURFACES
from raster import bleed, blur, gather, noise, rasterize, to_tangent

ROUGHNESS = {
    "jersey": 0.90, "pants": 0.90, "sock": 0.95, "belt": 0.45, "metal": 0.30, "shoe": 0.48, "sole": 0.60,
    "cap": 0.92, "bill": 0.88, "button": 0.90, "glove": 0.55, "lace": 0.55, "helmet": 0.16, "pad": 0.75,
    "cage": 0.34, "guard": 0.30, "strap": 0.80, "wood": 0.36, "handle": 0.55,
}  # fmt: skip


def line(distance, width):
    """1 on a line, fading to 0 half a width away."""
    return np.clip(1.5 - np.abs(distance) / (width / 2), 0, 1)


def disc(p, centre, radius, soft=0.001):
    return np.clip((radius - np.linalg.norm(p - centre, axis=-1)) / soft, 0, 1)


class Sheet:
    """Writable views of the atlas restricted to one part's texels."""

    def __init__(self, athlete, part, p, n, patch, grain):
        self.athlete, self.part, self.p, self.n, self.patch, self.grain = athlete, part, p, n, patch, grain
        self.height = np.zeros(len(p))
        self.shade = np.ones(len(p))
        self.trim = np.zeros(len(p))

    def on(self, text):
        return np.array([text in label for label, _ in self.part.patches])[self.patch]


def neck_edge(s):
    """Distance from each texel to the neck opening as it hangs after draping."""
    whole = np.round(s.part.v, 5)
    _, weld = np.unique(whole, axis=0, return_inverse=True)  # patches repeat their seam vertices
    weld = weld.reshape(-1)
    e, uses = edges(weld[s.part.f])
    first = np.zeros(weld.max() + 1, int)
    first[weld] = np.arange(len(weld))
    a, b = (s.part.v[first[e[uses == 1][:, k]]] for k in (0, 1))
    rim = (a[:, 1] > 1.42) & (np.abs(a[:, 0]) < 0.14)
    points = np.concatenate([a[rim] + (b[rim] - a[rim]) * t for t in (0, 0.25, 0.5, 0.75)])
    out = np.full(len(s.p), 1.0)
    close = (s.p[:, 1] > 1.40) & (np.abs(s.p[:, 0]) < 0.16)
    out[close] = Nearest(points).distance(s.p[close])
    return out


def paint_jersey(s):
    x, y = s.p[:, 0], s.p[:, 1]
    front = s.on("-sleeve+front")
    top = collar(s.p)
    notch = top[front & (np.abs(x) < 0.004)].max() if front.any() else 1.47
    placket = front & (y < notch)
    s.height += placket * 0.0016 * np.clip((x + 0.018) / 0.002, 0, 1) * np.clip((0.019 - x) / 0.002, 0, 1)
    s.height -= placket * 0.0008 * (line(x - 0.0155, 0.0014) + line(x + 0.0150, 0.0014))
    for k in range(6):
        at = notch - 0.025 - 0.078 * k
        r = np.hypot(x - 0.001, y - at)
        s.height += front * 0.0022 * np.clip((0.0058 - r) / 0.0012, 0, 1) - front * 0.0010 * np.clip((0.0022 - r) / 0.0006, 0, 1)
        s.shade *= 1 - front * (0.45 * line(r - 0.0062, 0.0020) + 0.10 * (r < 0.0055))
    s.shade *= 1 - placket * (0.40 * line(x - 0.0190, 0.0030) + 0.14 * line(x + 0.0150, 0.0014) + 0.14 * line(x - 0.0155, 0.0014))
    piping = placket * np.maximum(line(x - 0.0225, 0.0052), line(x + 0.0225, 0.0052))
    neck = ~s.on("+sleeve") * np.clip((0.013 - neck_edge(s)) / 0.0015, 0, 1)
    arm = np.where(s.on("+sleeve"), sleeve(s.athlete, s.p), 0)
    cuffs = np.maximum(line(arm - 0.715, 0.022), line(arm - 0.770, 0.040))
    s.trim = np.maximum.reduce([piping, neck, cuffs])
    s.height += 0.0006 * s.trim - 0.0006 * line(arm - 0.755, 0.006)
    s.height -= 0.0007 * line(np.abs(x) - 0.205 + 0.15 * (y - 1.35), 0.0022)


def paint_belt(s):
    from garments import BELT

    x, y, z = s.p.T
    angle = np.arctan2(x, z + 0.01)
    across = np.hypot(x, z + 0.01)
    leather = np.ones(len(x))
    for at in (0.62, 1.35, 2.15, np.pi):  # belt loops, sewn from the same cloth as the pants
        away = (np.pi - np.abs(np.pi - np.abs(np.abs(angle) - at))) * across
        loop = np.clip((0.0065 - away) / 0.0012, 0, 1)
        s.trim = np.maximum(s.trim, loop)
        s.height += 0.0022 * loop
        s.shade *= 1 - 0.40 * line(away - 0.0085, 0.004)
        leather *= 1 - loop
    for edge in (BELT - 0.025, BELT + 0.003):
        s.height -= leather * 0.0007 * line(y - edge, 0.0016)
    for hole in (0.040, 0.062, 0.084):
        r = np.hypot(x - hole, y - (BELT - 0.011))
        s.shade *= 1 - 0.7 * (z > 0) * np.clip((0.0028 - r) / 0.0008, 0, 1)
    s.height += leather * 0.0002 * s.grain[1]


def paint_pants(s):
    x, y, z = s.p.T
    j = s.athlete.joints
    middle = np.interp(y, [j["foot_l"][1], j["calf_l"][1], j["thigh_l"][1]], [j["foot_l"][2] - 0.01, j["calf_l"][2] - 0.01, 0])
    leg = np.interp(y, [j["foot_l"][1], j["calf_l"][1], j["thigh_l"][1]], [j["foot_l"][0], j["calf_l"][0], 0.09])
    outer = np.abs(x) > leg
    s.trim = outer * line(z - middle, 0.011)
    s.height += 0.0007 * s.trim - 0.0006 * ~outer * line(z - middle, 0.002)

    def seam(where, distance, width=0.0022, deep=0.0012):
        """A sewn join: cloth folded under on one side, a groove, and a row of stitches beside it."""
        ridge = np.clip(1 - np.abs(distance - 0.005) / 0.004, 0, 1)
        s.height += where * (0.0007 * ridge - deep * line(distance, width) - 0.0004 * line(distance - 0.0085, 0.0014))
        s.shade *= 1 - where * (0.34 * line(distance, width) + 0.10 * line(distance - 0.0085, 0.0014))

    away = np.abs(x)
    seam(outer & (y < 1.03), z - middle + 0.0075)
    seam(~outer & (y < 0.855), z - middle)
    front, back = z > 0.0, z < -0.02
    # Little light from the grass gets in between the thighs. The game doesn't know, and the cloth would glow there.
    s.shade *= 1 - 0.30 * np.exp(-((away / 0.055) ** 2) - ((y - 0.835) / 0.055) ** 2)
    # Pulled by every step, the cloth keeps folds that fan out from where the legs meet; no two sides alike.
    reach, angle = np.hypot(away, y - 0.850), np.arctan2(y - 0.850, away)
    fan = np.sin(angle * 11 + np.where(x < 0, 0.4, 2.1) + 14 * reach + np.where(front, 0, 1.3))
    fan *= np.clip((away - 0.008) / 0.03, 0, 1) * np.clip((reach - 0.02) / 0.03, 0, 1) * np.clip((0.17 - reach) / 0.10, 0, 1)
    fan *= np.where(angle > -0.9, 1, 0) * (0.65 + 0.35 * np.sin(angle * 3 + x * 30))
    # Cloth is pulled aslant over the hip, and gathers behind the knee and under the seat.
    pull = np.sin((y + 0.55 * away) * 150 + 9 * np.sin(away * 17 + np.where(x < 0, 0, 2)))
    pull *= np.exp(-(((y - 0.925) / 0.045) ** 2) - ((away - 0.115) / 0.040) ** 2) * front
    knee = j["calf_l"][1]
    gather = np.sin((y + 0.35 * np.abs(away - 0.11)) * 190 + 5 * np.sin(away * 40 + np.where(x < 0, 1, 3)))
    gather *= np.exp(-(((y - knee) / 0.055) ** 2)) + 0.8 * np.exp(-(((y - 0.80) / 0.035) ** 2))
    gather *= np.clip((-0.02 - z) / 0.03, 0, 1)
    folds = 1.5 * fan + 0.8 * pull + 0.8 * gather
    s.height += 0.0016 * folds
    s.shade *= 1 + 0.07 * np.clip(folds, -1.5, 1.0)
    # The fly folds over from the wearer's left and curves in at its foot.
    seam(front & (y > 0.865), x, deep=0.0018)
    edge = 0.034 * np.sqrt(np.clip((y - 0.905) / 0.045, 0, 1))
    seam(front & (y > 0.905) & (x > 0), x - edge, 0.0016, 0.0006)
    # Front pockets open on a slant from the belt to the side seam.
    slant = (away - 0.112) * 0.90 + (y - 1.03) * 0.43
    seam(front & (z > middle + 0.004) & (y > 0.885) & (y < 1.035), slant, 0.0036, 0.0026)
    # Welted back pockets, and the yoke seam down the middle.
    pocket = back & (np.abs(away - 0.090) < 0.058)
    welt = y - 0.965 - 0.05 * (away - 0.09)
    seam(pocket, welt, 0.0036, 0.0022)
    seam(pocket, welt + 0.014, 0.0018, 0.0008)
    s.shade *= 1 - 0.7 * back * (x < 0) * np.clip((0.0045 - np.hypot(away - 0.090, welt + 0.028)) / 0.001, 0, 1)
    seam(back & (y > 0.86), x)
    if s.part.name == "pants":
        seam(np.ones(len(x), bool), y - 0.103, 0.0018, 0.0006)


def paint_cap(s):
    crown = s.on("crown")
    centre = s.p[crown].mean(0)
    angle = np.arctan2(s.p[:, 0], s.p[:, 2] - centre[2])
    reach = np.hypot(s.p[:, 0], s.p[:, 2] - centre[2])
    panel = (angle / (np.pi / 3) + 100) % 1
    seam = np.minimum(panel, 1 - panel) * np.pi / 3 * reach
    s.height += crown * (0.0008 * line(seam, 0.006) - 0.0012 * line(seam, 0.0016) - 0.0005 * line(seam - 0.0045, 0.001))
    hole = np.hypot((panel - 0.5) * np.pi / 3 * reach, (reach - 0.055) * 1.4)
    s.height += crown * 0.0010 * line(hole - 0.0045, 0.003)
    s.shade *= 1 - crown * 0.75 * np.clip((0.0032 - hole) / 0.001, 0, 1)
    bill = s.on("bill")
    edge = s.p[:, 2] - 0.55 * np.abs(s.p[:, 0]) ** 1.5
    s.height -= bill * 0.0006 * np.clip(np.cos(edge / 0.0062 * np.pi) * 3 - 2, 0, 1)


def paint_helmet(s):
    eye = s.athlete.vertices[s.athlete.mh.base.cubes["joint-l-eye"]].mean(0)
    x, y, z = s.p.T
    if s.part.name == "helmet":
        ear = np.hypot(y - eye[1] + 0.018, z - 0.022)
        hole = (np.abs(x) > 0.07) * np.clip((0.012 - ear) / 0.0015, 0, 1)
        s.shade *= 1 - 0.85 * hole
        s.height -= 0.004 * hole
    for at in (0.030, 0.062):
        vent = np.hypot((np.abs(x) - at) * 1.0, (z + 0.02) * 0.33)
        cut = (y > eye[1] + 0.10) * np.clip((0.0055 - vent) / 0.001, 0, 1)
        s.shade *= 1 - 0.8 * cut
        s.height -= 0.003 * cut


def paint_shoe(s):
    x, y, z = s.p.T
    top = np.clip((s.n[:, 1] - 0.35) / 0.2, 0, 1) * (z > 0.045) * (z < 0.165)
    middle = np.interp(z, [0.04, 0.17], [0.207, 0.216])
    lace = top * (np.abs(x - middle) < 0.024)
    slant = (z + 0.35 * np.abs(x - middle)) / 0.0165
    s.height += lace * 0.0035 * np.clip(np.cos(slant * 2 * np.pi) * 1.6, 0, 1)
    s.trim = np.maximum(s.trim, lace * np.clip(np.cos(slant * 2 * np.pi) * 4 - 1.6, 0, 1))
    side = 1 - np.clip((s.n[:, 1] - 0.30) / 0.1, 0, 1)
    swoop = y - 0.040 - 0.9 * np.clip(0.10 - z, 0, 0.1) ** 1.35
    s.trim = np.maximum(s.trim, side * (z > -0.02) * (z < 0.15) * line(swoop, 0.011))
    s.height -= 0.0009 * line(z - 0.200 + 1.2 * np.abs(x - 0.217), 0.003)
    s.height += 0.0004 * s.grain[0]


def paint_sock(s):
    y = s.p[:, 1]
    s.trim = np.maximum(line(y - 0.375, 0.018), line(y - 0.335, 0.018))
    s.height += 0.00025 * np.cos(np.arctan2(s.p[:, 0] - 0.18, s.p[:, 2]) * 46)


def paint_leather(s):
    from equipment import Hand

    hand = Hand(s.athlete)
    q = (s.p - hand.origin) @ hand.axes.T
    s.height += 0.00035 * s.grain[1] + 0.00015 * s.grain[0]
    s.shade *= np.clip(0.93 + 0.05 * s.grain[2], 0.7, 1.05)
    palm = s.on("+palm")
    pocket = np.exp(-((np.hypot(q[:, 0] + 0.02, q[:, 1] - 0.10) / 0.055) ** 2)) * palm
    s.shade *= 1 - 0.30 * pocket
    lace = s.z == ZONES.index("lace")
    u, v = (q[:, 0] + q[:, 1]) / 0.021, (q[:, 0] - q[:, 1]) / 0.021
    weave = np.maximum(np.cos(u * 2 * np.pi), np.cos(v * 2 * np.pi))
    s.height += lace * 0.0028 * np.clip(weave * 1.4, 0, 1)
    s.shade *= 1 - lace * 0.45 * np.clip(-weave * 2 - 0.2, 0, 1)
    tips = q[:, 1] - 0.196 + 1.4 * np.clip(q[:, 0] - 0.03, 0, 1)
    s.trim = palm * line(tips, 0.008) * (q[:, 0] > -0.045)
    s.height += 0.0018 * s.trim


def paint_wood(s):
    y = s.p[:, 1]
    turn = np.arctan2(s.p[:, 0], s.p[:, 2])
    rings = np.sin(turn * 3 + 1.8 * np.sin(y * 5) + s.grain[2] * 0.5) * 0.5 + 0.5
    s.shade *= 0.88 + 0.12 * rings - 0.03 * np.abs(s.grain[1])
    s.shade *= 1 - 0.42 * ramp(-y, -0.32, -0.22) * (y > -0.05)
    label = np.hypot(turn * 0.032 / 0.020, (y - 0.42) / 0.045)
    s.trim = 0.9 * (line(label - 1, 0.10) + (label < 0.55) * (np.abs(((y - 0.42) / 0.011) % 1 - 0.5) < 0.25))
    s.trim = np.clip(s.trim, 0, 1)


def paint_padding(s):
    y = s.p[:, 1]
    s.height += 0.0003 * s.grain[1]
    if s.part.name == "chest_protector":
        edge = np.interp(y, [1.06, 1.12, 1.25, 1.38, 1.46, 1.54], [0.075, 0.125, 0.150, 0.150, 0.175, 0.165])
        s.trim = line(edge - np.abs(s.p[:, 0]) - 0.012, 0.014)
        s.height -= 0.002 * line(np.abs(s.p[:, 0]) - 0.045, 0.004) * (y < 1.42)


def paint_guard(s):
    """Molded plates: a dark line under each lip, a colored edge, and two channels down the shin."""
    from equipment import LIPS, plates

    y, knee = s.p[:, 1], s.athlete.joints["calf_l"][1]
    ankle, middle = s.athlete.joints["foot_l"], s.athlete.joints["calf_l"][0]
    lip = plates(y, knee)
    s.height += 0.0018 * lip + 0.0001 * s.grain[1]
    s.shade *= 1 - 0.45 * sum(line(y - knee - at + 0.004, 0.009) for at in LIPS)
    s.trim = np.clip(sum(line(y - knee - at - 0.0055, 0.006) for at in LIPS), 0, 1)
    across = np.abs(s.p[:, 0] - np.interp(y, [ankle[1], knee], [ankle[0], middle]))
    shin = ramp(-y, -knee + 0.075, -knee + 0.085) * ramp(y, ankle[1] + 0.045, ankle[1] + 0.055)
    s.height -= 0.0022 * line(across - 0.027, 0.007) * shin
    s.shade *= 1 - 0.35 * line(across - 0.027, 0.006) * shin


PAINTERS = {
    "jersey": paint_jersey, "belt": paint_belt, "pants": paint_pants, "pants_high": paint_pants, "cap": paint_cap, "helmet": paint_helmet,
    "catcher_helmet": paint_helmet, "shoe": paint_shoe, "sock": paint_sock, "glove": paint_leather,
    "bat": paint_wood, "chest_protector": paint_padding, "shin_guard": paint_guard,
}  # fmt: skip


def paint(athlete, parts, near, size):
    """`near` holds each part's near-level triangles; the hi-res mesh supplies the relief."""
    normal = np.zeros((size, size, 3), np.float32)
    normal[..., 2] = 1
    mask = np.ones((size, size, 3), np.float32) * [1, 0, 0.8]
    filled = np.zeros((size, size), bool)
    grains = [noise(size, r, r) for r in (1, 3, 9)]
    for part in parts:
        owner, bary = rasterize(part.uv, part.f, size)
        flat = np.zeros(len(part.f), bool)
        patch = np.zeros(len(part.f), int)
        for i, (label, faces) in enumerate(part.patches):
            patch[faces] = i
            flat |= faces & label.endswith("flat")
        owner[(owner >= 0) & flat[owner]] = -1
        hit = owner >= 0
        if not hit.any():
            continue
        low, low_bary = rasterize(part.uv, near[part.name], size)
        low[~hit] = -1
        at = gather(owner, bary, part.f, part.v)[hit]
        world = gather(owner, bary, part.f, part.n)
        if part.scan:
            facing = world[hit] / np.maximum(np.linalg.norm(world[hit], axis=1, keepdims=True), 1e-9)
            relief, color = part.scan.at(at, facing)
            world[hit] = relief
            smooth = gather(low, low_bary, near[part.name], part.n)
            normal[low >= 0] = to_tangent(world, part.v, smooth, part.uv, near[part.name], low)[low >= 0]
            mask[hit] = np.stack(SURFACES[part.name](at, color), -1)
            filled |= hit
            continue
        sheet = Sheet(athlete, part, at, world[hit], patch[owner[hit]], [g[hit] for g in grains])
        sheet.z = part.z[part.f[owner[hit], 0]]
        PAINTERS.get(part.name, lambda s: None)(sheet)
        cloth = np.isin(sheet.z, [ZONES.index(z) for z in ("jersey", "pants", "cap", "bill", "sock")])
        sheet.height += cloth * 0.00006 * sheet.grain[0]
        height = np.zeros((size, size), np.float32)
        height[hit] = sheet.height
        smooth = gather(low, low_bary, near[part.name], part.n)
        tangent = to_tangent(world, part.v, smooth, part.uv, near[part.name], low, height)
        normal[low >= 0] = tangent[low >= 0]
        garment = part.name in ("jersey", "pants", "pants_high")
        # Loose cloth moves, so it keeps only a soft trace of the shade it hung in.
        open_sky = 0.5 + 0.5 * even(part.ao, part.f, 12) if garment else part.ao
        ao = gather(owner, bary, part.f, open_sky[:, None])[hit][:, 0]
        shade = np.clip(0.30 + 0.75 * ao, 0, 1) * sheet.shade * (1 + cloth * 0.012 * sheet.grain[1])
        if garment:  # creases gather shadow, ridges catch light
            crease = sum(hollows(part.v, part.f, part.n, steps) / depth for steps, depth in ((8, 0.0011), (40, 0.0050)))
            trousers = part.name.startswith("pants")
            if trousers:  # deep folds, which would all come out as one flat gray with hard edges
                crease = 0.8 * even(crease, part.f, 2)
            crease = gather(owner, bary, part.f, crease[:, None])[hit][:, 0]
            # Pants stay a little below white, so that ridges can be lighter than the cloth around them.
            shade *= (0.92 if trousers else 1) * (1 - (0.24 if trousers else 0.20) * np.tanh(crease))
        if part.name == "glove":
            fold = sum(hollows(part.v, part.f, part.n, steps) / depth for steps, depth in ((6, 0.0006), (30, 0.0030)))
            shade *= 1 - 0.24 * np.clip(gather(owner, bary, part.f, fold[:, None])[hit][:, 0], -0.4, 1.8)
        rough = np.array([ROUGHNESS.get(z, 0.8) for z in ZONES])[sheet.z] + 0.03 * sheet.grain[2] * (rough_room := 1 - cloth)
        mask[hit] = np.stack([shade, sheet.trim, rough], -1)
        filled |= hit
    del rough_room
    return bleed(normal, filled), np.clip(bleed(mask.astype(np.float32), filled), 0, 1), blur(filled.astype(np.float32), 1)
