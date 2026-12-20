"""Audit internal concept references without opening any source material."""
from collections import Counter
import csv
import json
from pathlib import Path
import re

bank=json.loads(Path('bank.json').read_text())
with open('SOURCE_MATRIX.csv') as f:
    rows=list(csv.reader(f))[1:]
double={600,641,685,724,808}
assert [(int(r[0]),int(r[1])) for r in rows]==[
    (n,j) for n in range(1,1640) for j in ([1,2] if n in double else [1])]
old={q['id'] for q in bank[:420]}
added={q['id'] for q in bank[420:600]}
keys={}
first={}
totals=Counter()
for page,part,lesson,tag,key,status,note in rows:
    assert key in old|added and 1<=int(lesson)<=35
    assert len(tag)<100 and not re.search(r'[؟\dA-Za-z]',tag),tag
    ref=page+('.'+part if int(page) in double else '')
    if status=='مستبعد':
        assert note and not note.isdigit()
    elif status=='مكرر':
        assert keys[note]==key,(ref,note,key)
    elif status=='نمط مشترك':
        assert first[key]==note
    else:
        assert key not in first and not note
        assert status==('سابق' if key in old else 'إضافة')
        first[key]=ref
    keys[ref]=key
    totals[status]+=1
assert set(keys.values())>=added
assert Counter(q['level'] for q in bank[420:600])=={1:60,2:60,3:60}
print(len(rows),len(set(keys.values())),totals)
print('Concept only from excluded material',sorted(set(keys.values())-first.keys()))
