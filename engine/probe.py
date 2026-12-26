"""Experiments on a function the program calls: odd inputs, and bigger and bigger ones.

Both start from the arguments the program really used, so the function gets the kind of
value it expects. Uses FILENAME, _clip, _is_plain and _Output from tracer.py.
"""
import copy
import time
import types

BREAK_LINES = 20000
GROW_LINES = 60000
GROW_SECONDS = 4


class _TooLong(BaseException):
    pass


def _quietly(run):
    """Runs without letting the program print to, or read from, the real console."""
    out = _Output()
    saved = builtins.input, sys.stdout, sys.stderr
    builtins.input = lambda prompt="": ""
    sys.stdout = sys.stderr = out
    try:
        return run()
    finally:
        sys.settrace(None)
        builtins.input, sys.stdout, sys.stderr = saved


def _count(fn, args, limit):
    """Calls fn and counts the lines it runs. Stops it past the limit."""
    lines = [0]

    def hook(frame, event, arg):
        if frame.f_code.co_filename != FILENAME:
            return None
        if event == "line":
            lines[0] += 1
            if lines[0] > limit:
                raise _TooLong()
        return hook

    sys.settrace(hook)
    try:
        result = fn(*args)
    finally:
        sys.settrace(None)
    return result, lines[0]


def _find_calls(source, stdin):
    """Runs the program once and keeps the first arguments given to each function."""
    code = compile(source, FILENAME, "exec")
    scope = {"__name__": "__main__", "__builtins__": builtins}
    pending = stdin.split("\n") if stdin else []
    found = {}
    lines = [0]

    def hook(frame, event, arg):
        c = frame.f_code
        if c.co_filename != FILENAME:
            return None
        if event == "line":
            lines[0] += 1
            if lines[0] > BREAK_LINES:
                raise _TooLong()
        elif (
            event == "call"
            and c.co_flags & CO_OPTIMIZED
            and not c.co_flags & 0x0C  # no *args or **kwargs
            and not c.co_kwonlyargcount
            and not c.co_name.startswith(("<", "__"))
            and c.co_argcount
            and c not in found
        ):
            try:
                args = [copy.deepcopy(frame.f_locals[a]) for a in c.co_varnames[: c.co_argcount]]
            except Exception:
                return hook
            found[c] = args
        return hook

    def run():
        builtins.input = lambda prompt="": pending.pop(0) if pending else ""
        sys.settrace(hook)
        try:
            exec(code, scope)
        except (Exception, SystemExit, _TooLong):
            pass

    _quietly(run)

    calls = []
    for c, args in found.items():
        fn = scope.get(c.co_name)
        if isinstance(fn, types.FunctionType) and fn.__code__ is c:
            calls.append({"fn": fn, "name": c.co_name, "args": args, "self": 0, "params": list(c.co_varnames[: c.co_argcount])})
            continue
        method = getattr(type(args[0]), c.co_name, None)
        if isinstance(method, types.FunctionType) and method.__code__ is c:
            calls.append({"fn": method, "name": c.co_name, "args": args, "self": 1, "params": list(c.co_varnames[: c.co_argcount])})
    return calls


def _is_number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _odd_values(v):
    """Inputs worth trying in place of v, each with a plain description."""
    if isinstance(v, bool):
        return [(str(not v), not v)]
    if isinstance(v, int):
        return [("zero", 0), ("one", 1), ("a negative number", -abs(v) or -1), ("a much bigger number", abs(v) * 100 + 7)]
    if isinstance(v, float):
        return [("zero", 0.0), ("a negative number", -abs(v) or -1.0)]
    if isinstance(v, str):
        return [
            ("empty text", ""),
            ("one letter", v[:1] or "a"),
            ("only spaces", "   "),
            ("capital letters", v.upper() if v.upper() != v else v.lower()),
            ("the text twice", v + v),
            ("text with an emoji", v + " \U0001f600"),
        ]
    if isinstance(v, (list, tuple)):
        kind = type(v)
        items = list(v)
        out = [("an empty " + kind.__name__, kind()), ("just one item", kind(items[:1]))] if items else []
        if len(items) > 1:
            out += [
                ("the same items backwards", kind(items[::-1])),
                ("every item the same", kind(items[:1] * len(items))),
                ("every item twice", kind(items + items)),
            ]
        if items and all(_is_number(x) for x in items):
            out += [("negative numbers", kind([-abs(x) - 1 for x in items])), ("all zeros", kind([0] * len(items)))]
        return out
    if isinstance(v, dict) and v:
        first = next(iter(v))
        return [("an empty dictionary", {}), ("just one entry", {first: v[first]})]
    if isinstance(v, set) and v:
        return [("an empty set", set())]
    return []


