"""The lost hour as the Lab's lead piece on /lab: fatal crashes on each day around the March clock
change, in the states that change their clocks, against an ordinary day of the same weekday (1.0).

The chart sits on the Lab orange, where only ink may go, so every mark is ink: a dot for each day, a
line for an ordinary day, an open ring for the Sunday the clocks change and white rings with an ink
edge for the work week after it. The page builds the rows from data/dst-crashes/results.json
(src/lib/charts/dst.mjs): the day's `offset` from the change Sunday, its `value` (the March series of
the lab page's chart, charts/dst_days.py) and its `part` ("change", "week" or "day", the week taken
from the study's design). The chart is drawn at build time only.
"""

import altair as alt

import theme

NAME = "dst-lead"
WIDTH = 650
HEIGHT = 110

DESCRIPTION = (
    "Fatal crashes on each day from 14 days before to 13 days after the March clock change, against "
    "an ordinary day of the same weekday (1.0), in the states that change their clocks."
)


def chart() -> alt.LayerChart:
    # "−14 days" at the left end, "+13" at the right, as the card's line under the chart reads them.
    label = "datum.value < 0 ? '−' + abs(datum.value) + ' days' : '+' + datum.value"
    x = alt.X(
        "offset:Q",
        scale=alt.Scale(domain=[-14.5, 13.5], nice=False, zero=False),
        axis=alt.Axis(
            title=None,
            values=[-14, 13],
            labelExpr=label,
            labelColor=theme.INK,
            labelFlush=20,
            domain=False,
            ticks=False,
            grid=False,
            labelPadding=8,
        ),
    )
    # The scale runs from the lowest day to the highest, with room for the rings at either end.
    y = alt.Y("value:Q", scale=alt.Scale(zero=False, nice=False, padding=9), axis=None)
    # Dots and rings keep one size in pixels; a phone's narrower drawing takes them a little smaller.
    small = alt.ExprRef("width < 500 ? 30 : 42")
    ring = alt.ExprRef("width < 500 ? 80 : 110")
    week = alt.ExprRef("width < 500 ? 100 : 140")

    one = alt.Data(values=[{}])
    ordinary = alt.Chart(one).mark_rule(color=theme.INK, opacity=1, strokeWidth=1, aria=False).encode(y=alt.YDatum(1.0, axis=None))
    rows = alt.Chart(theme.rows())
    days = (
        rows.transform_filter("datum.part === 'day'")
        .mark_point(filled=True, color=theme.INK, stroke=theme.INK, strokeWidth=0, opacity=1, size=small, aria=False)
        .encode(x=x, y=y)
    )
    change = (
        rows.transform_filter("datum.part === 'change'")
        .mark_point(filled=False, color=theme.INK, strokeWidth=2, opacity=1, size=ring, aria=False)
        .encode(x=x, y=y)
    )
    after = (
        rows.transform_filter("datum.part === 'week'")
        .mark_point(filled=True, fill=theme.PAPER, stroke=theme.INK, strokeWidth=2, opacity=1, size=week, aria=False)
        .encode(x=x, y=y)
    )

    return alt.layer(ordinary, days, change, after).properties(
        width=WIDTH,
        height=HEIGHT,
        description=DESCRIPTION,
        usermeta={"generator": "charts/dst_lead.py", "rows": ["rows"]},
    )
