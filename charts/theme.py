"""The site's chart theme for Altair, registered as "felipealveslab".

Every chart on felipealveslab.com uses this one theme, so charts share their fonts, text colours,
gridlines and marks with the rest of the site (tokens in public/css/legacy.css).

Colours, all on the chart surface CREAM (#f8f6f0):
- INK #1a1a17, 16.1:1, for titles, values and the item in focus.
- MUTED #656561, 5.4:1, for axis labels: the site's rgba(26,26,23,.66) mixed onto the surface.
- DATA #4f5744 (--olive2), 7.0:1: one series, and every bar.
- Series in this order: DATA, COMPARE #9a9588 (the warm gray of the flight charts), RUST #a5562f.
  The dataviz validator passes them on lightness, colour-blind separation (worst pair 14.0) and
  normal vision (worst pair 16.6). DATA and COMPARE are low in chroma and COMPARE is under 3:1, so
  a chart with more than one series labels them directly and has a table view. A fourth series
  needs a validated colour added here first.
- Check states: PASS (--olive), TOLERATED (a pale olive with an olive edge), FAIL (INK). A state
  always carries a word as well, never colour alone.
"""

import altair as alt

SANS = '"Inter", "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif'
CREAM = "#f8f6f0"
INK = "#1a1a17"
MUTED = "#656561"
GRID = "#dddcd6"
BASELINE = "#aaa9a4"
TRACK = "#e7e3d9"  # --paper2: the empty part of a bar
DATA = "#4f5744"
COMPARE = "#9a9588"
RUST = "#a5562f"
SERIES = [DATA, COMPARE, RUST]
OLIVE = "#69715a"
PALE = "#bcc0ac"
SAND = "#d3cebe"
PASS, TOLERATED, FAIL = OLIVE, PALE, INK

# The y axis keeps one width whatever its labels, so the chart can be laid out to the exact width
# of the page column, at build time and in the browser alike.
Y_AXIS_WIDTH = 40

CONFIG = {
    "background": CREAM,
    "padding": {"left": 8, "right": 14, "top": 10, "bottom": 6},
    "font": SANS,
    "view": {"stroke": None},
    "axis": {
        "labelFont": SANS,
        "labelFontSize": 12,
        "labelColor": MUTED,
        "titleFont": SANS,
        "titleFontSize": 12,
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
        "labelFontSize": 12,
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
    "point": {"color": DATA, "filled": True, "size": 64, "stroke": CREAM, "strokeWidth": 2, "opacity": 1},
    "rule": {"color": INK, "strokeWidth": 1, "opacity": 0.45},
    "bar": {"color": DATA},
    "rect": {"color": DATA},
    "text": {"font": SANS, "fontSize": 12, "color": INK},
    "range": {"category": SERIES},
    "legend": {
        "labelFont": SANS,
        "labelFontSize": 12,
        "labelColor": INK,
        "titleFont": SANS,
        "titleFontSize": 12,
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