def _shown(v):
    try:
        text = repr(v)
    except Exception:
        return type(v).__name__
    return _clip(type(v).__name__ + " object" if " object at 0x" in text else text, 90)


def _literal(v):
    try:
        return ast.literal_eval(repr(v)) == v
    except Exception:
        return False


def _definitions(source):
    """The program without its top-level calls, so one call can be replayed alone."""
    rows = source.split("\n")
    keep = []
    for node in ast.parse(source).body:
        fixed = isinstance(node, ast.Assign) and _is_plain(node.value)
        if fixed or isinstance(node, (ast.Import, ast.ImportFrom, ast.FunctionDef, ast.ClassDef)):
            start = min([node.lineno] + [d.lineno for d in getattr(node, "decorator_list", [])])
            keep.append("\n".join(rows[start - 1 : node.end_lineno]))
    return "\n\n".join(keep)


def _attempt(call, args, what, definitions):
    before = [copy.deepcopy(a) for a in args]
    shown = ", ".join(_shown(a) for a in args[call["self"] :])
    owner = type(args[0]).__name__ + "()." if call["self"] else ""
    text = owner + call["name"] + "(" + shown + ")"
    out = {"what": what, "call": text, "result": None, "error": None, "endless": False, "changed": [], "replay": None}
    fresh = [copy.deepcopy(a) for a in args]
    try:
        result, _ = _count(call["fn"], fresh, BREAK_LINES)
        out["result"] = _shown(result)
    except _TooLong:
        out["endless"] = True
    except (Exception, SystemExit) as e:
        line = 1
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == FILENAME:
                line = tb.tb_lineno
            tb = tb.tb_next
        out["error"] = {"type": type(e).__name__, "message": _clip(str(e)), "line": line}
    for name, a, b in list(zip(call["params"], before, fresh))[call["self"] :]:
        try:
            if a != b:
                out["changed"].append(name)
        except Exception:
            pass
    plain_self = not call["self"] or not vars(args[0])
    if plain_self and all(_literal(a) for a in args[call["self"] :]):
        whole = owner + call["name"] + "(" + ", ".join(repr(a) for a in args[call["self"] :]) + ")"
        if len(whole) < 400:
            out["replay"] = definitions + "\n\nprint(" + whole + ")\n"
    return out


NO_FUNCTION = "This needs a function that your code calls with a list, some text or a number."


def break_program(source, stdin=""):
    try:
        calls = _find_calls(source, stdin)
    except SyntaxError as e:
        return json.dumps({"ok": False, "why": "Line %s can't be read: %s." % (e.lineno, e.msg)})
    for call in calls:
        cases = []
        for i in range(call["self"], len(call["args"])):
            name = call["params"][i]
            many = len(call["args"]) - call["self"] > 1
            for what, value in _odd_values(call["args"][i]):
                if type(value) is type(call["args"][i]) and value == call["args"][i]:
                    continue
                args = list(call["args"])
                args[i] = value
                cases.append((name + ": " + what if many else what[0].upper() + what[1:], args))
        if not cases:
            continue
        definitions = _definitions(source)

        def run():
            usual = _attempt(call, call["args"], "What your code used", definitions)
            return usual, [_attempt(call, args, what, definitions) for what, args in cases[:24]]

        usual, tries = _quietly(run)
        return json.dumps({"ok": True, "name": call["name"], "usual": usual, "tries": tries})
    return json.dumps({"ok": False, "why": NO_FUNCTION})


