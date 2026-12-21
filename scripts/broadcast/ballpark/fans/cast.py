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
