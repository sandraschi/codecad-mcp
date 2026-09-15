"""codecad-mcp tool registration - portmanteau imports (register at import time)."""

from codecad_mcp.tools.admin import codecad_admin
from codecad_mcp.tools.cad_agentic_workflow import cad_agentic_workflow
from codecad_mcp.tools.cad_export import cad_export
from codecad_mcp.tools.cad_library import cad_library
from codecad_mcp.tools.cad_part import cad_part
from codecad_mcp.tools.cad_render import cad_render

__all__ = [
    "cad_part",
    "cad_export",
    "cad_render",
    "cad_library",
    "cad_agentic_workflow",
    "codecad_admin",
]
