"""Run from the root with python3 -B curriculum/export.py [--write]."""
import ast
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys
import subprocess
import re
import common, foundations, middle, shapes
from check_batch import batch
from coach import ar, coach, number

def read(name):
    return json.loads(Path(name).read_text())

def tree(node):
    if isinstance(node,ast.Constant): return node.value
    if isinstance(node,ast.UnaryOp): return ['negative',tree(node.operand)]
    if isinstance(node,ast.Call): return [{'sqrt':'root','abs':'abs'}[node.func.id], tree(node.args[0])]
    op={ast.Add:'+',ast.Sub:'−',ast.Mult:'×',ast.Div:'÷',ast.Pow:'power'}[type(node.op)]
    a,b=tree(node.left),tree(node.right)
    if op=='power' and b==['÷',1,3]: return ['cubeRoot',a]
    return [op,a,b]

def digest(data):
    return hashlib.sha256(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()

assert not common.issues, common.issues
old=read('bank.json')[:30]
assert digest(old)=='e370b4d3e2c8c8aa5fc8a1b00c3db642928d9a1330b5f87fdeb0af30e2c04270'
pins=read('reviewed.json')
reviewed={q['id']:pins[q['id']] for q in old}
coaching={}
answers=read('curriculum/independent.json')
bank=old.copy()
counts=Counter()
for row in sorted(common.rows,key=lambda r:r[0]):
    lesson,level,skill,prompt,goal,steps,unit,diagram=row
    index=counts[lesson]
    counts[lesson]+=1
    key=f'{lesson:02}-{index+1+(10 if 18<=lesson<=20 else 0):02}'
    expected=answers[str(lesson)][index]
    data=coach(*row)
    hint=data.pop('hint')
    worked=data.pop('worked')
    assert abs(common.calc(steps[-1][1])-expected)<1e-7,(key,expected)
    assert data['choices'][data['answer']].rstrip('٪')==ar(number(expected)), key
    q=dict(id=key,version=1,lesson=lesson,level=level,skill=ar(skill),prompt=ar(prompt),**data)
    if diagram:q['diagram']=diagram
    q['calculation']=tree(ast.parse(steps[-1][1],mode='eval').body)
    bank.append(q)
    coaching[key]=dict(hint=hint,worked=worked)
    reviewed[key]=digest([q,hint,worked,''])
assert len({q['prompt'] for q in bank})==len({q['id'] for q in bank})==420
assert Counter((q['lesson'],q['level']) for q in bank)==Counter({(n,i):4 for n in range(1,36) for i in [1,2,3]})
assert digest(bank)=='ca0dfcfe8edcd1078fb9491bcc2897af7e721975ee5f70486fb30bc380fc5a24'
assert digest(coaching)=='eb0cf6f04f16362b87f8618e486edb36e15cfc5ef97b35bfa0001139e2b79484'
assert digest(reviewed)=='517a2723914cc058bee1de2f455528f8cfc9c5d53a27b29ed5caac4bb14b1571'
expected_new=read('curriculum/patterns/answers.json')
figures=read('curriculum/patterns/figures.json')
added=set()
for group in [1,13,23,33]:
    for key,row,data in batch(group):
        lesson,level,skill,prompt,goal,steps,unit,_=row
        hint=data.pop('hint')
        worked=data.pop('worked')
        expected=expected_new[key]
        assert abs(common.calc(steps[-1][1])-expected)<1e-7,key
        assert data['choices'][data['answer']].rstrip('٪')==ar(number(expected)), key
        q=dict(id=key,version=1,lesson=lesson,level=level,skill=ar(skill),prompt=ar(prompt),**data)
        if key in figures:q['diagram']=figures[key]
        q['calculation']=tree(ast.parse(steps[-1][1],mode='eval').body)
        bank.append(q)
        coaching[key]=dict(hint=hint,worked=worked)
        reviewed[key]=digest([q,hint,worked,''])
        added.add(key)
assert set(figures)<=added==set(expected_new)
assert len({q['id'] for q in bank})==len(bank)==600
assert Counter(q['level'] for q in bank)=={1:200,2:200,3:200}
# Rebuilding the lessons must never approve changed questions implicitly.
assert reviewed=={k:pins[k] for k in reviewed}, [k for k in reviewed if reviewed[k]!=pins.get(k)]
templates={re.sub(r'[\W\d_ـ\u064b-\u065f]','',q["prompt"]) for q in bank}
assert len(templates)==len(bank), "Repeated prompt after removing numbers and punctuation"
assert digest(bank)==digest(read('bank.json')[:600])
stored=read('coaching.json')
assert digest(coaching)==digest({k:stored[k] for k in coaching})
subprocess.run(['node','formats/export.cjs',*sys.argv[1:]],check=True)

print('Independent answer checks',len(coaching),'bank',len(bank),'answer slots',Counter(q['answer'] for q in bank))
