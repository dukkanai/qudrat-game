"""Offline Arabic coaching. The preceding steps are shared, the last answer is withheld."""
import ast
import hashlib
import math
import operator
import re
from common import calc


def ar(text):
    return re.sub(r'(?<=\d)\.(?=\d)', '٫', str(text)).translate(
        str.maketrans('0123456789%', '٠١٢٣٤٥٦٧٨٩٪'))


def number(x):
    return ('سالب ' if x < -1e-8 else '') + f'{abs(x):.7f}'.rstrip('0').rstrip('.')


ops = {
    ast.Add: ('زائد', 'الجمع', operator.add),
    ast.Sub: ('ناقص', 'الطرح', operator.sub),
    ast.Mult: ('ضرب', 'الضرب', operator.mul),
    ast.Div: ('مقسومًا على', 'القسمة', operator.truediv),
    ast.Pow: ('مرفوعًا للأس', 'رفع العدد إلى قوة', operator.pow),
}


def spoken(node, text, inner=False):
    """Preserve grouping and unary scope, including a negative base."""
    if isinstance(node, ast.Constant):
        return ast.get_source_segment(text, node)
    if isinstance(node, ast.UnaryOp):
        return 'سالب ' + spoken(node.operand, text, True)
    if isinstance(node, ast.Call):
        name = {'sqrt':'الجذر التربيعي', 'abs':'القيمة المطلقة'}[node.func.id]
        return name + ' للعدد ' + spoken(node.args[0], text, True)
    a = spoken(node.left, text, True)
    b = spoken(node.right, text, True)
    if isinstance(node.op, ast.Pow):
        if b == '2':
            phrase = 'مربع العدد ' + a
        elif b == '3':
            phrase = 'مكعب العدد ' + a
        elif isinstance(node.right, ast.BinOp) and math.isclose(calc(ast.unparse(node.right)), 1/3):
            phrase = 'الجذر التكعيبي للعدد ' + a
        else:
            phrase = a + ' مرفوعًا للأس ' + b
    else:
        phrase = a + ' ' + ops[type(node.op)][0] + ' ' + b
    if inner:
        return 'بين قوسين ' + phrase + ' نهاية القوسين'
    return phrase


def operation(expr):
    return spoken(ast.parse(expr, mode='eval').body, expr)


def options(expr, correct, steps, unit, seed, goal, ceiling):
    """Distractors model a different operation, an unfinished step or a failed inverse check."""
    node = ast.parse(expr, mode='eval').body
    choices = {}
    pct = unit == 'في المئة'
    def add(x, explanation):
        if (x <= 0 or x > ceiling or abs(x-round(x,2)) > 1e-7 or math.isclose(x, correct)
                or (pct and correct <= 100 and x > 100)
                or (correct.is_integer() and abs(x-round(x)) > 1e-7)
                or len(choices) >= 3):
            return
        x = round(x,2)
        choices.setdefault(x, number(x)+' '+explanation)

    reason = steps[-1][0].rstrip(' .')
    if isinstance(node, ast.BinOp):
        kind = type(node.op)
        left, right = (calc(ast.unparse(side)) for side in (node.left,node.right))
        simple = all(abs(x-round(x,2)) < 1e-7 for x in (left,right))
        if simple:
            for swap in {ast.Add:[ast.Sub,ast.Mult], ast.Sub:[ast.Add],
                         ast.Mult:[ast.Add,ast.Sub], ast.Div:[ast.Mult,ast.Sub,ast.Add],
                         ast.Pow:[ast.Mult,ast.Add]}[kind]:
                a,b = left,right
                if swap is ast.Sub and b>a:
                    a,b=b,a
                value = ops[swap][2](a,b)
                if value < correct/5 or value > correct*4 or (swap is ast.Mult and value>correct*3):
                    continue
                add(value, f'ينتج من {number(a)} {ops[swap][0]} {number(b)}. هنا نحتاج إلى {ops[kind][1]} لأننا نبحث عن {goal}.')
                if choices:
                    break
    for why, term in reversed(steps[:-1]):
        subtotal = calc(term)
        if correct/4 <= subtotal <= correct*4:
            add(subtotal, f'نتيجة خطوة سابقة، وهي {operation(term)}. نحتاج إلى خطوة أخرى للوصول إلى {goal}.')
            break

    if isinstance(node, ast.Call) and node.func.id=='sqrt' and isinstance(node.args[0],ast.Constant):
        # A proposed square root must square back to the original radicand.
        x = node.args[0].value
        for offset in (-1,1,-2,2,3):
            trial = correct+offset
            add(trial, f'مربعه {number(trial**2)}، بينما نحتاج إلى عدد مربعه {number(x)}.')

    # Close alternatives with a mathematical test against the actual operands.
    if correct.is_integer():
        gap = 1 if correct < 20 else 10**max(0,len(str(int(correct)))-2)
    else:
        gap = 0.1 if round(correct,1)==correct else 0.01
    for i in range(1,7):
        delta = [i*gap,-i*gap]
        if seed[i]%2:
            delta.reverse()
        for change in delta:
            trial = round(correct+change,2)
            why = None
            if isinstance(node,ast.BinOp) and simple:
                a,b = number(left), number(right)
                if kind is ast.Div and right>0:
                    why = f'لا يصح خارجًا للقسمة. ضربه في {b} يعطي {number(trial*right)} والمقسوم هو {a}.'
                elif kind is ast.Mult and right>0 and abs(trial/right-round(trial/right,2))<1e-7:
                    why = f'عند قسمته على {b} نحصل على {number(trial/right)}، والمفترض أن نستعيد العامل {a}.'
                elif kind is ast.Add:
                    why = f'إذا طرحنا منه {b} نحصل على {number(trial-right)}، والمطلوب أن يبقى {a}.'
                elif kind is ast.Sub:
                    why = f'إذا أعدنا إليه {b} نحصل على {number(trial+right)}، والمقدار قبل الطرح هو {a}.'
                elif kind is ast.Mult and right>1 and left>0:
                    bound = 'يتجاوز' if trial>correct else 'لا يبلغ'
                    why = f'{bound} حاصل ضرب {a} في {b}. للتحقق، {reason}، فيكون الناتج {number(correct)}.'
            if why is None:
                bound = 'أكبر' if trial>correct else 'أصغر'
                why = f'{bound} من المقدار المطلوب. عند تطبيق الخطوة الأخيرة نحسب {operation(expr)} فنحصل على {number(correct)}.'
            add(trial,why)
        if len(choices)==3:
            break
    assert len(choices)==3,(goal,correct)
    choices[correct] = f'{reason}. نحسب {operation(expr)} فنحصل على {number(correct)}.'
    order=sorted(choices, key=lambda x: hashlib.sha256(seed+number(x).encode()).digest())
    return dict(choices=[ar(number(x)+('٪' if pct else '')) for x in order],
                answer=order.index(correct), explanations=[ar(choices[x]) for x in order])


