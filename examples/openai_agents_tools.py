"""
Ultrathink Agent Decision Desk — OpenAI Function Calling / Agents SDK Integration
Zero third-party dependencies required to call the live Free Sandbox or x402 endpoints.
"""
import json
import os
import urllib.parse
import urllib.request

BASE_URL = os.environ.get("ULTRATHINK_BASE_URL", "https://api.eurocompliancestudio.com")
API_KEY = os.environ.get("ULTRATHINK_API_KEY", "")
DEMO_TICKERS = {"NVDA", "AAPL", "MSFT", "GOOGL", "TSLA"}
DEMO_QUERIES = {"bitcoin", "btc", "ethereum", "eth", "fed", "ai"}


def _get_json(path: str, params: dict) -> dict:
    url = f"{BASE_URL}{path}?{urllib.parse.urlencode(params)}"
    headers = {"User-Agent": "ultrathink-openai-tools/4.0", "Accept": "application/json"}
    if API_KEY:
        headers["x-api-key"] = API_KEY
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode("utf-8"))


def equity_due_diligence(ticker: str) -> dict:
    """Fetch live SEC XBRL fundamentals, Form 4 insider buys/sells, and 10-K/8-K filings."""
    t = ticker.strip().upper()
    path = "/v1/demo/equity-dd" if (t in DEMO_TICKERS and not API_KEY) else "/v1/x402/equity-dd"
    return _get_json(path, {"ticker": t})


def prediction_market_edge(query: str, limit: int = 3) -> dict:
    """Fetch live Polymarket CLOB depth, 5-tier slippage ($100-$10k), and Kalshi net arb bps."""
    q = query.strip()
    path = "/v1/demo/prediction-edge" if (q.lower() in DEMO_QUERIES and not API_KEY) else "/v1/x402/prediction-edge"
    return _get_json(path, {"q": q, "limit": limit})


OPENAI_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "equity_due_diligence",
            "description": "Live SEC EDGAR XBRL fundamentals + Form 4 insider buys/sells + 10-K/8-K filings.",
            "parameters": {
                "type": "object",
                "properties": {"ticker": {"type": "string", "description": "US stock ticker, e.g. NVDA"}},
                "required": ["ticker"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "prediction_market_edge",
            "description": "Live Polymarket CLOB orderbook depth, 5-tier slippage, and Kalshi net arb edge.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Market search term, e.g. bitcoin, fed, ai"},
                    "limit": {"type": "integer", "default": 3},
                },
                "required": ["query"],
            },
        },
    },
]

if __name__ == "__main__":
    print(json.dumps(equity_due_diligence("NVDA"), indent=2)[:1200])
