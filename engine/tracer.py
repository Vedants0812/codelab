"""Runs a program and records every line it executes.

trace_program(source, stdin) returns JSON: one step per executed line, each with
the call stack and the objects it can see. The state in a step is the state
*before* that line runs, which is what lets the app ask "what happens next?".

Objects are stored once in `pool` and referenced by index, so a 1,000-step loop
over the same list doesn't store that list 1,000 times.
"""
import ast
import builtins
import collections
import json
import random
import sys

FILENAME = "<codelab>"
MAX_STEPS = 1000
MAX_ITEMS = 60
MAX_OBJECTS = 120
MAX_TEXT = 200
MAX_OUTPUT = 20000
MAX_DEPTH = 300  # Python allows 1,000, but the browser's own stack can run out before that
MAX_ROWS = 20  # shown from a pandas table
MAX_COLS = 12
CO_OPTIMIZED = 0x1  # set on functions, not on class bodies


class _Stop(BaseException):
    """Raised inside the program to end it at the step limit."""


class _Output:
    def __init__(self):
        self.text = ""

    def write(self, s):
        room = MAX_OUTPUT - len(self.text)
        if room > 0:
            self.text += s[:room]
        return len(s)

    def flush(self):
        pass


def _clip(s, n=MAX_TEXT):
    return s if len(s) <= n else s[: n - 1] + "\u2026"


def _seed():
    """Same code, same run: a shared result has to replay exactly, even if it uses random."""
    random.seed(1)
    numpy = sys.modules.get("numpy")
    if numpy:
        numpy.random.seed(1)


def preload(source):
    """Imports numpy and the like up front, so that loading them isn't part of the program's run."""
    try:
        tree = ast.parse(source)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        return
    for node in ast.walk(tree):
        names = []
        if isinstance(node, ast.Import):
            names = [a.name for a in node.names]
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            names = [node.module]
        for name in names:
            if name.split(".")[0] not in sys.stdlib_module_names:
                try:
                    __import__(name)
                except Exception:
                    pass  # the program reports this itself when it gets there


def _library(o):
    """What a numpy or pandas value is, without importing either."""
    t = type(o)
    root = (t.__module__ or "").split(".")[0]
    if root == "numpy":
        if t.__name__ == "ndarray":
            return "array" if o.ndim else "text"
        return "scalar" if hasattr(o, "item") and hasattr(o, "dtype") else "text"
    if root == "pandas":
        return {"DataFrame": "table", "Series": "column"}.get(t.__name__, "text")
    return None


def _hidden(v):
    """Tools rather than data: modules, classes and functions."""
    return isinstance(v, (type(sys), type)) or type(v).__name__ in (
        "function",
        "builtin_function_or_method",
        "ufunc",
        "_ArrayFunctionDispatcher",
    )


