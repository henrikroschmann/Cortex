#!/usr/bin/env python3
"""Python AST analyzer for Cortex.

Extracts architectural information from Python codebases:
- Imports and exports
- Functions and methods
- Classes and inheritance
- Framework routes (Flask, FastAPI, Django)
- HTTP calls (requests, httpx, aiohttp)
- Config signals (os.environ, configmgr)
- Event signals (publish, emit, subscribe)
- Entrypoint detection
"""

import argparse
import ast
import json
import os
import sys
from pathlib import Path
from typing import Any


# ============================================================================
# Configuration and Constants
# ============================================================================

IGNORE_DIRS = {
    "__pycache__", ".venv", "venv", ".venv", "node_modules", 
    ".git", "build", "dist", ".eggs", "*.egg-info", "tests", "test"
}

HTTP_CLIENT_PATTERNS = {
    "requests": {"get", "post", "put", "patch", "delete", "head", "options"},
    "httpx": {"get", "post", "put", "patch", "delete", "head", "options"},
    "aiohttp": {"get", "post", "put", "patch", "delete", "head", "options"},
    "urllib.request": {"urlopen"},
}

CONFIG_ACCESS_PATTERNS = {
    "os.environ", "os.getenv", "os.environ.get",
    "django.conf.settings",
    "pydantic.BaseSettings", "pydantic_settings.BaseSettings",
}

EVENT_PUBLISH_PATTERNS = {"publish", "publish_async", "emit", "dispatch", "send"}
EVENT_SUBSCRIBE_PATTERNS = {"subscribe", "subscribe_async", "consume", "handle", "on"}


# ============================================================================
# Utility Functions
# ============================================================================

def parse_args() -> argparse.Namespace:
    """Parse command line arguments."""
    parser = argparse.ArgumentParser(
        description="Extract Python AST signatures for Cortex"
    )
    parser.add_argument(
        "--repo", 
        required=True, 
        help="Repository root path"
    )
    parser.add_argument(
        "--out", 
        required=True, 
        help="Output JSON file path"
    )
    return parser.parse_args()


def collect_python_files(repo_path: str) -> list[str]:
    """Recursively find all .py files, excluding common ignore patterns."""
    files = []
    repo_path = os.path.abspath(repo_path)
    
    for root, dirs, filenames in os.walk(repo_path):
        # Prune ignored directories in-place
        dirs[:] = [
            d for d in dirs 
            if d not in IGNORE_DIRS and not d.startswith(".")
        ]
        
        for filename in filenames:
            if filename.endswith(".py"):
                full_path = os.path.join(root, filename)
                files.append(full_path)
    
    return files


def decorator_to_str(decorator: ast.expr) -> str:
    """Convert a decorator AST node to string representation."""
    if isinstance(decorator, ast.Name):
        return decorator.id
    elif isinstance(decorator, ast.Attribute):
        return attr_to_str(decorator)
    elif isinstance(decorator, ast.Call):
        return call_to_str(decorator)
    elif isinstance(decorator, ast.Constant):
        return str(decorator.value)
    else:
        return ast.unparse(decorator) if hasattr(ast, 'unparse') else str(decorator)


def attr_to_str(node: ast.Attribute) -> str:
    """Convert an Attribute node to string (e.g., 'obj.attr.subattr')."""
    parts = []
    current = node
    while isinstance(current, ast.Attribute):
        parts.append(current.attr)
        current = current.value
    if isinstance(current, ast.Name):
        parts.append(current.id)
    return ".".join(reversed(parts))


def call_to_str(node: ast.Call) -> str:
    """Convert a Call node to string representation."""
    func_str = (
        attr_to_str(node.func) 
        if isinstance(node.func, ast.Attribute) 
        else node.func.id if isinstance(node.func, ast.Name) 
        else ast.unparse(node.func) if hasattr(ast, 'unparse') else "?"
    )
    return f"{func_str}(...)"


