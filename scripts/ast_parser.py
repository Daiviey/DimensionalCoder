#!/usr/bin/env python3
"""Dump CPython's abstract syntax tree as JSON for DimensionalCoder.

DimensionalCoder imports source files by translating them onto nodes, so it wants the
real grammar rather than a line-by-line approximation. CPython already ships one
(`ast`), and `tokenize` gives back the comments `ast` throws away.

Usage
-----
    python ast_parser.py <file.py>
    python ast_parser.py -        # read the source from stdin

Output (a single JSON object, always on stdout)
-----------------------------------------------
    {"ok": true,  "version": "3.13.0", "ast": {...}, "comments": [{"line": 3, "text": "note"}]}
    {"ok": false, "error": "invalid syntax (line 4)", "line": 4}
"""

import ast
import io
import json
import sys
import tokenize

# Fields that carry no meaning for DimensionalCoder graph.
SKIPPED_FIELDS = {"ctx", "type_comment", "kind", "type_ignores"}


def node_to_dict(value):
    """Convert an AST node (or any value it holds) into plain JSON data."""
    if value is None:
        return {"type": "None"}
    if isinstance(value, list):
        return [node_to_dict(item) for item in value]
    if not isinstance(value, ast.AST):
        if isinstance(value, bytes):
            return value.decode("utf-8", "replace")
        if isinstance(value, complex):
            return repr(value)
        return value

    out = {}
    for field, child in ast.iter_fields(value):
        if field in SKIPPED_FIELDS:
            continue
        # `ExceptHandler.type` holds the exception class, which would overwrite
        # the key that names the node class. It is written as `exc_type`.
        out["exc_type" if field == "type" else field] = node_to_dict(child)
    out["type"] = value.__class__.__name__
    for attribute in ("lineno", "col_offset", "end_lineno", "end_col_offset"):
        located = getattr(value, attribute, None)
        if located is not None:
            out[attribute] = located
    return out


def collect_comments(source):
    """Comments in source order, so DimensionalCoder can keep them as note nodes."""
    comments = []
    try:
        for token in tokenize.generate_tokens(io.StringIO(source).readline):
            if token.type == tokenize.COMMENT:
                comments.append({"line": token.start[0], "text": token.string.lstrip("#").strip()})
    except (tokenize.TokenError, IndentationError, SyntaxError):
        # A half-written file still parses for `ast` in many cases; comments are
        # best-effort and never the reason an import fails.
        pass
    return comments


def read_source(argv):
    if len(argv) < 2:
        return None, "Usage: ast_parser.py <file.py>|-"
    target = argv[1]
    if target == "-":
        return sys.stdin.read(), None
    try:
        with open(target, "r", encoding="utf-8") as handle:
            return handle.read(), None
    except OSError as error:
        return None, str(error)


def main():
    source, problem = read_source(sys.argv)
    if problem is not None:
        return {"ok": False, "error": problem}
    try:
        tree = ast.parse(source)
    except SyntaxError as error:
        message = error.msg or "invalid syntax"
        if error.lineno:
            message = f"{message} (line {error.lineno})"
        return {"ok": False, "error": message, "line": error.lineno}
    except (ValueError, RecursionError) as error:
        return {"ok": False, "error": str(error) or "the file could not be parsed"}

    return {
        "ok": True,
        "version": sys.version.split()[0],
        "ast": node_to_dict(tree),
        "comments": collect_comments(source),
    }


if __name__ == "__main__":
    try:
        payload = main()
    except Exception as error:  # never leave the caller without JSON
        payload = {"ok": False, "error": f"{type(error).__name__}: {error}"}
    sys.stdout.write(json.dumps(payload, ensure_ascii=True, default=repr))
    sys.stdout.write("\n")
