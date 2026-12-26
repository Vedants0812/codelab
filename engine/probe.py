"""Experiments on a function the program calls: odd inputs, bigger and bigger ones, and a
second version of the same function.

All start from the arguments the program really used, so the function gets the kind of
value it expects. Uses FILENAME, MAX_DEPTH, _clip, _is_plain, _seed, preload and _Output from tracer.py.
"""
import copy
import itertools
import math
import time
import types

BREAK_LINES = 20000
GROW_LINES = 60000
GROW_SECONDS = 4
COMPARE_SECONDS = 3


class _TooLong(BaseException):
    pass


# One built-in can hide a whole loop, so sum(xs) has to count as len(xs) steps, not one line.
# For measuring, the program's calls to these are rewritten to go through _weighed_call.
_work = [0]
READS_ALL = {"sum", "min", "max", "any", "all", "list", "tuple", "set", "frozenset", "dict", "sorted"}
READS_SELF = {
    "sort", "index", "count", "reverse", "copy", "remove", "insert", "pop", "split", "replace", "find", "rfind",
    "rindex", "upper", "lower", "title", "strip", "lstrip", "rstrip", "isalpha", "isalnum", "isdigit", "splitlines",
}
READS_OTHER = {
    "extend", "join", "update", "union", "intersection", "difference", "symmetric_difference",
    "issubset", "issuperset",
}


def _size(x):
    return len(x) if isinstance(x, (list, tuple, str, bytes, dict, set, frozenset, range, collections.deque)) else 0


def _sorting(n):
    return n * max(math.ceil(math.log2(n)), 1) if n > 1 else n


def _ticking(items):
    for x in items:
        _work[0] += 1
        yield x


def _weighed_call(fn, *args, **named):
    name = getattr(fn, "__name__", "")
    if name in READS_ALL and fn is getattr(builtins, name) and len(args) == 1:
        if hasattr(args[0], "__next__"):
            args = (_ticking(args[0]),)
        n = _size(args[0])
        _work[0] += _sorting(n) if name == "sorted" else n
        result = fn(*args, **named)
        if name == "sorted" and not n:
            _work[0] += _sorting(len(result))
        return result
    owner = getattr(fn, "__self__", None)
    if isinstance(owner, (list, str, bytes, dict, set, collections.deque)):
        n = _size(owner)
        if name == "sort":
            _work[0] += _sorting(n)
        elif name == "pop":
            # Taking the first item moves all the others along. Taking the last moves none.
            at = args[0] if args and isinstance(owner, list) and isinstance(args[0], int) else -1
            _work[0] += max(n - 1 - at, 0) if at >= 0 else -at - 1
        elif name in READS_SELF:
            _work[0] += n
        elif args and hasattr(args[0], "__next__"):
            args = (_ticking(args[0]),) + args[1:]
        else:
            _work[0] += sum(_size(a) for a in args)
    return fn(*args, **named)


def _weighed_in(item, group):
    if isinstance(group, (list, tuple, str, collections.deque)):
        _work[0] += len(group)
    return item in group


def _weighed_cut(items, part):
    result = items[part]
    _work[0] += _size(result)
    return result


class _Weigh(ast.NodeTransformer):
    """Sends hidden loops through the functions above. What the program does stays the same."""

    def visit_Call(self, node):
        self.generic_visit(node)
        f = node.func
        known = (isinstance(f, ast.Name) and f.id in READS_ALL) or (
            isinstance(f, ast.Attribute) and f.attr in READS_SELF | READS_OTHER
        )
        return self.call("_weighed_call", node, [f] + node.args, node.keywords) if known else node

    def visit_Compare(self, node):
        self.generic_visit(node)
        if len(node.ops) != 1 or not isinstance(node.ops[0], (ast.In, ast.NotIn)):
            return node
        found = self.call("_weighed_in", node, [node.left, node.comparators[0]])
        return found if isinstance(node.ops[0], ast.In) else ast.copy_location(ast.UnaryOp(ast.Not(), found), node)

    def visit_Subscript(self, node):
        self.generic_visit(node)
        if not isinstance(node.ctx, ast.Load) or not isinstance(node.slice, ast.Slice):
            return node
        ends = [e or ast.Constant(None) for e in (node.slice.lower, node.slice.upper, node.slice.step)]
        return self.call("_weighed_cut", node, [node.value, self.call("_weighed_slice", node, ends)])

    @staticmethod
    def call(name, node, args, keywords=()):
        return ast.copy_location(ast.Call(ast.Name(name, ast.Load()), args, list(keywords)), node)