def get_string_value(node: ast.expr | None) -> str | None:
    """Extract string value from a node if it's a string literal."""
    if node is None:
        return None
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    # Fallback for older Python versions where string literals use ast.Str.
    ast_str = getattr(ast, "Str", None)
    if ast_str is not None and isinstance(node, ast_str):
        return node.s
    return None


def get_enclosing_function(node: ast.AST, source: ast.Module) -> str | None:
    """Find the enclosing function/method name for a node."""
    # Build parent map
    parent_map: dict[int, ast.AST] = {}
    for parent in ast.walk(source):
        for child in ast.iter_child_nodes(parent):
            parent_map[id(child)] = parent
    
    current = node
    while current != source:
        parent = parent_map.get(id(current))
        if not parent:
            break
        if isinstance(parent, (ast.FunctionDef, ast.AsyncFunctionDef)):
            return parent.name
        current = parent
    return None


# ============================================================================
# AST Visitors
# ============================================================================

class ImportVisitor(ast.NodeVisitor):
    """Extract import statements."""
    
    def __init__(self) -> None:
        self.imports: list[dict[str, Any]] = []
    
    def visit_Import(self, node: ast.Import) -> None:
        """Handle 'import X' or 'import X as Y'."""
        for alias in node.names:
            self.imports.append({
                "source": alias.name,
                "kind": "import",
                "local": alias.asname or alias.name,
            })
        self.generic_visit(node)
    
    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        """Handle 'from X import Y' or 'from X import Y as Z'."""
        module = node.module or ""
        level = node.level  # Relative import level
        
        # Handle relative imports
        if level > 0:
            module = "." * level + module
        
        for alias in node.names:
            self.imports.append({
                "source": f"{module}.{alias.name}" if module else alias.name,
                "kind": "from",
                "local": alias.asname or alias.name,
                "from_module": module,
            })
        self.generic_visit(node)


class FunctionVisitor(ast.NodeVisitor):
    """Extract function and method definitions."""
    
    def __init__(self) -> None:
        self.functions: list[dict[str, Any]] = []
        self.current_class: str | None = None

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        """Track class scope for correct method classification."""
        previous_class = self.current_class
        self.current_class = node.name
        self.generic_visit(node)
        self.current_class = previous_class
    
    def _args_to_list(self, args: ast.arguments) -> list[dict[str, Any]]:
        """Convert arguments AST to list of arg info dicts."""
        result = []
        
        # Regular positional args
        for arg in args.posonlyargs:
            result.append({
                "name": arg.arg,
                "kind": "positional-only",
                "default": None,
            })
        
        for arg in args.args:
            result.append({
                "name": arg.arg,
                "kind": "positional-or-keyword",
                "default": None,
            })
        
        # *args
        if args.vararg:
            result.append({
                "name": args.vararg.arg,
                "kind": "var-positional",
                "default": None,
            })
        
        # Keyword-only args
        for arg in args.kwonlyargs:
            result.append({
                "name": arg.arg,
                "kind": "keyword-only",
                "default": True if arg.default else False,
            })
        
        # **kwargs
        if args.kwarg:
            result.append({
                "name": args.kwarg.arg,
                "kind": "var-keyword",
                "default": None,
            })
        
        return result
    
    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        """Handle regular function definitions."""
        self.functions.append({
            "name": node.name,
            "async": False,
            "decorators": [decorator_to_str(d) for d in node.decorator_list],
            "args": self._args_to_list(node.args),
            "returns": ast.unparse(node.returns) if node.returns and hasattr(ast, 'unparse') else None,
            "line": node.lineno,
            "is_method": self.current_class is not None,
            "is_static": any(
                d.id == "staticmethod" 
                for d in node.decorator_list 
                if isinstance(d, ast.Name)
            ),
            "is_classmethod": any(
                d.id == "classmethod" 
                for d in node.decorator_list 
                if isinstance(d, ast.Name)
            ),
        })
        self.generic_visit(node)
    
    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        """Handle async function definitions."""
        self.functions.append({
            "name": node.name,
            "async": True,
            "decorators": [decorator_to_str(d) for d in node.decorator_list],
            "args": self._args_to_list(node.args),
            "returns": ast.unparse(node.returns) if node.returns and hasattr(ast, 'unparse') else None,
            "line": node.lineno,
            "is_method": self.current_class is not None,
            "is_static": any(
                d.id == "staticmethod" 
                for d in node.decorator_list 
                if isinstance(d, ast.Name)
            ),
            "is_classmethod": any(
                d.id == "classmethod" 
                for d in node.decorator_list 
                if isinstance(d, ast.Name)
            ),
        })
        self.generic_visit(node)


