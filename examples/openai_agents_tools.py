"""Free sample functions and OpenAI Chat Completions tool definitions.

The caller supplies these schemas to a model and dispatches tool calls by name.
This module never contacts a model or initiates a payment.
"""
import json
import urllib.error
import urllib.parse
import urllib.request


TICKERS = ("NVDA", "AAPL", "MSFT", "GOOGL", "TSLA")
QUERIES = ("bitcoin", "btc", "ethereum", "eth", "fed", "ai")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _sample(route, **params):
    query = urllib.parse.urlencode(params)
    url = f"https://api.eurocompliancestudio.com/v1/demo/{route}?{query}"
    request = urllib.request.Request(url, headers={
        "Accept": "application/json", "User-Agent": "Ultrathink-Example/4.11.0 (Python)",
    })
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=30) as response:
            if response.status != 200:
                raise RuntimeError(f"Unexpected HTTP status {response.status}")
            data = json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Demo unavailable (HTTP {exc.code}). No payment attempted.") from exc
    if (not isinstance(data, dict) or data.get("tier") != "free_sandbox_demo"
            or data.get("error") or data.get("partial")
            or not isinstance(data.get("sources_checked"), list)):
        raise RuntimeError("Incomplete demo response")
    return data


def equity_due_diligence(ticker: str) -> dict:
    """Inspect sampled annual SEC facts and insider filings for a demo issuer."""
    ticker = ticker.strip().upper()
    if ticker not in TICKERS:
        raise ValueError("Choose " + ", ".join(TICKERS))
    data = _sample("equity-dd", ticker=ticker)
    if not data.get("fundamentals") or not data.get("cluster_summary"):
        raise RuntimeError("Missing SEC response fields")
    return data


def prediction_market_edge(query: str) -> dict:
    """Read one Polymarket book snapshot. Any cross-venue estimate is indicative."""
    query = query.strip().lower()
    if query not in QUERIES:
        raise ValueError("Choose " + ", ".join(QUERIES))
    data = _sample("prediction-edge", q=query)
    if not data.get("market") or not data.get("orderbooks"):
        raise RuntimeError("Missing prediction response fields")
    return data


_TOOL_SPECS = [
    (equity_due_diligence, "ticker", TICKERS),
    (prediction_market_edge, "query", QUERIES),
]
FUNCTIONS = {fn.__name__: fn for fn, _, _ in _TOOL_SPECS}
OPENAI_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": fn.__name__,
            "description": fn.__doc__,
            "parameters": {
                "type": "object",
                "properties": {arg: {"type": "string", "enum": list(choices)}},
                "required": [arg],
                "additionalProperties": False,
            },
        },
    }
    for fn, arg, choices in _TOOL_SPECS
]


if __name__ == "__main__":
    print(json.dumps(equity_due_diligence("NVDA")["fundamentals"], indent=2))