def _list_of(v, n, pattern):
    if v and all(_is_number(x) for x in v):
        # Values far from the originals, so a search has to look all the way through.
        items = [100000 + (i * 7919) % (n * 10 + 7) for i in range(n)]
    elif v and all(isinstance(x, str) for x in v):
        items = ["item%05d" % ((i * 7919) % (n * 10 + 7)) for i in range(n)]
    else:
        return [copy.deepcopy(v[i % len(v)]) for i in range(n)] if v else [0] * n
    if pattern == "sorted":
        items.sort()
    elif pattern == "backwards":
        items.sort(reverse=True)
    elif pattern == "same":
        items = items[:1] * n
    return items


def _sized(call, n, pattern):
    """The call's arguments, with every list and text n long. A number that matches a list's length grows too."""
    lengths = {len(v) for v in call["args"] if isinstance(v, (list, tuple, str)) and len(v)}
    args = []
    for i, v in enumerate(call["args"]):
        if i >= call["self"] and isinstance(v, int) and not isinstance(v, bool) and v in lengths:
            args.append(n)
        elif isinstance(v, (list, tuple)) and not v:
            args.append(copy.deepcopy(v))
        elif isinstance(v, (list, tuple)):
            args.append(type(v)(_list_of(list(v), n, pattern)))
        elif isinstance(v, str):
            letters = "abcdefghijklmnopqrstuvwxyz"
            args.append(
                "a" * n if pattern == "same"
                else "".join((v or "a")[i % len(v or "a")] for i in range(n)) if pattern == "sorted"
                else "".join(letters[(i * 7) % 26] for i in range(n))
            )
        else:
            args.append(copy.deepcopy(v))
    return args


def _is_sorted(v):
    try:
        return len(v) > 2 and all(a <= b for a, b in zip(v, v[1:]))
    except TypeError:
        return False


def grow_program(source, stdin=""):
    try:
        calls = _find_calls(source, stdin)
    except SyntaxError as e:
        return json.dumps({"ok": False, "why": "Line %s can't be read: %s." % (e.lineno, e.msg)})
    stop_at = time.perf_counter() + GROW_SECONDS

    def worst(call, build, sizes):
        """Most lines run at each size, over a few arrangements of the input."""
        points = []
        for n in sizes:
            best = None
            for args in build(n):
                if time.perf_counter() > stop_at:
                    return points
                try:
                    _, lines = _count(call["fn"], args, GROW_LINES)
                except _TooLong:
                    return points
                except (Exception, SystemExit):
                    continue
                best = lines if best is None else max(best, lines)
            if best is None:
                return points
            points.append({"n": n, "steps": best})
        return points

    doubling = [4, 8, 16, 32, 64, 128, 256, 512]
    for call in calls:
        real = call["args"][call["self"] :]
        unit = None
        points = []
        if any(isinstance(v, (list, tuple)) for v in real) or any(isinstance(v, str) for v in real):
            lists = [v for v in real if isinstance(v, (list, tuple))]
            unit = "items" if lists else "letters"
            # Binary search on a shuffled list would be an unfair test.
            keep_sorted = bool(lists) and all(_is_sorted(v) for v in lists)
            patterns = ["sorted", "same"] if keep_sorted else ["mixed", "sorted", "backwards", "same"]
            build = lambda n: [_sized(call, n, p) for p in patterns]
            points = _quietly(lambda: worst(call, build, doubling))
            if len(points) < 5:
                # Very steep code runs out of room quickly, so measure closer together.
                points = _quietly(lambda: worst(call, build, range(2, 25, 2))) or points
        elif any(isinstance(v, int) and not isinstance(v, bool) and v >= 0 for v in real):
            unit = "number"
            spots = [i for i, v in enumerate(call["args"]) if i >= call["self"] and isinstance(v, int) and not isinstance(v, bool)]

            def with_number(n):
                for i in spots:
                    args = [copy.deepcopy(a) for a in call["args"]]
                    args[i] = n
                    yield args

            points = _quietly(lambda: worst(call, with_number, range(2, 27, 2)))
            if points and points[-1]["n"] == 26 and points[-1]["steps"] < 4000:
                points = _quietly(lambda: worst(call, with_number, doubling)) or points
        if len(points) >= 4:
            return json.dumps({"ok": True, "name": call["name"], "unit": unit, "points": points})
    return json.dumps({"ok": False, "why": NO_FUNCTION if not calls else "None of these functions could be run with bigger inputs."})