class ClassVisitor(ast.NodeVisitor):
    """Extract class definitions."""
    
    def __init__(self) -> None:
        self.classes: list[dict[str, Any]] = []
    
    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        """Handle class definitions."""
        # Extract base classes
        bases = []
        for base in node.bases:
            if isinstance(base, ast.Name):
                bases.append(base.id)
            elif isinstance(base, ast.Attribute):
                bases.append(attr_to_str(base))
            else:
                bases.append(ast.unparse(base) if hasattr(ast, 'unparse') else str(base))
        
        # Extract methods
        methods = []
        for item in node.body:
            if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                methods.append(item.name)
        
        self.classes.append({
            "name": node.name,
            "bases": bases,
            "methods": methods,
            "decorators": [decorator_to_str(d) for d in node.decorator_list],
            "line": node.lineno,
        })
        
        # Visit nested classes
        self.generic_visit(node)


class RouteExtractor(ast.NodeVisitor):
    """Extract web framework routes."""
    
    def __init__(self) -> None:
        self.routes: list[dict[str, Any]] = []
    
    def visit_Call(self, node: ast.Call) -> None:
        """Extract routes from decorator calls and function calls."""
        func = node.func
        
        # Flask: @app.route("/path") or @blueprint.route("/path")
        if isinstance(func, ast.Attribute) and func.attr == "route":
            path = get_string_value(node.args[0]) if node.args else None
            if path:
                # Extract methods from keyword arguments
                methods = self._extract_flask_methods(node)
                self.routes.append({
                    "framework": "flask",
                    "method": ",".join(methods) if methods else "ANY",
                    "path": path,
                    "line": node.lineno,
                })
        
        # Flask: @app.add_url_rule("/path")
        elif isinstance(func, ast.Attribute) and func.attr == "add_url_rule":
            path = get_string_value(node.args[0]) if node.args else None
            if path:
                methods = self._extract_flask_methods(node)
                self.routes.append({
                    "framework": "flask",
                    "method": ",".join(methods) if methods else "ANY",
                    "path": path,
                    "line": node.lineno,
                })
        
        # FastAPI: @app.get("/path"), @app.post("/path"), etc.
        elif isinstance(func, ast.Attribute) and func.attr in {
            "get", "post", "put", "patch", "delete", "head", "options"
        }:
            # Only treat as route if the receiver looks like app/router, not a client instance
            if isinstance(func.value, ast.Name):
                receiver = func.value.id
                # Skip if it looks like an HTTP client (requests, httpx, session, client, etc.)
                if receiver in {"requests", "httpx", "session", "client", "response"}:
                    self.generic_visit(node)
                    return
                # Only treat as route if receiver looks like app/router
                if receiver in {"app", "router", "api", "server"} or receiver.endswith("Router"):
                    path = get_string_value(node.args[0]) if node.args else None
                    if path and not path.startswith("http://") and not path.startswith("https://"):
                        self.routes.append({
                            "framework": "fastapi",
                            "method": func.attr.upper(),
                            "path": path,
                            "line": node.lineno,
                        })
        
        # Django: @urlpatterns.path("/path", view)
        elif isinstance(func, ast.Attribute) and func.attr == "path":
            path = get_string_value(node.args[0]) if node.args else None
            if path:
                self.routes.append({
                    "framework": "django",
                    "method": "ANY",
                    "path": path,
                    "line": node.lineno,
                })
        
        self.generic_visit(node)
    
    def _extract_flask_methods(self, node: ast.Call) -> list[str]:
        """Extract HTTP methods from Flask route decorator."""
        # Check for methods keyword argument
        for keyword in node.keywords:
            if keyword.arg == "methods":
                if isinstance(keyword.value, ast.List):
                    return [
                        get_string_value(elt) or "GET"
                        for elt in keyword.value.elts
                        if get_string_value(elt)
                    ]
        return ["GET"]


