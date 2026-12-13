"""Official BLS calendar metadata; unsupported event formats are skipped, not guessed."""
import json, re, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from engine import now, KST
URL='https://www.bls.gov/schedule/news_release/bls.ics'
SOURCE='https://www.bls.gov/schedule/'
ZONES={'America/New_York':'America/New_York','US/Eastern':'America/New_York','Eastern Standard Time':'America/New_York','UTC':'UTC'}

def event_time(key,value):
    if re.fullmatch(r'\d{8}T\d{6}Z',value):
        return datetime.strptime(value,'%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)
    tz=re.search(r';TZID="?([^;"]+)"?',key,re.I)
    if tz and tz.group(1) in ZONES and re.fullmatch(r'\d{8}T\d{6}',value):
        return datetime.strptime(value,'%Y%m%dT%H%M%S').replace(tzinfo=ZoneInfo(ZONES[tz.group(1)]))
    return None

def parse(raw,asof):
    text=raw.decode('utf-8-sig')
    text=re.sub(r'\r?\n[ \t]','',text)
    if 'BEGIN:VCALENDAR' not in text: raise ValueError('not calendar')
    rows=[]; seen=set(); skipped=0
    for block in re.findall(r'BEGIN:VEVENT\r?\n(.*?)END:VEVENT',text,re.S):
        fields={}
        for line in block.splitlines():
            key,sep,value=line.partition(':')
            if sep: fields[key]=value.strip()
        if fields.get('STATUS','').upper()=='CANCELLED': continue
        if 'RRULE' in fields: skipped+=1;continue
        try:
            start=next(((k,v) for k,v in fields.items() if k.split(';')[0]=='DTSTART'),None)
            d=event_time(*start) if start else None
            title=fields.get('SUMMARY','').replace(r'\,',',').replace(r'\;', ';').replace(r'\n',' ')[:250]
            if not d or not title: skipped+=1;continue
        except ValueError: skipped+=1;continue
        if not asof<=d<=asof+timedelta(days=30):continue
        d=d.astimezone(KST)
        key=(title,d.isoformat())
        if key in seen:continue
        seen.add(key)
        rows.append({'title':title,'start':d.isoformat(),'agency':'미국 노동통계국 (BLS)','url':SOURCE})
    rows.sort(key=lambda x:x['start'])
    return rows[:100],skipped

def collect():
    t=now()
    try:
        req=urllib.request.Request(URL,headers={'User-Agent':'MarketInsightRadar/3.2 calendar reader','Accept':'text/calendar'})
        with urllib.request.urlopen(req,timeout=12) as response: raw=response.read(2000001)
        if len(raw)>2000000:raise ValueError('too large')
        events,skipped=parse(raw,t)
        status='ok' if events else 'empty'
    except (OSError,ValueError,UnicodeError):
        events=[];skipped=0;status='error'
    return {'schema':1,'collected_at':t.isoformat(),'status':status,'skipped':skipped,'events':events}
if __name__=='__main__':
    data=collect()
    Path('docs/calendar.json').write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
    print('BLS calendar:',data['status'],'events:',len(data['events']),'unsupported:',data['skipped'])
