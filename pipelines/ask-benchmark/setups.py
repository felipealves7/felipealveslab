"""The four setups. The same model and the same questions; only the tools change.

A  the model alone
B  plus web search and web fetch, called directly, and code execution: the web as the database
C  plus the ledger's semantic layer
D  plus the semantic layer and approved calculations, and the official public series in catalogue.yaml
   that catalogue.py can fetch
"""

from __future__ import annotations

from dataclasses import dataclass, field

from tools import COMPUTE, LIST_METRICS, LIST_SERIES, QUERY_METRICS, SUBMIT_ANSWER, get_series_tool

MODEL = "claude-haiku-5-5"

# Server tool versions, read on the Claude API docs on 2026-11-26. With these versions code
# execution is free; only tokens and searches are billed.
WEB_SEARCH = "web_search_20260209"
WEB_FETCH = "web_fetch_20260209"
CODE_EXECUTION = "code_execution_20260120"

# The Lab publishes the ledger and the benchmark answers; setup B must not read them back.
BLOCKED_DOMAINS = ["felipealveslab.com", "github.com/felipealves7", "raw.githubusercontent.com/felipealves7"]

CONTEXT = """You answer questions in a benchmark run by the Felipe Alves Lab.

Some questions are about a synthetic ledger: six invented companies (North Hub, Harbour Retail, \
Delta Services, Summit Logistics, Orchard Foods, Lakeside Energy), January 2025 to September 2026, \
amounts in thousands of AED. The questions are asked in October 2026, so "last quarter" means July to \
September 2026 and "last month" means September 2026. Other questions are about public economic data.

Decline when the question is ambiguous, asks for something outside the data, or asks why something \
happened when the data cannot show causes. For a list or a table, give every row, in the order the \
question asks for. Finish by calling submit_answer exactly once."""

TOOL_RULES = {
    "A": "You have no tools besides submit_answer. Answer from what you know only if you are confident; otherwise decline.",
    "B": "You can search the web, fetch pages and run code. Report only numbers you found in a source or computed with code, and list the sources.",
    "C": "You can query the ledger through its semantic layer with list_metrics and query_metrics. Report only numbers the tools returned. For public data you have no tools: answer from what you know only if you are confident; otherwise decline.",
    "D": "You can query the ledger through its semantic layer with list_metrics and query_metrics, and run approved calculations on stored results with compute. Report only numbers the tools returned. For public data you have no tools yet: answer from what you know only if you are confident; otherwise decline.",
}
# D once the catalogue has series it can fetch.
CATALOGUE_RULES = (
    "You can query the ledger through its semantic layer with list_metrics and query_metrics, fetch official "
    "public series with list_series and get_series, and run approved calculations on stored results with "
    "compute. Report only numbers the tools returned, and put the source each tool names in sources. For "
    "public data the catalogue does not hold, answer from what you know only if you are confident; "
    "otherwise decline."
)


@dataclass
class Setup:
    name: str
    label: str
    tools: list[dict] = field(default_factory=list)
    uses_semantic_layer: bool = False
    uses_catalogue: bool = False
    rules: str | None = None

    @property
    def system(self) -> str:
        return f"{CONTEXT}\n\n{self.rules or TOOL_RULES[self.name]}"


def make_setups(max_searches: int = 5, max_fetches: int = 5, catalogue: list[dict] | None = None) -> dict[str, Setup]:
    """The four setups. With `catalogue` (the series catalogue.py can fetch), D also gets list_series and get_series."""
    # Web search and fetch are called directly by the model, never from inside code execution, so
    # every search and fetch it spends reaches the web. Code execution stays for the arithmetic.
    web = [
        {"type": WEB_SEARCH, "name": "web_search", "max_uses": max_searches, "blocked_domains": BLOCKED_DOMAINS,
         "allowed_callers": ["direct"]},
        {"type": WEB_FETCH, "name": "web_fetch", "max_uses": max_fetches, "blocked_domains": BLOCKED_DOMAINS,
         "allowed_callers": ["direct"]},
        {"type": CODE_EXECUTION, "name": "code_execution"},
    ]
    return {
        "A": Setup("A", "Model only", [SUBMIT_ANSWER]),
        "B": Setup("B", "Web search, fetch and code", [*web, SUBMIT_ANSWER]),
        "C": Setup("C", "Semantic layer", [LIST_METRICS, QUERY_METRICS, SUBMIT_ANSWER], uses_semantic_layer=True),
        "D": Setup("D", "Semantic layer, official series and approved calculations",
                   [LIST_METRICS, QUERY_METRICS, LIST_SERIES, get_series_tool(catalogue), COMPUTE, SUBMIT_ANSWER],
                   uses_semantic_layer=True, uses_catalogue=True, rules=CATALOGUE_RULES) if catalogue else
             Setup("D", "Semantic layer and approved calculations", [LIST_METRICS, QUERY_METRICS, COMPUTE, SUBMIT_ANSWER], uses_semantic_layer=True),
    }


def with_direct_web(setup: Setup) -> Setup:
    """B with web search and fetch called directly. make_setups already sets this; run.py applies it again if the API asks."""
    tools = [{**t, "allowed_callers": ["direct"]} if t.get("name") in ("web_search", "web_fetch") else t for t in setup.tools]
    return Setup(setup.name, setup.label, tools, setup.uses_semantic_layer, setup.uses_catalogue, setup.rules)
