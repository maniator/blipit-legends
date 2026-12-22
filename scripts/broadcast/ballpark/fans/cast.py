"""Who sits in the stands. `BODIES` in `crowd/people.ts` lists them in this order.

`cap` marks people whose hair fits under one. `print` is a badge or drawing on the clothes that is
painted out, so nobody advertises anything: left, top, right, bottom as shares of the picture.
"""

CAST = [
    dict(name="male-adult-01"),
    dict(name="male-adult-06", print=(0.59, 0.795, 0.63, 0.84)),
    dict(name="male-adult-11", cap=True),
    dict(name="male-adult-12", cap=True),
    dict(name="male-adult-16", print=(0.42, 0.51, 0.58, 0.75), cap=True),
    dict(name="male-adult-17", print=(0.51, 0.49, 0.585, 0.522)),
    dict(name="male-adult-18"),
    dict(name="male-adult-14", cap=True),
    dict(name="female-adult-01"),
    dict(name="female-adult-05"),
    dict(name="female-adult-08", print=(0.425, 0.47, 0.565, 0.635)),
    dict(name="female-adult-12", print=(0.51, 0.55, 0.62, 0.65)),
    dict(name="female-adult-17"),
    dict(name="business-female-01"),
    dict(name="female-adult-13"),
    dict(name="male-child-01", print=(0.43, 0.53, 0.575, 0.70), cap=True),
    dict(name="female-child-01", print=(0.555, 0.70, 0.625, 0.75)),
]

# People for the seats round a viewer in the stands, so that nobody there is seen twice. They come
# in a file of their own, `neighbours.bin`, which only someone who takes a seat downloads.
# Nobody in a skirt: a stiff one splits in two over the knees of someone who sits down.
NEIGHBOURS = [
    dict(name="female-adult-03"),
    dict(name="female-adult-04"),
    dict(name="female-adult-07"),
    dict(name="female-adult-09"),
    dict(name="sports-female-02"),
    dict(name="business-female-02"),
    dict(name="business-female-04"),
    dict(name="female-party-01"),
    dict(name="male-adult-02"),
    dict(name="male-adult-03"),
    dict(name="male-adult-05"),
    dict(name="male-adult-07"),
    dict(name="male-adult-09"),
    dict(name="male-adult-10"),
    dict(name="male-adult-13", cap=True),
    dict(name="male-adult-20"),
    dict(name="male-child-02", cap=True),
]
