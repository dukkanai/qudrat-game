"""Offline cross-tabulation. Reference counts never map individual source items to exercises."""
import csv, io, json, sys
from pathlib import Path
from collections import Counter, defaultdict

def read(path):
    return json.loads(Path(path).read_text())

def save(path,text):
    if sys.argv[1:]==['--write']:
        Path(path).write_text(text)
    else:
        assert Path(path).read_text()==text,path

def digits(values):
    return ' / '.join(map(str,values)).translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩'))

display=dict(n='نص',m='صيغة رياضية',s='سلسلة معروضة',g='رسم هندسي',h='تظليل',
             x='محور أو إحداثيات',k='رسم للعد',t='جدول',b='أعمدة',p='قطاعات',l='خط بياني',
             f='توزيع تكراري',d='مخطط توضيحي')
task=dict(c='مقارنة كميتين',e='حكم كفاية مستقل',v='حساب قيمة',i='استرجاع معطى',q='اختيار تعبير',
          r='ترتيب',y='خاصية صحيحة',u='استثناء أو استحالة',z='حد أقصى أو أدنى',
          j='تقريب',w='إكمال نمط',o='تحديد فئة أو موضع')
bank=read('bank.json')
lessons=read('lessons.json')
legacy=read('legacySkills.json')
ref=read('formats/reference.json')
assert len(ref)==62 and all(sum(v[:3])==sum(v[4:])>0 for v in ref.values())
with open('SOURCE_MATRIX.csv') as f:
    pages=Counter(int(row['الصفحة']) for row in csv.DictReader(f))
