"""cad_agentic_workflow - description -> source -> create -> validate -> retry loop.

[RATIONALE] The highest-value tool: the LLM writes build123d from a natural
description, the server compiles+validates it, and geometry errors feed back
for retry (max 3). Mirrors the leanforge compile-feedback architecture.
"""

from __future__ import annotations

import json
import logging
from typing import Annotated, Any

from fastmcp import Context
from mcp.types import SamplingMessage, TextContent
from pydantic import Field

log = logging.getLogger(__name__)

_SYSTEM = (
    "You are a mechanical CAD engineer writing build123d code. "
    "Read the cheatsheet in the user message, then write ONLY a Python source "
    "block that builds the requested part. Bind the final object to `result`. "
    "Return the source as a JSON object with key 'source'. If the previous "
    "attempt failed, fix the reported error. Dimensions in millimetres."
)


async def _generate_source(ctx: Context, description: str, cheatsheet: str, errors: list[str]) -> str:
    prompt = f"{cheatsheet}\n\n---\nTask: {description}"
    if errors:
        prompt += "\n\nPrevious attempts failed:\n" + "\n".join(errors)
    messages = [SamplingMessage(role="user", content=TextContent(type="text", text=prompt))]
    result = await ctx.sample(messages=messages, system_prompt=_SYSTEM, max_tokens=4096)
    text = (result.text if hasattr(result, "text") else str(result)) or ""
    try:
        parsed = json.loads(text)
        return parsed.get("source", text)
    except Exception:
        # tolerate bare code blocks
        if "```python" in text:
            return text.split("```python")[1].split("```")[0].strip()
        return text.strip()


async def cad_agentic_workflow(
    ctx: Context,
    description: Annotated[
        str,
        Field(
            description=(
                "Natural-language part description, e.g. 'a 40 mm cube with 5 mm "
                "filleted edges and a 20 mm through-hole'."
            )
        ),
    ],
    max_attempts: Annotated[int, Field(description="Max compile-validate retries.")] = 3,
) -> dict[str, object]:
    """Generate, compile, and validate a part from a natural-language description.

    [RATIONALE] Sampling loop: description -> source -> create -> validate ->
    feed errors back -> retry (max 3).

    ## Return Format
    {"success": bool, "part": {...}?, "attempts": int, "errors": list[str], "message": str}
    On sampling failure: {"success": false, "error": str, "recovery_options": list[str]}

    ## Examples
    cad_agentic_workflow(description="a 40 mm cube with 5 mm filleted edges and a 20 mm through-hole")
    """
    from codecad_mcp.tools.cad_library import _load_cheatsheet
    from codecad_mcp.tools.cad_part import cad_part

    cheatsheet = _load_cheatsheet()
    errors: list[str] = []
    created_part: dict[str, Any] = {}
    attempts = 0

    try:
        for attempt in range(1, max_attempts + 1):
            attempts = attempt
            source = await _generate_source(ctx, description, cheatsheet, errors)
            out = await cad_part(operation="create", source=source, name="agentic")
            if out.get("success"):
                raw_part = out.get("part")
                created_part = raw_part if isinstance(raw_part, dict) else {}
                return {
                    "success": True,
                    "part": created_part,
                    "attempts": attempts,
                    "errors": errors,
                    "message": (
                        f"Valid part on attempt {attempt} (volume {created_part.get('volume_cm3')} cm3)"
                    ),
                }
            errors.append(f"attempt {attempt}: {out.get('error', 'unknown')}")

        return {
            "success": False,
            "attempts": attempts,
            "errors": errors,
            "message": f"Failed after {attempts} attempts; last error: {errors[-1] if errors else 'n/a'}",
            "recovery_options": [
                "Simplify the description (fewer features)",
                "Use cad_library(operation='standard_parts') for a parametric template",
                "Run cad_library(operation='primitives_help') for the cheatsheet",
            ],
        }
    except Exception as exc:
        return {
            "success": False,
            "error": f"Sampling unavailable: {exc}",
            "recovery_options": [
                "Enable a sampling-capable MCP host",
                "Generate the source manually via cad_library + cad_part",
            ],
        }
