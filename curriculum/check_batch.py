from pathlib import Path
import common,sys,collections,json,re
from coach import coach,ar

def batch(group):
    counts=collections.Counter()
    legacy=json.load(open('legacySkills.json'))
    used={(q['lesson'],q.get('skill') or legacy.get(q['id'])) for q in json.load(open('bank.json'))[:420]}
    for line in Path(f'curriculum/patterns/g{group}.txt').read_text().splitlines():
        if not line.strip():continue
        n,l,skill,prompt,goal,unit,*parts=line.split('|')
        n=int(n)
        counts[n]+=1
        key=f'{n:02}-{counts[n]+12:02}'
        if (n,ar(skill)) in used:raise ValueError((key,skill))
        used.add((n,ar(skill)))
        common.add(n,int(l),skill,prompt,goal,list(zip(parts[::2],parts[1::2],strict=True)),unit)
        if common.issues:raise ValueError(key)
        row=common.rows[-1]
        data=coach(*row)
        steps=data['hint'].splitlines()
        assert all(len(s.strip())>18 for s in steps),(key,steps)
        assert not re.search('الخيار|البديل|الإجابة|الاختيار|الصواب|استبعد|الجواب|اختر|الحرف',data['hint']),(key,steps)
        yield key,row,data

if __name__=='__main__':
    group=sys.argv[1]
    from csv import reader
    with open('SOURCE_MATRIX.csv') as matrix:
        mapped={row[4] for row in reader(matrix)}
    counts=collections.Counter()
    for key,row,data in batch(group):
        counts[row[1]]+=1
        assert key in mapped,key
    print(counts)
