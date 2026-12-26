"""Assemble the same inline reader for production and local test builds."""
from pathlib import Path


def read_template(web: Path) -> str:
    """Expand standalone @@include lines in order, preserving the shared JS scope."""
    parts = []
    for line in (web / "template.html").read_text(encoding="utf-8").splitlines(keepends=True):
        if line.startswith("@@include "):
            source = web / line.removeprefix("@@include ").strip()
            content = source.read_text(encoding="utf-8")
            # A missing newline must not extend a trailing JS comment into the next file.
            parts.append(content if content.endswith("\n") else content + "\n")
        else:
            parts.append(line)
    return "".join(parts)