assert sorted(pages)==list(range(1,1640)) and sum(pages.values())==1644
for i in range(4):
    assert sum(v[4+i] for v in ref.values())==sum(n for p,n in pages.items() if min(3,(p-1)//400)==i)
with open('formats/base.csv') as f:
    base={row['id']:row for row in csv.DictReader(f)}
assert len(base)==600 and list(base)==[q['id'] for q in bank[:600]]
before=defaultdict(list)
after=defaultdict(list)
links=defaultdict(list)
baseline={q["id"] for q in bank[:688]}
rationale={}
for name in ('Tables','Math','Data','Geo'):
    for line in Path('formats/levels'+name+'.txt').read_text().splitlines():
        code,level,_,title,*fields=line.split('|')
        assert code in ref
        rationale[title.translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩'))]=(code,int(level),fields[-1])
assert len(rationale)==len(bank)-688
for q in bank:
    key=q['id']
    skill=q.get('skill') or legacy[key]
    if key in base:
        row=base[key]
        assert [row[k] for k in ('lesson','level','skill')]==[str(q['lesson']),str(q['level']),skill],key
        code=row['code']
    else:
        fmt=q['format']
        code=fmt['code']
        assert fmt['base'] in baseline and key[:2]==fmt['base'][:2]
        links[fmt['base']].append(key)
    if key in baseline:
        before[code].append(q)
    else:
        assert rationale[skill][:2]==(code,q['level']),key
    after[code].append(q)
assert ref.keys() <= after.keys(),ref.keys()-after.keys()

def levels(items):
    return [sum(q['level']==level for q in items) for level in [1,2,3]]

def status(items):
    return ['مفقود','مستوى واحد','مستويان','ثلاثة مستويات'][len(set(q['level'] for q in items))]

table=['# تغطية الصيغ حسب المستوى','','كل ثلاثية بالترتيب سهل / متوسط / عالٍ. تقديرات الجرد تحريرية. غياب الفئة يعني صفر تدريب، والمقارنة من بنك ٦٨٨ إلى البنك الحالي. الصيغ ذات الجرد الصفري خارج نطاق المستويات المستهدفة. العمود الأخير يذكر الإضافات كلها أو مثالًا موجودًا عند عدم الإضافة. الأرقام المرجعية إجماليات للفئة دون وصل أي بند بسؤال بعينه.','','|الرمز|العرض|المطلوب|الجرد|قبل|بعد|التنوع قبل ← بعد|تمارين اللعبة|','|---|---|---|---|---|---|---|---|']
buf=io.StringIO()
writer=csv.writer(buf,lineterminator='\n')
writer.writerow('المعرف,الدرس,عنوان الدرس,المهارة,المستوى,الرمز,العرض,المطلوب,البدائل,دليل التصنيف,فرصة التنويع الأصلية,صلة تأليف داخل البنك,تنوع الفئة بعد,سبب تقدير الإضافة'.split(','))
for code,group in sorted(after.items()):
    a,b=code
    prior=before.get(code,[])
    added=group[len(prior):]
    examples='، '.join('`'+q['id']+'`' for q in (added or group[:1]))
    table.append('| '+' | '.join([code,display[a],task[b],digits(ref.get(code,[0]*3)[:3]),digits(levels(prior)),digits(levels(group)),status(prior)+' ← '+status(group),examples])+' |')
    for q in group:
        key=q['id']
        old=base.get(key)
        fmt=q.get('format',{})
        kind=fmt.get('panel',{}).get('kind','')
        choice='رسوم' if key=='23-20' else 'صيغ' if fmt.get('options') else 'أحكام مقارنة' if b=='c' else 'أعداد' if all(any(c.isdigit() for c in opt) for opt in q['choices']) else 'نص'
        evidence=old['evidence'] if old else (kind or 'عرض رياضي' if kind or fmt.get('terms') else 'عرض لفظي')+'، '+q['skill']
        writer.writerow([key,q['lesson'],lessons[str(q['lesson'])],q.get('skill') or legacy[key],q['level'],code,display[a],task[b],choice,evidence,old['gap'] if old else status(prior),' '.join(links.get(key,[])) if old else ' '.join([fmt['base']]+links.get(key,[])),status(group),rationale[skill][2] if key not in baseline else ''])
table.append('| المجموع | | | '+digits([sum(v[i] for v in ref.values()) for i in range(3)])+' | '+digits(levels(bank[:688]))+' | '+digits(levels(bank))+' | | |')
table.extend(['','## توزيع الجرد على أقسام المراجعة','','|الرمز|١–٤٠٠|٤٠١–٨٠٠|٨٠١–١٢٠٠|١٢٠١–١٦٣٩|بدائل مركّبة مرصودة عبر الأقسام|','|---|---|---|---|---|---|'])
for code,v in sorted(ref.items()):
    table.append('| '+code+' | '+' | '.join(digits([x]) for x in v[4:]+[v[3]])+' |')
save('FORMAT_COVERAGE.md','\n'.join(table)+'\n')
save('FORMAT_MATRIX.csv',buf.getvalue())
for groups in (before,after):
    print(len(groups),Counter(status(groups.get(k,[])) for k in ref))
print('levels',levels(bank[688:]),'links',len(links),'extra',after.keys()-ref.keys())

def distribution(groups):
    counts=Counter(sum(n>0 for n in levels(groups[k])) for k in ref)
    return [counts[n] for n in [3,2,1]]

assert distribution(before)==[13,12,37]
report=['# مستويات الصيغ الكمية المرصودة','',
        '| البنك | ثلاثة مستويات | مستويان | مستوى واحد |','|---|---|---|---|']
for groups,count in [(before,688),(after,len(bank))]:
    report.append('| '+' | '.join(digits([n]) for n in [count]+distribution(groups))+' |')
report.extend(['','تبدأ الصفوف بالأقل تنوعًا في البنك السابق. كل خلية تعرض مثالًا فعليًا، وتُفضَّل الإضافة عند تدعيم مستوى سابق. الرمز ⁺ يشير إلى سؤال جديد. انظر FORMAT_MATRIX.csv لأسباب تقدير كل إضافة.','','|الرمز|العرض والمطلوب|المستويات قبل|سهل|متوسط|عالٍ|','|---|---|---|---|---|---|'])
for code in sorted(ref,key=lambda k:(sum(n>0 for n in levels(before[k])),k)):
    row=[code,display[code[0]]+' · '+task[code[1]],digits([i for i,n in enumerate(levels(before[code]),1) if n])]
    for level in range(1,4):
        options=[q for q in after[code] if q['level']==level]
        assert options,(code,level)
        example=options[-1]
        row.append(chr(96)+example['id']+chr(96)+(' ⁺' if example['id'] not in baseline else ''))
    report.append('| '+' | '.join(row)+' |')
save('LEVEL_MATRIX.md','\n'.join(report)+'\n')
