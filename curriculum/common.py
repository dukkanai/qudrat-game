"""Offline authoring checks. Inputs are project-owned arithmetic trees only."""
import ast
import math
import operator
import re
import sys

rows=[]
issues=[]
def calc(expr):
    def visit(t):
        if isinstance(t,ast.Constant) and type(t.value) in (int,float):
            return t.value
        if isinstance(t,ast.UnaryOp) and isinstance(t.op,ast.USub):
            return -visit(t.operand)
        if isinstance(t,ast.BinOp):
            return {ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,
                    ast.Div:operator.truediv,ast.Pow:operator.pow}[type(t.op)](visit(t.left),visit(t.right))
        if isinstance(t,ast.Call) and len(t.args)==1 and not t.keywords:
            return {'abs':abs,'sqrt':math.sqrt}[t.func.id](visit(t.args[0]))
        raise ValueError(expr)
    return visit(ast.parse(str(expr),mode='eval').body)

def add(lesson,level,skill,prompt,goal,steps,unit="",diagram=None):
    line=sys._getframe(1).f_lineno
    try:
        steps=[(r,str(x)) for r,x in steps]
        values=[calc(x) for r,x in steps]
        ans=round(values[-1],2)
        assert ans>0 and abs(values[-1]-ans)<1e-7, ('result',values)
        assert not any(abs(x-ans)<1e-7 for x in values[:-1]), ('intermediate',values)
        txt=" ".join([prompt,goal,unit]+[x for step in steps for x in step])
        assert all(float(n)!=ans for n in re.findall(r'\d+(?:\.\d+)?',txt.replace('٫','.'))), ('leak',ans)
        assert level in [1,2,3] and 1<=lesson<=35
        assert prompt.endswith('؟') and re.search(r'\d',prompt), 'prompt'
        rows.append((lesson,level,skill,prompt,goal,steps,unit,diagram))
    except Exception as e:
        issues.append((lesson,line,prompt,e))
        print('ERROR',lesson,line,prompt,str(e),file=sys.stderr)
