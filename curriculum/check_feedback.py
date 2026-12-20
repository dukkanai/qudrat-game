"""Audit the exported Arabic feedback independently of the authoring helpers.

Run python3 -B curriculum/check_feedback.py. This validates the statements
against the rendered numbers and the blind answer sheet, not by regenerating
the same prose. It cannot certify free-form language or device pronunciation.
"""
from collections import Counter
import json
from math import isclose, sqrt
from operator import add, sub, mul, truediv, pow
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
NUM = r"(?:سالب )?\d+(?:٫\d+)?"
OPS = {"زائد": add, "ناقص": sub, "ضرب": mul, "مقسومًا على": truediv,
       "مرفوعًا للأس": pow}
NAMES = {"زائد": "الجمع", "ناقص": "الطرح", "ضرب": "الضرب",
         "مقسومًا على": "القسمة", "مرفوعًا للأس": "رفع العدد إلى قوة"}
UNARY = {"مربع العدد": lambda x: x*x, "مكعب العدد": lambda x: x**3,
         "الجذر التربيعي للعدد": sqrt, "الجذر التكعيبي للعدد": lambda x: x**(1/3),
         "القيمة المطلقة للعدد": abs}


def num(token):
    return float(token.replace("سالب ", "-").replace("٫", "."))


def equal(a, b):
    return isclose(a, b, rel_tol=1e-12, abs_tol=1e-7)


def check(test, note):
    if not test:
        raise ValueError(note)


def parse(text):
    """Read the Arabic arithmetic as a value and optional top-level operation."""
    rest = text.strip()

    def take(prefix):
        nonlocal rest
        if rest == prefix or rest.startswith(prefix + " "):
            rest = rest[len(prefix):].lstrip()
            return True
        return False

    def atom():
        if take("بين قوسين"):
            x = expression()[0]
            check(take("نهاية القوسين"), text)
            return x
        for word, f in UNARY.items():
            if take(word):
                return f(atom())
        value = re.match(NUM, rest)
        check(value and take(value[0]), text)
        return num(value[0])

    def expression():
        left = atom()
        for op, f in OPS.items():
            if take(op):
                right = atom()
                return f(left, right), op, left, right
        return left, None, None, None

    value = expression()
    if rest and value[1] == "مرفوعًا للأس":
        for op, f in OPS.items():
            if op != "مرفوعًا للأس" and take(op):
                right = atom()
                value = (f(value[0], right), op, value[0], right)
                break
    if value[1] is None:
        for prefix, n in (("مربع العدد ", 2), ("مكعب العدد ", 3)):
            if text.startswith(prefix):
                value = (value[0], "مرفوعًا للأس", parse(text[len(prefix):])[0], n)
    check(not rest, text)
    return value


def calculations(text):
    items = re.findall(r"نحسب ([^.]+?) فنحصل على (" + NUM + ")", text)
    results = []
    for expression, actual in items:
        # A sentence may start with a rationale containing the same verb.
        statement = expression.split("نحسب ")[-1]
        calculation = parse(statement)
        check(equal(calculation[0], num(actual)), statement)
        results.append((statement, calculation))
    return results


def wrong(text, chosen, correct, steps):
    prefix = re.match(NUM + " ", text)
    check(prefix and equal(num(prefix[0]), chosen), text)
    statement = text[prefix.end():]
    answer, op, left, right = steps[-1][1]
    if statement.startswith("ينتج من "):
        expr, reason = statement.removeprefix("ينتج من ").split(". هنا نحتاج إلى ")
        value, alt, x, y = parse(expr)
        check(equal(value, chosen) and alt != op and reason.startswith(NAMES[op]), text)
        check((equal(left, x) and equal(right, y)) or
              (equal(left, y) and equal(right, x)), text)
    elif statement.startswith("نتيجة خطوة سابقة"):
        expr = statement.split("وهي ")[1].split(".")[0]
        check(any(e == expr and equal(c[0], chosen) for e, c in steps[:-1]), text)
    elif statement.startswith("مربعه "):
        square, expected = map(num, re.findall(NUM, statement))
        check(equal(square, chosen**2) and equal(expected, correct**2), text)
    elif statement.startswith(("أكبر من ", "أصغر من ")):
        check((chosen > correct) == statement.startswith("أكبر"), text)
        check(calculations(statement) == steps[-1:], text)
    elif statement.startswith(("يتجاوز حاصل", "لا يبلغ حاصل")):
        x, y, *_, result = map(num, re.findall(NUM, statement))
        check(op == "ضرب" and equal(x, left) and equal(y, right) and
              equal(x*y, result) and (chosen > answer) == statement.startswith("يتجاوز"), text)
    else:
        forms = {"لا يصح خارجًا": ("مقسومًا على", mul),
                 "عند قسمته": ("ضرب", truediv),
                 "إذا طرحنا": ("زائد", sub),
                 "إذا أعدنا": ("ناقص", add)}
        matches = [rule for word, rule in forms.items() if statement.startswith(word)]
        check(len(matches) == 1, text)
        kind, inverse = matches[0]
        operand, result, expected = map(num, re.findall(NUM, statement))
        check(kind == op and equal(operand, right) and equal(expected, left) and
              equal(inverse(chosen, operand), result) and not equal(expected, result), text)


def verify(q, teaching, expected):
    instructions = teaching["hint"]
    steps = calculations(teaching["worked"])
    check(steps and equal(steps[-1][1][0], expected), "worked")
    check(calculations(instructions) == steps[:-1], "intermediates")
    check(instructions.endswith(steps[-1][0]+'.'), "last instruction")
    check(not any(equal(num(x), expected) for x in re.findall(NUM, instructions)), "number leak")
    choices = q["choices"]
    check(len(choices) == len(set(q["explanations"])) == len(q["explanations"]) == 4, "arity")
    check(len({c.endswith("٪") for c in choices}) == 1, "units")
    values = [num(c.removesuffix("٪")) for c in choices]
    check(len(set(values)) == 4 and values.count(expected) == 1, "unique answer")
    for i, (chosen, text) in enumerate(zip(values, q["explanations"])):
        if chosen == expected:
            check(q["answer"] == i and calculations(text) == steps[-1:], text)
        else:
            wrong(text, chosen, expected, steps)
    return len(steps)


def main():
    def read(name):
        return json.loads((ROOT / name).read_text())
    bank = read("bank.json")[30:600]
    teaching = read("coaching.json")
    independent = read("curriculum/independent.json")
    answers = read("curriculum/patterns/answers.json")
    counts = Counter()
    calculations_count = 0
    failed = []
    for q in bank:
        lesson = str(q["lesson"])
        if q["id"] in answers:
            expected=answers.pop(q["id"])
        else:
            expected = independent[lesson][counts[lesson]]
            counts[lesson] += 1
        try:
            calculations_count += verify(q, teaching[q["id"]], expected)
        except (ValueError, KeyError, IndexError, TypeError, ArithmeticError) as error:
            failed.append((q["id"], str(error)))
    for key, error in failed:
        print(key, error)
    check(not answers,"missing additions")
    check(counts == Counter({k:len(v) for k,v in independent.items()}), "coverage")
    check(not failed, f"{len(failed)} feedback failures")
    print(f"{len(bank)} answers, {len(bank)*3} distractors, {calculations_count} worked calculations")


if __name__ == "__main__":
    main()
