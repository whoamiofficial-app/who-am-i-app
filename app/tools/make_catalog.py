import json,re,urllib.parse,requests,sys
H={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36','Accept-Language':'ar,en;q=0.8'}
raw=json.load(open('/downloads/work/catalog_raw.json'))
KEEP={
 'disorders':['iAesKyqxljQ','WhdnK-SpSrY','dE5W6Mc9Fas','AZSz96im7i0','qE5czvxjkNo','STH8Vvnb-Ls','vP7cySQSX3k','0mHm1seHKkE','uNA3nC6N334'],
 'psychology':['q5RYqaQiWTk','zq4OaGEBKXg','KKIomFJMM-Y','Ap2_geSD-aw','zoXYVATRI_k','XPPWZlViqS4','MF3bTiK6YbU','jYBoxN0_JEI'],
 'twinflames':['4L2Rvgv8Jcg','ooWBr-HTRHo','9zIg45M1krE','GX8J4YBHLQk','roFdrUxaFdg'],
 'flame':['oukjH4xu2u8','UmOrOn7KWjc','M2A5k3FF_Qc','_SQacwF400s','ms3HbunXlGU','Uu6fP4l1ID8','KCdLmcJUOMs','77cK5Xs2Yfc'],
 'reflections':['kFbAEMhR13c','DsXnD8nGGOI','MPlwdM9ARug','VSoMsVf6mOg','PvKsSBix97s','UUzrl54xJI4'],
 'healing':['3lNw8Y0asa0','5XQ1g_EqFDM','uixnKwExjDo','v1ebe9POkFo','opDKGJ1K7Ts','sCESu3PXuog','QEPMfUinYSs','0HueEDW2uFs','s1pYCLsJGz0'],
 'detach':['FSd0bmJtmGI','ZaMPBOGTJDI','b_JdwUZQqN4','oIPHRs1WNlU','mfBEBCiaA_Y','Kgig95Js1f8','oK4pmOYd0_M','EoDo_trzs_0'],
}
META={
 'disorders':('أنماط الاضطرابات الشخصية وعلاجها','الحدية، النرجسية، التجنبية: الأسباب وطرق العلاج'),
 'psychology':('علم النفس','أساسيات علم النفس والصحة النفسية والتوعية'),
 'twinflames':('توائم الروح','علامات توأم الروح ومراحل الرابط الروحي'),
 'flame':('الشعلة','رحلة توأم الشعلة من البداية للاتحاد'),
 'reflections':('الانعكاسات','قانون الانعكاس والإسقاط النفسي في العلاقات'),
 'healing':('التشافي والتعافي من العلاقات السامة','الخروج من العلاقة المؤذية والتعافي بعدها'),
 'detach':('فك التعلق','كيف تفكّ تعلقك بشخص وتستعيد نفسك'),
}
def walk(o,key,out):
    if isinstance(o,dict):
        for k,v in o.items():
            if k==key: out.append(v)
            else: walk(v,key,out)
    elif isinstance(o,list):
        for v in o: walk(v,key,out)
    return out
def txt(x):
    if not x: return ''
    if 'simpleText' in x: return x['simpleText']
    if 'runs' in x: return ''.join(r.get('text','') for r in x['runs'])
    return ''
def search(q,n=14):
    url="https://www.youtube.com/results?search_query="+urllib.parse.quote(q)+"&hl=ar&gl=EG&sp=EgIQAQ%3D%3D"
    r=requests.get(url,headers=H,timeout=30)
    m=re.search(r'ytInitialData\s*=\s*(\{.*?\});</script>',r.text,re.S)
    if not m: return []
    data=json.loads(m.group(1)); out=[]
    for v in walk(data,'videoRenderer',[])[:n]:
        out.append({'id':v.get('videoId'),'title':txt(v.get('title')),'channel':txt(v.get('ownerText')),
                    'len':txt(v.get('lengthText')),'views':txt(v.get('viewCountText'))})
    return out
def dur(s):
    p=[int(x) for x in s.split(':') if x.isdigit()] if s else []
    if len(p)==3: return p[0]*3600+p[1]*60+p[2]
    if len(p)==2: return p[0]*60+p[1]
    return 0
def vw(s):
    s=s.replace(',','').replace('،','')
    m=re.search(r'([\d.]+)\s*([KM]?)',s)
    if not m: return 0
    n=float(m.group(1))
    if m.group(2)=='K': n*=1000
    if m.group(2)=='M': n*=1e6
    return int(n)
def oembed(vid):
    try:
        r=requests.get(f"https://www.youtube.com/oembed?url=https%3A//www.youtube.com/watch%3Fv%3D{vid}&format=json",headers=H,timeout=20)
        return r.json() if r.status_code==200 else None
    except Exception: return None

SUPP={
 'twinflames':['الفرق بين توأم الروح وتوأم الشعلة','توأم الروح مراحل العلاقة والفراق'],
 'reflections':['الإسقاط النفسي كارل يونغ','الانعكاس النفسي في العلاقات'],
 'flame':['مراحل توأم الشعلة'],
}
index={}
for t,vs in raw.items():
    for v in vs: index[v['id']]=v
out=[]
for t,ids in KEEP.items():
    videos=[]
    for vid in ids:
        v=index.get(vid)
        if not v:
            o=oembed(vid)
            if not o: continue
            v={'id':vid,'title':o['title'],'channel':o.get('author_name',''),'secs':0,'views':0}
        videos.append({'id':v['id'],'title':v['title'],'channel':v['channel'],'secs':v['secs'],'views':v['views']})
    have={v['id'] for v in videos}
    if len(videos)<7 and t in SUPP:
        for q in SUPP[t]:
            for c in search(q):
                if len(videos)>=8: break
                if not c['id'] or c['id'] in have: continue
                d=dur(c['len'])
                if d<180 or d>5400: continue
                if vw(c['views'])<15000: continue
                o=oembed(c['id'])
                if not o: continue
                if any(v['channel']==(o.get('author_name') or '') for v in videos): continue
                videos.append({'id':c['id'],'title':o['title'],'channel':o.get('author_name',''),'secs':d,'views':vw(c['views'])})
                have.add(c['id'])
    title,desc=META[t]
    out.append({'id':t,'title':title,'desc':desc,'videos':videos})

js="window.CATALOG = "+json.dumps({'topics':out},ensure_ascii=False,indent=1)+";\n"
open('/downloads/app/assets/www/catalog.js','w').write(js)
print("topics:",len(out),"videos:",sum(len(t['videos']) for t in out))
for t in out: print(" ",t['id'],len(t['videos']))