WEIGHTS = {"_weighed_call": _weighed_call, "_weighed_in": _weighed_in, "_weighed_cut": _weighed_cut, "_weighed_slice": slice}


def _quietly(run):
    """Runs without letting the program print to, or read from, the real console."""
    out = _Output()
    saved = builtins.input, sys.stdout, sys.stderr
    old_limit, set_limit = sys.getrecursionlimit(), sys.setrecursionlimit
    set_limit(MAX_DEPTH)
    sys.setrecursionlimit = lambda n: None
    builtins.input = lambda prompt="": ""
    sys.stdout = sys.stderr = out
    try:
        return run()
    finally:
        sys.settrace(None)
        sys.setrecursionlimit = set_limit
        set_limit(old_limit)
        builtins.input, sys.stdout, sys.stderr = saved


def _count(fn, args, limit):
    """Calls fn and counts the lines it runs, plus any weighed work. Stops it past the limit."""
    lines = [0]
    _work[0] = 0
    if hasattr(fn, "cache_clear"):
        fn.cache_clear()  # or a second call would look like no work at all
    _seed()

    def hook(frame, event, arg):
        if frame.f_code.co_filename != FILENAME:
            return None
        if event == "line":
            lines[0] += 1
            if lines[0] + _work[0] > limit:
                raise _TooLong()
        return hook

    sys.settrace(hook)
    try:
        result = fn(*args)
        if isinstance(result, types.GeneratorType):
            result = list(itertools.islice(result, 1000))
    finally:
        sys.settrace(None)
    return result, lines[0] + _work[0]


def _inner(fn):
    """The function itself, underneath a wrapper such as functools.lru_cache."""
    fn = getattr(fn, "__wrapped__", fn)
    return fn if isinstance(fn, types.FunctionType) and fn.__code__.co_filename == FILENAME else None


def _find_calls(source, stdin, weigh=False):
    """Runs the program once. Returns the first arguments given to each function, and its names."""
    tree = ast.parse(source, FILENAME)
    code = compile(ast.fix_missing_locations(_Weigh().visit(tree)) if weigh else tree, FILENAME, "exec")
    preload(source)
    scope = {"__name__": "__main__", "__builtins__": builtins, **(WEIGHTS if weigh else {})}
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
        if _inner(fn) and _inner(fn).__code__ is c:
            calls.append({"fn": fn, "name": c.co_name, "args": args, "self": 0, "params": list(c.co_varnames[: c.co_argcount])})
            continue
        method = getattr(type(args[0]), c.co_name, None)
        if _inner(method) and _inner(method).__code__ is c:
            calls.append({"fn": method, "name": c.co_name, "args": args, "self": 1, "params": list(c.co_varnames[: c.co_argcount])})
    return calls, scope


def _is_number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _items(v):
    """The values in a list, tuple or flat numpy array, and a way to build another. None for anything else."""
    if isinstance(v, (list, tuple)) and type(v) in (list, tuple):
        return list(v), type(v), type(v).__name__
    if type(v).__name__ == "ndarray" and v.ndim == 1:
        numpy = sys.modules["numpy"]
        return v.tolist(), lambda xs: numpy.array(list(xs), dtype=v.dtype if v.dtype.kind in "iufb" else None), "array"
    return None


def _odd_values(v):
    """Inputs worth trying in place of v, each with a plain description."""
    if isinstance(v, bool):
        return [(str(not v), not v)]
    if isinstance(v, int):
        # Big enough to notice slow code, but small enough that a correct loop or recursion finishes.
        big = min(abs(v) * 100 + 7, 250) if abs(v) < 100 else abs(v) * 2 + 7
        return [("zero", 0), ("one", 1), ("a negative number", -abs(v) or -1), ("a much bigger number", big)]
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
    if _items(v):
        items, kind, name = _items(v)
        out = [("an empty " + name, kind([])), ("just one item", kind(items[:1]))] if items else []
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
    return _clip(type(v).__name__ + " object" if " object at 0x" in text else " ".join(text.split()), 90)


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


