"""Run from the repository root with python -m examples.langchain_tools."""
from langchain_core.tools import tool

from .openai_agents_tools import equity_due_diligence, prediction_market_edge


@tool
def ultrathink_equity_dd(ticker: str) -> dict:
    """Fetch SEC facts and sample filings for NVDA, AAPL, MSFT, GOOGL or TSLA."""
    return equity_due_diligence(ticker)


@tool
def ultrathink_prediction_edge(query: str) -> dict:
    """Read one indicative Polymarket snapshot for bitcoin, btc, ethereum, eth, fed or ai."""
    return prediction_market_edge(query)


LANGCHAIN_TOOLS = [ultrathink_equity_dd, ultrathink_prediction_edge]


if __name__ == "__main__":
    print(ultrathink_equity_dd.invoke({"ticker": "NVDA"})["fundamentals"])