class _Recorder:
    def __init__(self, out):
        self.out = out
        self.steps = []
        self.pool = []
        self.pool_index = {}
        self.object_ids = {}
        self.keep = []  # holds recorded objects so Python can't reuse their id()
        self.frame_ids = {}
        self.frames_alive = []
        self.unwinding = set()
        self.error_step = None
        self.error_exc = None
        self.truncated = False

    # values

    def object_id(self, o):
        n = self.object_ids.get(id(o))
        if n is None:
            n = self.object_ids[id(o)] = len(self.object_ids) + 1
            self.keep.append(o)
        return n

    def value(self, o, heap):
        if o is None or isinstance(o, (bool, int, float, complex, str, bytes, range)):
            if type(o) in (type(None), bool, int, float, complex, str, bytes, range):
                if isinstance(o, (str, bytes)) and len(o) > MAX_TEXT:
                    return {"t": type(o).__name__, "r": repr(o[: MAX_TEXT - 1]) + "\u2026"}
                try:
                    return {"t": type(o).__name__, "r": _clip(repr(o))}
                except ValueError:
                    return {"t": "int", "r": "a very large number"}
        library = _library(o)
        if library == "scalar" and type(o.item()) is not type(o):
            return self.value(o.item(), heap)
        if library in ("scalar", "text"):
            text = " ".join(repr(o).split())
            return {"t": "other", "r": type(o).__name__ if " object at 0x" in text else _clip(text, 80)}
        n = self.object_id(o)
        if n in heap:
            return {"t": "ref", "id": n}
        if len(heap) >= MAX_OBJECTS:
            return {"t": "other", "r": "\u2026"}
        if library:
            heap[n] = None
            return self.store(n, getattr(self, library)(o, n, heap), heap)
        kind = self.kind(o)
        if kind is None:
            return {"t": "other", "r": self.label(o)}
        heap[n] = None  # reserve first: objects can contain themselves
        rec = {"k": kind, "type": type(o).__name__}
        if kind in ("list", "tuple", "set"):
            items = list(o)
            if kind == "set":
                items.sort(key=repr)
            rec["items"] = [self.value(x, heap) for x in items[:MAX_ITEMS]]
            rec["n"] = len(items)
        else:
            pairs = list((o if kind == "dict" else vars(o)).items())
            rec["pairs"] = [
                [self.value(k, heap), self.value(v, heap)] for k, v in pairs[:MAX_ITEMS]
            ]
            rec["n"] = len(pairs)
        return self.store(n, rec, heap)

    def store(self, n, rec, heap):
        key = json.dumps(rec)
        at = self.pool_index.get(key)
        if at is None:
            at = self.pool_index[key] = len(self.pool)
            self.pool.append(rec)
        heap[n] = at
        return {"t": "ref", "id": n}

    def array(self, o, n, heap):
        """An array, with its rows as lists. Rows are made fresh each time, so they're known by position."""

        def fill(items, size, where):
            out = []
            for i, x in enumerate(items):
                if isinstance(x, list) and len(size) > 1:
                    key = where + (i,)
                    row = self.object_ids.setdefault(key, len(self.object_ids) + 1)
                    if len(heap) >= MAX_OBJECTS:
                        break
                    heap[row] = None
                    rows = {"k": "list", "type": "list", "items": fill(x, size[1:], key), "n": size[1]}
                    out.append(self.store(row, rows, heap))
                else:
                    out.append(self.value(x, heap))
            return out

        part = o[tuple(slice(MAX_ITEMS) for _ in o.shape)].tolist()
        return {"k": "list", "type": "array", "items": fill(part, o.shape, (n,)), "n": o.shape[0]}

    def column(self, o, n, heap):
        part = o.iloc[:MAX_ITEMS]
        pairs = [[self.value(k, heap), self.value(v, heap)] for k, v in zip(part.index.tolist(), part.tolist())]
        return {"k": "dict", "type": "Series", "pairs": pairs, "n": len(o)}

    def table(self, o, n, heap):
        part = o.iloc[:MAX_ROWS, :MAX_COLS]
        columns = [[self.value(v, heap) for v in part.iloc[:, i].tolist()] for i in range(part.shape[1])]
        return {
            "k": "table",
            "type": "DataFrame",
            "cols": [_clip(str(c), 40) for c in part.columns],
            "index": [_clip(str(i), 40) for i in part.index],
            "rows": [list(row) for row in zip(*columns)],
            "n": len(o),
            "wide": o.shape[1],
        }

    @staticmethod
    def kind(o):
        t = type(o)
        if t in (list, collections.deque):
            return "list"
        if t is tuple or (isinstance(o, tuple) and hasattr(o, "_fields")):
            return "tuple"
        if t in (set, frozenset):
            return "set"
        if t in (dict, collections.defaultdict, collections.OrderedDict, collections.Counter):
            return "dict"
        if t.__module__ == "__main__" and hasattr(o, "__dict__") and not isinstance(o, type):
            return "object"
        return None

    @staticmethod
    def label(o):
        name = getattr(o, "__name__", None)
        if callable(o) and isinstance(name, str):
            return name + "()" if not isinstance(o, type) else "class " + name
        return type(o).__name__

    # steps

    def frame_id(self, frame):
        n = self.frame_ids.get(id(frame))
        if n is None:
            n = self.frame_ids[id(frame)] = len(self.frame_ids) + 1
            self.frames_alive.append(frame)
        return n

    def snapshot(self, frame, ev, line):
        heap = {}
        stack = []
        f = frame
        while f is not None:
            if traced(f.f_code):
                stack.append(f)
            f = f.f_back
        frames = []
        for f in reversed(stack):
            top = f.f_code.co_name == "<module>"
            shown = []
            for name, v in list(f.f_locals.items()):
                if name.startswith("__") or name == ".0":
                    continue
                if _hidden(v):
                    continue
                shown.append([name, self.value(v, heap)])
            frames.append({
                "id": self.frame_id(f),
                "fn": "" if top else f.f_code.co_name,
                "line": f.f_lineno,
                "vars": shown,
            })
        return {
            "ev": ev,
            "line": line,
            "frames": frames,
            "heap": {str(k): v for k, v in heap.items() if v is not None},
            "out": len(self.out.text),
        }

    def add(self, step):
        self.steps.append(step)
        if len(self.steps) >= MAX_STEPS:
            self.truncated = True
            raise _Stop()

    def trace(self, frame, event, arg):
        if not traced(frame.f_code):
            return None
        key = id(frame)
        if event == "line":
            self.unwinding.discard(key)
            self.add(self.snapshot(frame, "line", frame.f_lineno))
        elif event == "return":
            if key in self.unwinding or frame.f_code.co_name == "<module>":
                return self.trace
            step = self.snapshot(frame, "return", frame.f_lineno)
            heap = {}
            step["ret"] = self.value(arg, heap)
            step["heap"].update({str(k): v for k, v in heap.items() if v is not None})
            self.add(step)
        elif event == "exception":
            exc = arg[1]
            if arg[0] is not StopIteration and not isinstance(exc, _Stop):
                self.unwinding.add(key)
                if exc is not self.error_exc:
                    self.error_exc = exc
                    self.error_step = self.snapshot(frame, "error", frame.f_lineno)
        return self.trace