def _outcome(call, args):
    """What one call does: what it returns or raises, what it prints, and what it does to its inputs."""
    after = [copy.deepcopy(a) for a in args]
    got = {"result": None, "error": None, "endless": False, "after": after}
    out = _Output()
    saved = sys.stdout
    sys.stdout = out
    try:
        got["result"], _ = _count(call["fn"], after, BREAK_LINES)
    except _TooLong:
        got["endless"] = True
    except (Exception, SystemExit) as e:
        line = 1
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == FILENAME:
                line = tb.tb_lineno
            tb = tb.tb_next
        got["error"] = {"type": type(e).__name__, "message": _clip(str(e)), "line": line}
    finally:
        sys.stdout = saved
    got["printed"] = out.text
    return got


def _attempt(call, args, what, definitions, got=None):
    """One call and its outcome, written out for the page."""
    got = got or _outcome(call, args)
    shown = ", ".join(_shown(a) for a in args[call["self"] :])
    owner = type(args[0]).__name__ + "()." if call["self"] else ""
    quiet = got["error"] or got["endless"]
    out = {
        "what": what,
        "call": owner + call["name"] + "(" + shown + ")",
        "result": None if quiet else _shown(got["result"]),
        "printed": _clip(got["printed"].rstrip("\n").replace("\n", " / "), 90),
        "error": got["error"],
        "endless": got["endless"],
        "changed": [
            name
            for name, a, b in list(zip(call["params"], args, got["after"]))[call["self"] :]
            if not _same(a, b)
        ],
        "replay": None,
    }
    plain_self = not call["self"] or not vars(args[0])
    if plain_self and all(_literal(a) for a in args[call["self"] :]):
        whole = owner + call["name"] + "(" + ", ".join(repr(a) for a in args[call["self"] :]) + ")"
        if len(whole) < 400:
            out["replay"] = definitions + "\n\nprint(" + whole + ")\n"
    return out


def _same(a, b, seen=None):
    """Whether two values are the same answer. Objects match if their classes share a name and their fields match."""
    seen = seen or set()
    if a is b or (id(a), id(b)) in seen:
        return True
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, float) or isinstance(b, float):
        if not (_is_number(a) and _is_number(b)):
            return False
        return a == b or (a != a and b != b) or math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-12)
    seen = seen | {(id(a), id(b))}
    try:
        if type(a).__name__ == type(b).__name__ == "ndarray":
            return a.shape == b.shape and _same(a.tolist(), b.tolist(), seen)
        if type(a).__name__ == type(b).__name__ and type(a).__module__.split(".")[0] == "pandas":
            return bool(a.equals(b))
        if type(a) is type(b) and isinstance(a, (list, tuple)):
            return len(a) == len(b) and all(_same(x, y, seen) for x, y in zip(a, b))
        if isinstance(a, dict) and isinstance(b, dict):
            return a.keys() == b.keys() and all(_same(a[k], b[k], seen) for k in a)
        if type(a).__name__ == type(b).__name__ and type(a).__module__ == "__main__" and hasattr(a, "__dict__"):
            return _same(vars(a), vars(b), seen)
        return type(a) is type(b) and bool(a == b)
    except RecursionError:
        return False
    except Exception:
        return _shown(a) == _shown(b)


NO_FUNCTION = "This needs a function that your code calls with a list, some text or a number."


def _odd_cases(call):
    """The program's own arguments with one of them swapped for something awkward."""
    cases = []
    many = len(call["args"]) - call["self"] > 1
    for i in range(call["self"], len(call["args"])):
        for what, value in _odd_values(call["args"][i]):
            if _same(value, call["args"][i]):
                continue
            args = list(call["args"])
            args[i] = value
            cases.append((call["params"][i] + ": " + what if many else what[0].upper() + what[1:], args))
    return cases