class HTTPCallExtractor(ast.NodeVisitor):
    """Extract HTTP client calls."""
    
    def __init__(self) -> None:
        self.http_calls: list[dict[str, Any]] = []
    
    def visit_Call(self, node: ast.Call) -> None:
        """Detect HTTP client method calls."""
        func = node.func
        
        if isinstance(func, ast.Attribute):
            # Check for requests.get(), httpx.post(), etc.
            if isinstance(func.value, ast.Name):
                module_name = func.value.id
                method_name = func.attr.lower()
                
                # Direct module calls: requests.get(), httpx.post()
                if module_name in HTTP_CLIENT_PATTERNS:
                    if method_name in HTTP_CLIENT_PATTERNS[module_name]:
                        target = get_string_value(node.args[0]) if node.args else None
                        if target:
                            self.http_calls.append({
                                "client": module_name,
                                "method": method_name.upper(),
                                "target": target,
                                "line": node.lineno,
                            })
                
                # Client instance calls: session.get(), client.post()
                elif method_name in {"get", "post", "put", "patch", "delete", "head", "options"}:
                    target = get_string_value(node.args[0]) if node.args else None
                    if target:
                        self.http_calls.append({
                            "client": "instance",
                            "method": method_name.upper(),
                            "target": target,
                            "line": node.lineno,
                        })
        
        elif isinstance(func, ast.Name):
            # Check for fetch() in aiohttp or similar
            if func.id == "fetch":
                target = get_string_value(node.args[0]) if node.args else None
                if target:
                    self.http_calls.append({
                        "client": "fetch",
                        "method": "GET",
                        "target": target,
                        "line": node.lineno,
                    })
        
        self.generic_visit(node)


class ConfigSignalExtractor(ast.NodeVisitor):
    """Extract configuration access patterns."""
    
    def __init__(self) -> None:
        self.config_keys: list[dict[str, Any]] = []
    
    def visit_Subscript(self, node: ast.Subscript) -> None:
        """Detect os.environ["KEY"] access."""
        if isinstance(node.value, ast.Attribute):
            if (
                isinstance(node.value.value, ast.Name) and
                node.value.value.id == "os" and
                node.value.attr == "environ"
            ):
                key = get_string_value(node.slice)
                if key:
                    self.config_keys.append({
                        "key": key,
                        "access": "os.environ[]",
                        "line": node.lineno,
                    })
        self.generic_visit(node)
    
    def visit_Call(self, node: ast.Call) -> None:
        """Detect os.getenv("KEY") and similar."""
        func = node.func
        
        if isinstance(func, ast.Attribute):
            # os.getenv("KEY")
            if (
                isinstance(func.value, ast.Name) and
                func.value.id == "os" and
                func.attr == "getenv"
            ):
                key = get_string_value(node.args[0]) if node.args else None
                if key:
                    self.config_keys.append({
                        "key": key,
                        "access": "os.getenv()",
                        "line": node.lineno,
                    })
        
        self.generic_visit(node)


class EventSignalExtractor(ast.NodeVisitor):
    """Extract event publish/subscribe patterns."""
    
    def __init__(self) -> None:
        self.publishes: list[dict[str, Any]] = []
        self.subscribes: list[dict[str, Any]] = []
    
    def visit_Call(self, node: ast.Call) -> None:
        """Detect event publish and subscribe calls."""
        func = node.func
        invocation_name = None
        
        if isinstance(func, ast.Attribute):
            invocation_name = func.attr
        elif isinstance(func, ast.Name):
            invocation_name = func.id
        
        if not invocation_name:
            self.generic_visit(node)
            return
        
        invocation_lower = invocation_name.lower()
        first_arg = get_string_value(node.args[0]) if node.args else None
        
        # Check for publish patterns
        if invocation_lower in EVENT_PUBLISH_PATTERNS:
            self.publishes.append({
                "name": first_arg or invocation_name,
                "invocation": invocation_name,
                "line": node.lineno,
            })
        
        # Check for subscribe patterns
        if invocation_lower in EVENT_SUBSCRIBE_PATTERNS and first_arg:
            self.subscribes.append({
                "name": first_arg,
                "invocation": invocation_name,
                "line": node.lineno,
            })
        
        self.generic_visit(node)


