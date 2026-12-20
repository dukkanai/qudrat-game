"""Generate the Arabic coverage table in ID order within each difficulty."""
from collections import Counter
import json
from pathlib import Path
import sys

def read(name):
    return json.loads(Path(name).read_text())

def digits(x):
    return str(x).translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩'))

bank=read('bank.json')
legacy=read('legacySkills.json')
lessons=read('lessons.json')
lines=['# مصفوفة المنهج الكمي', '',
       'كل خلية مستوى تسرد الأسئلة بترتيب المعرّف. الرقم بين القوسين هو لاحقة المعرّف بعد رقم الدرس. مثلًا (٥) في الدرس ١٨ يشير إلى `18-05`. عمود الرسم يحصي رسومات `Diagram` الجديدة فقط. تبقى بطاقات النسخة الرابعة ورسمها وجدولها في مواضعها.', '',
       '| الدرس | سهل | متوسط | عالٍ | الرسم |',
       '|---|---|---|---|---|']
assert len(lessons)==35
for key,name in lessons.items():
    group=sorted([q for q in bank if q['lesson']==int(key)],key=lambda q:q['id'])
    assert all(sum(q['level']==level for q in group)>=4 for level in range(1,4))
    cols=[digits(key)+' · '+name]
    for level in range(1,4):
        cols.append('**'+digits(sum(q['level']==level for q in group))+'** · '+'، '.join('('+digits(int(q['id'].split('-')[1]))+') '+(q.get('skill') or legacy[q['id']])
                             for q in group if q['level']==level))
    cols.append(digits(sum('diagram' in q for q in group)))
    lines.append('| '+' | '.join(cols)+' |')
lines.append('| المجموع '+digits(len(bank))+' | '+ ' | '.join(digits(sum(q['level']==level for q in bank)) for level in range(1,4))+' | '+digits(sum('diagram' in q for q in bank))+' |')
path=Path('CURRICULUM_MATRIX.md')
text='\n'.join(lines)+'\n'
if sys.argv[1:]==['--write']:
    path.write_text(text)
else:
    assert path.read_text()==text
print(lines[-1])