def coach(lesson, level, skill, prompt, goal, steps, unit, diagram):
    seed = hashlib.sha256(prompt.encode()).digest()
    final = steps[-1][1]
    result = round(float(calc(final)),2)
    given = re.findall(r'\d+(?:\.\d+)?٪?', prompt)
    opening = 'المطلوب تحديد ' + goal + '.'
    context = ' '.join(x for _,x in steps)
    if not any(n.rstrip('٪') in re.findall(r'\d+(?:\.\d+)?', context) for n in given):
        opening += ' انتبه إلى ' + '، و'.join(given) + ' في السؤال.'
    lines = [opening]
    for reason,expr in steps[:-1]:
        amount=calc(expr)
        assert abs(amount-round(amount,6)) < 1e-7, (skill,amount)
        lines.append(reason.rstrip(' .') + '. نحسب ' + operation(expr) + ' فنحصل على ' + number(amount) + '.')
    last = steps[-1][0].rstrip(' .')
    if len(last)<18:
        last += ' لإيجاد ' + goal
    lines.append(last + '.')
    finish = ["بقي أن تحسب ", "نفّذ العملية الأخيرة بنفسك. احسب ", "أتمّ الحل بحساب "][seed[0]%3]
    hint = '\n'.join(lines+['للوصول إلى المطلوب، ' + finish + operation(final) + '.'])
    hint = hint.replace("الخيارات الباقية", "الإمكانات الباقية").replace("الحرف", "حرف المكعب")
    if result.is_integer() and 3<=result<=10:
        unit = {"قطعة":"قطع", "درجة":"درجات", "جزء":"أجزاء", "كأس":"كؤوس",
                "دقيقة":"دقائق", "وجه":"أوجه", "وحدة":"وحدات", "ساعة":"ساعات"}.get(unit,unit)
    result_text = number(result) + (' '+unit if unit else '')
    worked = ' '.join(lines[1:]+['نحسب ' + operation(final) + ' فنحصل على ' + result_text + '.'])
    # Keep alternatives within the domain of the question.
    ceiling = {(16,"دورية آحاد القوة"):9, (17,"فرق زمن الدورتين"):20,
               (1,"استعادة خانة بالجمع"):9, (11,"رقم مكرر بشرط القسمة"):9,
               (2,"الباقي"):11, (11,"قابلية القسمة على تسعة"):9,
               (11,"قسمة على أحد عشر"):9, (11,"باقي المجموع"):12,
               (11,"باقي حاصل الضرب"):11, (34,"دورية الساعة"):12,
               (34,"الباقي الصفري"):7}.get((lesson,skill),math.inf)
    return dict(hint=ar(hint), worked=ar(worked),
                **options(final,result,steps,unit,seed,goal,ceiling))