class CallCollector(ast.NodeVisitor):
    """Collect all function/method calls in the file."""
    
    def __init__(self) -> None:
        self.calls: list[str] = []
    
    def visit_Call(self, node: ast.Call) -> None:
        """Extract call expression as string."""
        if isinstance(node.func, ast.Attribute):
            call_str = attr_to_str(node.func)
        elif isinstance(node.func, ast.Name):
            call_str = node.func.id
        else:
            call_str = ast.unparse(node.func) if hasattr(ast, 'unparse') else "?"
        
        # Truncate long calls
        if len(call_str) > 120:
            call_str = call_str[:117] + "..."
        
        self.calls.append(call_str)
        self.generic_visit(node)


# ============================================================================
# Entrypoint and Framework Detection
# ============================================================================

def detect_file_signals(
    file_path: str, 
    result: dict[str, Any],
    source_code: str
) -> dict[str, Any]:
    """Detect if file is likely an entrypoint or has special roles."""
    basename = os.path.basename(file_path).lower()
    dirname = os.path.dirname(file_path)
    
    # Check for CLI entrypoint pattern
    has_main_check = "if __name__" in source_code and "__main__" in source_code
    
    # Check decorators for framework detection
    decorators = []
    for func in result.get("functions", []):
        decorators.extend(func.get("decorators", []))
    
    decorator_str = " ".join(decorators).lower()
    
    # Framework detection
    is_flask_app = (
        "flask(" in decorator_str or
        "blueprint" in decorator_str or
        any("app.route" in d or ".route(" in d for d in decorators)
    )
    
    is_fastapi_app = (
        "fastapi" in decorator_str or
        any(d in decorator_str for d in ["app.get", "app.post", "router.get", "router.post"])
    )
    
    is_django_view = (
        "@urlpatterns" in decorator_str or
        "@django" in decorator_str or
        "login_required" in decorator_str
    )
    
    # Entrypoint likelihood
    likely_main_names = {
        "main.py", "__main__.py", "wsgi.py", "app.py", 
        "server.py", "run.py", "cli.py"
    }
    
    likely_page = (
        basename.startswith("page_") or
        "/pages/" in file_path or
        "/views/" in file_path
    )
    
    return {
        "cli_entrypoint": has_main_check,
        "flask_app": is_flask_app,
        "flask_blueprint": "Blueprint(" in source_code,
        "fastapi_app": is_fastapi_app,
        "django_view": is_django_view,
        "likely_main": basename in likely_main_names,
        "likely_page": likely_page,
    }


def detect_frameworks(
    imports: list[dict], 
    calls: list[str]
) -> dict[str, bool]:
    """Detect which frameworks are used based on imports and calls."""
    import_sources = {imp.get("source", "") for imp in imports}
    
    return {
        "flask": "flask" in import_sources or any("flask" in c.lower() for c in calls),
        "fastapi": "fastapi" in import_sources,
        "django": "django" in import_sources,
        "starlette": "starlette" in import_sources,
        "pydantic": "pydantic" in import_sources,
        "sqlalchemy": "sqlalchemy" in import_sources or "sqlalchemy.orm" in import_sources,
        "pytest": "pytest" in import_sources,
    }


# ============================================================================
# Main Analysis Function
# ============================================================================