def traced(code):
    if code.co_filename != FILENAME:
        return False
    if code.co_name == "<module>":
        return True
    return not code.co_name.startswith("<") and bool(code.co_flags & CO_OPTIMIZED)


def _is_plain(node):
    """True for right-hand sides you can read off the page, like 0, [] or "a"."""
    if isinstance(node, ast.Constant):
        return True
    if isinstance(node, ast.UnaryOp):
        return _is_plain(node.operand)
    if isinstance(node, (ast.List, ast.Tuple, ast.Set)):
        return all(_is_plain(e) for e in node.elts)
    if isinstance(node, ast.Dict):
        return all(k is not None and _is_plain(k) for k in node.keys) and all(
            _is_plain(v) for v in node.values
        )
    if isinstance(node, ast.Call):
        return isinstance(node.func, ast.Name) and not node.args and not node.keywords
    return False


def _text(source, node):
    """The condition as the student typed it, on one line."""
    return _clip(" ".join((ast.get_source_segment(source, node) or ast.unparse(node)).split()), 80)


def _describe(tree, source):
    """What the question generator needs to know about each line."""
    lines = {}
    pointers = set()
    functions = []
    called = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name):
                called.add(node.func.id)
            elif isinstance(node.func, ast.Attribute):
                called.add(node.func.attr)
        if (
            isinstance(node, ast.Subscript)
            and isinstance(node.value, ast.Name)
            and isinstance(node.slice, ast.Name)
        ):
            pointers.add((node.value.id, node.slice.id))
        if not isinstance(node, ast.stmt):
            continue
        info = lines.setdefault(node.lineno, {"kind": "other", "names": [], "plain": False})
        header = node
        if isinstance(node, (ast.If, ast.While)):
            info["kind"] = "if" if isinstance(node, ast.If) else "while"
            info["test"] = _text(source, node.test)
            header = node.test
        elif isinstance(node, ast.For):
            info["kind"] = "for"
            info["iter"] = _text(source, node.iter)
            info["targets"] = [n.id for n in ast.walk(node.target) if isinstance(n, ast.Name)]
            header = None
            info["names"] = sorted(
                {n.id for p in (node.target, node.iter) for n in ast.walk(p) if isinstance(n, ast.Name)}
            )
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            info["kind"] = "def"
            header = None
        elif isinstance(node, ast.Return):
            info["kind"] = "return"
            info["plain"] = node.value is None or _is_plain(node.value)
        elif isinstance(node, (ast.Assign, ast.AugAssign, ast.AnnAssign)):
            info["kind"] = "assign"
            info["plain"] = (
                not isinstance(node, ast.AugAssign)
                and node.value is not None
                and _is_plain(node.value)
            )
        elif isinstance(node, ast.Expr):
            info["kind"] = "expr"
            info["plain"] = isinstance(node.value, ast.Constant)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            info["kind"] = "import"
        elif isinstance(node, (ast.Break, ast.Continue, ast.Pass)):
            info["kind"] = type(node).__name__.lower()
        if isinstance(node, (ast.If, ast.While, ast.For)):
            info["body"] = [node.body[0].lineno, node.body[-1].end_lineno]
            info["else"] = node.orelse[0].lineno if node.orelse else None
        if header is not None:
            info["names"] = sorted(
                set(info["names"]) | {n.id for n in ast.walk(header) if isinstance(n, ast.Name)}
            )
    for node in tree.body:
        if isinstance(node, ast.FunctionDef):
            functions.append({"name": node.name, "args": [a.arg for a in node.args.args], "cls": None})
        elif isinstance(node, ast.ClassDef):
            for m in node.body:
                lines[m.lineno]["setup"] = True  # runs once with the class, and isn't replayed
                if isinstance(m, ast.FunctionDef) and not m.name.startswith("__"):
                    functions.append({
                        "name": m.name,
                        "args": [a.arg for a in m.args.args if a.arg != "self"],
                        "cls": node.name,
                    })
    return {
        "lines": {str(k): v for k, v in sorted(lines.items())},
        "pointers": sorted(pointers),
        "uncalled": [f for f in functions if f["name"] not in called],
        "functions": len(functions),
    }