def break_program(source, stdin=""):
    try:
        calls, _ = _find_calls(source, stdin)
    except SyntaxError as e:
        return json.dumps({"ok": False, "why": "Line %s can't be read: %s." % (e.lineno, e.msg)})
    for call in calls:
        cases = _odd_cases(call)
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
    lengths = {len(v) for v in call["args"] if (_items(v) or isinstance(v, str)) and len(v)}
    args = []
    for i, v in enumerate(call["args"]):
        if i >= call["self"] and isinstance(v, int) and not isinstance(v, bool) and v in lengths:
            args.append(n)
        elif _items(v) and len(v):
            items, kind, _ = _items(v)
            args.append(kind(_list_of(items, n, pattern)))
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


def _measure(call, stop_at):
    """Steps taken at growing sizes, as (unit, points). The call must come from weighed code."""

    def worst(build, sizes):
        """Most steps taken at each size, over a few arrangements of the input."""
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
    real = call["args"][call["self"] :]
    lists = [v for v in real if _items(v)]
    if lists or any(isinstance(v, str) for v in real):
        # Binary search on a shuffled list would be an unfair test.
        keep_sorted = bool(lists) and all(_is_sorted(v) for v in lists)
        patterns = ["sorted", "same"] if keep_sorted else ["mixed", "sorted", "backwards", "same"]
        build = lambda n: [_sized(call, n, p) for p in patterns]
        points = _quietly(lambda: worst(build, doubling))
        if len(points) < 5:
            # Very steep code runs out of room quickly, so measure closer together.
            points = _quietly(lambda: worst(build, range(2, 25, 2))) or points
        return "items" if lists else "letters", points
    if any(isinstance(v, int) and not isinstance(v, bool) and v >= 0 for v in real):
        spots = [i for i, v in enumerate(call["args"]) if i >= call["self"] and isinstance(v, int) and not isinstance(v, bool)]

        def with_number(n):
            for i in spots:
                args = [copy.deepcopy(a) for a in call["args"]]
                args[i] = n
                yield args

        points = _quietly(lambda: worst(with_number, range(2, 27, 2)))
        if points and points[-1]["n"] == 26 and points[-1]["steps"] < 4000:
            points = _quietly(lambda: worst(with_number, doubling)) or points
        return "number", points
    return None, []


def grow_program(source, stdin=""):
    try:
        calls, _ = _find_calls(source, stdin, weigh=True)
    except SyntaxError as e:
        return json.dumps({"ok": False, "why": "Line %s can't be read: %s." % (e.lineno, e.msg)})
    stop_at = time.perf_counter() + GROW_SECONDS
    for call in calls:
        unit, points = _measure(call, stop_at)
        if len(points) >= 4:
            return json.dumps({"ok": True, "name": call["name"], "unit": unit, "points": points})
    return json.dumps({"ok": False, "why": NO_FUNCTION if not calls else "None of these functions could be run with bigger inputs."})


def _twin(call, calls, scope):
    """The other program's version of the same call, or None."""
    count = len(call["args"])

    def takes(fn):
        inner = _inner(fn)
        if not inner:
            return False
        most = inner.__code__.co_argcount
        return most - len(inner.__defaults__ or ()) <= count <= most

    if call["self"]:
        mine = call["args"][0]
        cls = scope.get(type(mine).__name__)
        fn = getattr(cls, call["name"], None)
        if not isinstance(cls, type) or not takes(fn):
            return None
        it = cls.__new__(cls)
        it.__dict__.update(copy.deepcopy(vars(mine)))
        return {**call, "fn": fn, "args": [it] + call["args"][1:]}
    # The same name is best, then whatever that program calls first, then anything that fits.
    options = [scope.get(call["name"])] + [c["fn"] for c in calls if not c["self"]] + list(scope.values())
    fn = next((f for f in options if takes(f)), None)
    return {**call, "fn": fn, "name": _inner(fn).__name__} if fn else None