def analyze_file(file_path: str, repo_path: str) -> dict[str, Any] | None:
    """Analyze a single Python file and extract all information."""
    try:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            source_code = f.read()
    except (IOError, OSError) as e:
        print(f"Warning: Could not read {file_path}: {e}", file=sys.stderr)
        return None
    
    try:
        tree = ast.parse(source_code, filename=file_path)
    except SyntaxError as e:
        print(f"Warning: Syntax error in {file_path}: {e}", file=sys.stderr)
        return None
    
    # Run all visitors
    import_visitor = ImportVisitor()
    import_visitor.visit(tree)
    
    function_visitor = FunctionVisitor()
    function_visitor.visit(tree)
    
    class_visitor = ClassVisitor()
    class_visitor.visit(tree)
    
    route_extractor = RouteExtractor()
    route_extractor.visit(tree)
    
    http_extractor = HTTPCallExtractor()
    http_extractor.visit(tree)
    
    config_extractor = ConfigSignalExtractor()
    config_extractor.visit(tree)
    
    event_extractor = EventSignalExtractor()
    event_extractor.visit(tree)
    
    call_collector = CallCollector()
    call_collector.visit(tree)
    
    # Compute unique calls (preserve order)
    unique_calls = list(dict.fromkeys(call_collector.calls))[:50]
    
    # Compute unique events
    unique_publishes = list(
        dict.fromkeys(
            json.dumps(p, sort_keys=True) for p in event_extractor.publishes
        )
    )[:25]
    unique_publishes = [json.loads(p) for p in unique_publishes]
    
    unique_subscribes = list(
        dict.fromkeys(
            json.dumps(s, sort_keys=True) for s in event_extractor.subscribes
        )
    )[:25]
    unique_subscribes = [json.loads(s) for s in unique_subscribes]
    
    # Compute unique config keys
    unique_config = list(
        dict.fromkeys(
            json.dumps(c, sort_keys=True) for c in config_extractor.config_keys
        )
    )[:25]
    unique_config = [json.loads(c) for c in unique_config]
    
    # Compute unique HTTP calls
    unique_http = list(
        dict.fromkeys(
            json.dumps(h, sort_keys=True) for h in http_extractor.http_calls
        )
    )[:25]
    unique_http = [json.loads(h) for h in unique_http]
    
    # Build result
    result = {
        "language": "python",
        "imports": import_visitor.imports,
        "functions": function_visitor.functions,
        "classes": class_visitor.classes,
        "routes": route_extractor.routes,
        "events": {
            "publishes": unique_publishes,
            "subscribes": unique_subscribes,
        },
        "http_calls": unique_http,
        "config": {
            "config_keys": unique_config,
            "feature_flags": [
                c for c in unique_config
                if "feature" in str(c).lower() or "flag" in str(c).lower()
            ],
        },
        "calls": unique_calls,
    }
    
    # Add framework detection
    frameworks = detect_frameworks(import_visitor.imports, unique_calls)
    result["frameworks"] = frameworks
    
    # Add file signal detection
    file_signals = detect_file_signals(file_path, result, source_code)
    result["detections"] = file_signals
    
    # Filter out empty results
    if any([
        import_visitor.imports,
        function_visitor.functions,
        class_visitor.classes,
        route_extractor.routes,
        unique_http,
        unique_config,
        any(file_signals.values()),
    ]):
        return result
    
    return None


def main() -> None:
    """Main entry point."""
    args = parse_args()
    
    repo_path = os.path.abspath(args.repo)
    out_path = os.path.abspath(args.out)
    
    print(f"Analyzing Python files in: {repo_path}", file=sys.stderr)
    
    # Collect all Python files
    python_files = collect_python_files(repo_path)
    print(f"Found {len(python_files)} Python files", file=sys.stderr)
    
    # Analyze each file
    result: dict[str, Any] = {}
    
    for file_path in python_files:
        # Compute relative path
        rel_path = os.path.relpath(file_path, repo_path).replace("\\", "/")
        
        # Analyze file
        file_result = analyze_file(file_path, repo_path)
        
        if file_result:
            result[rel_path] = file_result
    
    # Write output
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2)
    
    print(f"Wrote {len(result)} file signatures to: {out_path}", file=sys.stderr)


if __name__ == "__main__":
    main()
