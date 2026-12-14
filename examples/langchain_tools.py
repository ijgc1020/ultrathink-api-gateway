"""
Ultrathink Agent Decision Desk — LangChain Tool Integration
Works with `pip install langchain-core` (or standalone via direct function calls).
"""
from examples.openai_agents_tools import equity_due_diligence, prediction_market_edge

try:
    from langchain_core.tools import tool
except ImportError:
    def tool(fn):
        return fn


@tool
def ultrathink_equity_dd(ticker: str) -> dict:
    """Fetch live SEC XBRL financial fundamentals, Form 4 insider trades, and 10-K/8-K filings."""
    return equity_due_diligence(ticker)


@tool
def ultrathink_prediction_edge(query: str) -> dict:
    """Fetch live Polymarket CLOB depth, 5-tier slippage ($100-$10k), and Kalshi net arb edge."""
    return prediction_market_edge(query)


LANGCHAIN_TOOLS = [ultrathink_equity_dd, ultrathink_prediction_edge]
