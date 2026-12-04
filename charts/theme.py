"""The site's chart theme for Altair, registered as "felipealveslab".

Every chart on felipealveslab.com uses this one theme, so charts share their typefaces, text
colours, gridlines and marks with the rest of the site (tokens in public/css/tokens.css).

Type: Inter for words and IBM Plex Mono for the numbers on the axes, served by the site from
/fonts, at 12 px, the smallest size on the site's type scale.

The chart has no background of its own: it takes the surface of the frame it sits in. Colours, with
their contrast on paper (#ffffff):
- INK #191919, 17.6:1, for text, values and the data: one series, every bar, a passed check.
- MUTED #5a5f5c, 6.5:1, for axis labels, axis lines and a series shown as context, such as the
  earlier year.
- MARK #a62c16, 7.0:1, for what the page or the reader picks out: a bar in focus, the item pointed
  at, a failed check. At 10% it is the band behind a stretch of days, the Lab tint on paper.
- Series in this order: INK, MARK, MUTED. The dataviz validator passes them on colour-blind
  separation (worst pair 9.7) and normal vision (worst pair 16.7), all three at 3:1 or more on
  paper. INK and MUTED are greys by design, so its lightness and chroma checks flag them: a chart
  with more than one series names each one in its legend or a label, and has a table view.
- Gridlines and the rest of a whole in RULE #d5d8d6; the empty part of a bar in WORK_GREY #e7e9e7.
- Check states: PASS (INK), TOLERATED (the Lab tint, TINT, with an ink edge), FAIL (MARK). A state
  always carries a word as well, never colour alone.
- The Lab's lead piece on /lab sits on the Lab orange, ORANGE #e64d2e, where only ink reaches 4.5:1
  (4.6:1): its chart (dst_lead.py) is drawn in INK, with PAPER only as the fill inside an ink ring.
"""

import altair as alt

SANS = 'Inter, "Helvetica Neue", Arial, sans-serif'
MONO = '"IBM Plex Mono", Menlo, Consolas, monospace'
SIZE = 12
BACKGROUND = "transparent"
PAPER = "#ffffff"
INK = "#191919"
MUTED = "#5a5f5c"
MARK = "#a62c16"
RULE = "#d5d8d6"
WORK_GREY = "#e7e9e7"
TINT = "#f6ebe6"
ORANGE = "#e64d2e"
GRID = RULE
BASELINE = MUTED
TRACK = WORK_GREY  # the empty part of a bar
REST = RULE  # the rest of a whole, beside the part in focus
DATA = INK
FOCUS = MARK
COMPARE = MUTED
SERIES = [INK, MARK, MUTED]
PASS, TOLERATED, FAIL = INK, TINT, MARK

# The y axis keeps one width whatever its labels, so the chart can be laid out to the exact width
# of the page column, at build time and in the browser alike.
Y_AXIS_WIDTH = 40

CONFIG = {
    "background": BACKGROUND,
    "padding": {"left": 8, "right": 14, "top": 10, "bottom": 6},
    "font": SANS,
    "view": {"stroke": None},
    "axis": {
        "labelFont": MONO,
        "labelFontSize": SIZE,
        "labelColor": MUTED,
        "titleFont": SANS,
        "titleFontSize": SIZE,
        "titleFontWeight": 400,
        "titleColor": MUTED,
        "gridColor": GRID,
        "gridWidth": 1,
        "domainColor": BASELINE,
        "tickColor": BASELINE,
        "labelPadding": 5,
    },
    "axisX": {"grid": True, "domain": True, "ticks": True, "tickSize": 4, "labelFlush": True},
    "axisY": {
        "grid": True,
        "domain": False,
        "ticks": False,
        "minExtent": Y_AXIS_WIDTH,
        "maxExtent": Y_AXIS_WIDTH,
        "labelPadding": 6,
    },
    "header": {
        "labelFont": SANS,
        "labelFontSize": SIZE,
        "labelFontWeight": 600,
        "labelColor": INK,
        "labelAnchor": "start",
        "labelAngle": 0,
        "labelOrient": "top",
        "labelPadding": 6,
        "titleFontSize": 0,
    },
    "facet": {"spacing": 20},
    "line": {"color": DATA, "strokeWidth": 2, "strokeJoin": "round", "strokeCap": "round"},
    "point": {"color": DATA, "filled": True, "size": 64, "stroke": PAPER, "strokeWidth": 2, "opacity": 1},
    "rule": {"color": INK, "strokeWidth": 1, "opacity": 0.45},
    "bar": {"color": DATA},
    "rect": {"color": DATA},
    "text": {"font": SANS, "fontSize": SIZE, "color": INK},
    "range": {"category": SERIES},
    "legend": {
        "labelFont": SANS,
        "labelFontSize": SIZE,
        "labelColor": INK,
        "titleFont": SANS,
        "titleFontSize": SIZE,
        "titleColor": MUTED,
        "titleFontWeight": 400,
        "orient": "top",
        "symbolStrokeWidth": 2,
    },
    "title": {"font": SANS, "fontSize": 15, "fontWeight": 600, "color": INK, "anchor": "start"},
}


@alt.theme.register("felipealveslab", enable=True)
def felipealveslab() -> alt.theme.ThemeConfig:
    return {"config": CONFIG}


def rows(name: str = "rows") -> alt.NamedData:
    """Rows the page builds from its saved results at build time and hands to the chart."""
    return alt.NamedData(name=name)