def _random_cases(call, many):
    """Small random inputs of the same kind as the real ones. The same ones every time."""
    dice = random.Random(7)
    real = call["args"]
    lengths = {len(v) for v in real if (_items(v) or isinstance(v, str)) and len(v)}
    for _ in range(many):
        args = list(real)
        size = dice.randint(1, 7)
        numbers = []
        for i, v in enumerate(real):
            if i < call["self"] or not (_items(v) or isinstance(v, str)) or not len(v):
                continue
            if isinstance(v, str):
                args[i] = "".join(dice.choice(v) for _ in range(size))
                continue
            items, kind, _ = _items(v)
            if all(isinstance(x, int) and not isinstance(x, bool) for x in items):
                low, high = min(items), max(items)
                picked = [dice.randint(low - 2, high + 2) for _ in range(size)]
                numbers = picked
            else:
                picked = [copy.deepcopy(dice.choice(items)) for _ in range(size)]
            args[i] = kind(sorted(picked) if _is_sorted(v) else picked)
        for i, v in enumerate(real):
            if i < call["self"] or not isinstance(v, int) or isinstance(v, bool):
                continue
            if v in lengths:
                args[i] = size
            elif numbers and dice.random() < 0.6:
                args[i] = dice.choice(numbers)
            else:
                args[i] = dice.randint(0, max(abs(v) + 4, 12))
        yield "A random input", args


def compare_programs(source, other, stdin=""):
    """Runs two versions of a function on the same inputs and reports where their answers differ."""
    found = []
    for name, text in (("your code", source), ("the other version", other)):
        try:
            found.append(_find_calls(text, stdin))
        except SyntaxError as e:
            return json.dumps({"ok": False, "why": "Line %s of %s can't be read: %s." % (e.lineno, name, e.msg)})
    (calls, _), (theirs, scope) = found
    stop_at = time.perf_counter() + COMPARE_SECONDS
    for call in calls:
        twin = _twin(call, theirs, scope)
        if not twin:
            continue
        cases = [("What your code used", call["args"])] + _odd_cases(call) + list(_random_cases(call, 40))
        texts = _definitions(source), _definitions(other)

        def run():
            tried, diffs, stuck, changes = set(), [], [], [False, False]
            for what, args in cases:
                key = repr(args[call["self"] :])
                if key in tried:
                    continue
                if time.perf_counter() > stop_at:
                    break
                tried.add(key)
                other_args = twin["args"][: call["self"]] + args[call["self"] :]
                a, b = _outcome(call, args), _outcome(twin, other_args)
                pair = {"mine": _attempt(call, args, what, texts[0], a), "theirs": _attempt(twin, other_args, what, texts[1], b)}
                if a["endless"] or b["endless"]:
                    stuck.append(pair)
                    continue
                for i, side in enumerate(("mine", "theirs")):
                    changes[i] = changes[i] or bool(pair[side]["changed"])
                if a["error"] or b["error"]:
                    same = bool(a["error"] and b["error"]) and a["error"]["type"] == b["error"]["type"]
                else:
                    # A function that returns nothing does its work by printing or changing its input.
                    after = a["result"] is not None or _same(a["after"][call["self"] :], b["after"][call["self"] :])
                    same = _same(a["result"], b["result"]) and a["printed"] == b["printed"] and after
                if not same:
                    diffs.append(pair)
            return len(tried), diffs, stuck, changes

        tried, diffs, stuck, changes = _quietly(run)
        diffs.sort(key=lambda d: len(d["mine"]["call"]))
        speed = None
        weighed = next((c for c in _find_calls(source, stdin, weigh=True)[0] if c["name"] == call["name"]), None)
        rival = weighed and _twin(weighed, *_find_calls(other, stdin, weigh=True))
        if rival:
            unit, mine = _measure(weighed, time.perf_counter() + 1.5)
            _, their = _measure(rival, time.perf_counter() + 1.5)
            if len(mine) >= 4 and len(their) >= 4:
                speed = {"unit": unit, "mine": mine, "theirs": their}
        return json.dumps({
            "ok": True, "name": call["name"], "other": twin["name"], "tried": tried,
            "different": len(diffs), "diffs": diffs[:5], "stuck": stuck[:3], "changes": changes, "speed": speed,
        })
    if not calls:
        return json.dumps({"ok": False, "why": NO_FUNCTION})
    n = len(calls[0]["args"]) - calls[0]["self"]
    return json.dumps({"ok": False, "why": "The other version needs a function like %s that takes %s value%s." % (calls[0]["name"], n, "" if n == 1 else "s")})