def trace_program(source, stdin=""):
    try:
        tree = ast.parse(source, FILENAME)
        code = compile(tree, FILENAME, "exec")
    except SyntaxError as e:
        return json.dumps({
            "ok": False,
            "error": {"type": type(e).__name__, "message": e.msg or "invalid syntax", "line": e.lineno or 1},
        })
    except (ValueError, RecursionError, MemoryError) as e:
        return json.dumps({
            "ok": False,
            "error": {"type": type(e).__name__, "message": str(e) or "This code can't be read.", "line": 1},
        })

    preload(source)
    _seed()
    out = _Output()
    rec = _Recorder(out)
    pending = stdin.split("\n") if stdin else []

    def read_input(prompt=""):
        out.write(str(prompt))
        if not pending:
            raise EOFError("the program asked for input, but there are no input lines left")
        line = pending.pop(0)
        out.write(line + "\n")
        return line

    scope = {"__name__": "__main__", "__builtins__": builtins}
    real_input, real_out, real_err = builtins.input, sys.stdout, sys.stderr
    old_limit, set_limit = sys.getrecursionlimit(), sys.setrecursionlimit
    builtins.input, sys.stdout, sys.stderr = read_input, out, out
    error = None
    try:
        set_limit(MAX_DEPTH)
        sys.setrecursionlimit = lambda n: None
        sys.settrace(rec.trace)
        exec(code, scope)
    except _Stop:
        pass
    except SystemExit:
        pass
    except BaseException as e:
        line = None
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == FILENAME:
                line = tb.tb_lineno
            tb = tb.tb_next
        error = {"type": type(e).__name__, "message": _clip(str(e)), "line": line or 1}
        if rec.error_step is not None and rec.error_exc is e and not rec.truncated:
            rec.steps.append(rec.error_step)
    finally:
        sys.settrace(None)
        sys.setrecursionlimit = set_limit
        set_limit(old_limit)
        builtins.input, sys.stdout, sys.stderr = real_input, real_out, real_err

    if error is None and not rec.truncated and rec.steps:
        heap = {}
        shown = []
        for name, v in scope.items():
            if name.startswith("__") or _hidden(v):
                continue
            shown.append([name, rec.value(v, heap)])
        last = rec.steps[-1]
        rec.steps.append({
            "ev": "end",
            "line": last["line"] if len(last["frames"]) == 1 else last["frames"][0]["line"],
            "frames": [{"id": rec.steps[0]["frames"][0]["id"], "fn": "", "line": last["line"], "vars": shown}],
            "heap": {str(k): v for k, v in heap.items() if v is not None},
            "out": len(out.text),
        })

    return json.dumps({
        "ok": True,
        "steps": rec.steps,
        "pool": rec.pool,
        "output": out.text,
        "error": error,
        "truncated": rec.truncated,
        **_describe(tree, source),
    })
