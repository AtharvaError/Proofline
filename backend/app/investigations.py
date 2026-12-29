"""Persistent investigation workspace. Original Parquet evidence is immutable."""
import json
from copy import deepcopy
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import FileResponse, JSONResponse
from pydantic import Field

from . import boq, cases, discovery, documents
from .sensitivity import recalculate
from .store import one

router=APIRouter(prefix='/api/cases',tags=['investigation workspace'])
OUTCOMES=('Awaiting documents','Evidence received','Partially resolved','Finding supported','Finding revised','Finding withdrawn','Insufficient evidence')
KINDS={'findings','scenarios','documents','facts','corrections','comparisons','requests'}


def dumps(value): return json.dumps(jsonable_encoder(value),ensure_ascii=False,sort_keys=True,allow_nan=False)


def unpack(row):
    return dict(id=row['id'],kind=row['kind'],created=row['created'],updated=row['updated'],**json.loads(row['payload']))


def records(con,case_id,kind):
    return [unpack(r) for r in con.execute('select * from investigation_records where case_id=? and kind=? order by id',(case_id,kind))]


def get(con,case_id,record_id,kind=None):
    r=con.execute('select * from investigation_records where case_id=? and id=?',(case_id,record_id)).fetchone()
    if not r or kind and r['kind']!=kind: raise HTTPException(404,'No such entry in this investigation')
    return unpack(r)


def put(con,case_id,kind,payload):
    at=cases.now()
    i=con.execute('insert into investigation_records(case_id,kind,payload,created,updated) values(?,?,?,?,?)',(case_id,kind,dumps(payload),at,at)).lastrowid
    cases.record(con,case_id,'Investigation entry added',kind=kind,entry_id=i,fingerprint=cases.digest(dumps(payload)))
    return get(con,case_id,i)


def update(con,case_id,r,payload,action):
    con.execute('update investigation_records set payload=?,updated=? where case_id=? and id=?',(dumps(payload),cases.now(),case_id,r['id']))
    cases.record(con,case_id,action,kind=r['kind'],entry_id=r['id'],fingerprint=cases.digest(dumps(payload)))
    return get(con,case_id,r['id'])


def payload(r): return {k:v for k,v in r.items() if k not in ('id','kind','created','updated')}


def directory():
    path=cases.FILE.parent/'documents'
    path.mkdir(parents=True,exist_ok=True)
    try: path.chmod(0o700)
    except OSError: pass
    return path


def cleanup_case_documents(con,case_id,only=None):
    docs=records(con,case_id,'documents')
    others=[json.loads(r[0])['fingerprint'] for r in con.execute("select payload from investigation_records where kind='documents' and case_id<>?",(case_id,))]
    for d in docs:
        if only is not None and d['id']!=only: continue
        if d['fingerprint'] not in others and not any(x['id']!=d['id'] and x['fingerprint']==d['fingerprint'] and (only is not None) for x in docs):
            (directory()/d['fingerprint']).unlink(missing_ok=True)


class SaveFinding(cases.Body):
    finding_id: str = Field(max_length=200,min_length=1)
    excluded: list[str] = Field(default_factory=list,max_length=500)


class Scenario(cases.Body):
    ocid: str = Field(max_length=100)
    code: str = Field(max_length=5)
    changes: dict[str,Any] = Field(default_factory=dict,max_length=12)
    peer_changes: dict[str,Any] = Field(default_factory=dict,max_length=6)
    note: str = Field('',max_length=3000)


class Review(cases.Body):
    outcome: Literal['Awaiting documents','Evidence received','Partially resolved','Finding supported','Finding revised','Finding withdrawn','Insufficient evidence'] | None = None
    note: str = Field('',max_length=3000)
    excluded: list[str] | None = Field(None,max_length=500)


class Fact(cases.Body):
    document_id: int
    field: str = Field(min_length=1,max_length=40)
    value: Any
    location: str = Field(min_length=1,max_length=300)


class FactReview(cases.Body):
    review: Literal['ACCEPTED','REJECTED']
    value: Any = None
    note: str = Field('',max_length=3000)


class ConfirmRows(cases.Body):
    rows: list[dict[str,Any]] = Field(default_factory=list,max_length=5000)
    mapping: dict[str,int] = Field(default_factory=dict,max_length=10)
    skip_rows: int = Field(1,ge=0,le=5000)
    confirmed: Literal[True]


class Correction(cases.Body):
    ocid: str = Field(max_length=100)
    code: str = Field(max_length=5)
    fact_ids: list[int] = Field(min_length=1,max_length=12)
    outcome: Literal['Partially resolved','Finding supported','Finding revised','Finding withdrawn','Insufficient evidence']
    note: str = Field(min_length=1,max_length=3000)


class BoqCompare(cases.Body):
    left_document: int | None = None
    right_document: int | None = None
    left_ocid: str = Field('ocds-f5kvwu-2021_DAASC_23257_2',max_length=100)
    right_ocid: str = Field('ocds-f5kvwu-2021_DAASC_23257_16',max_length=100)
    matches: list[dict[str,Any]] = Field(default_factory=list,max_length=5000)


class RtiRequest(cases.Body):
    finding_id: str | None = Field(None,max_length=200)
    ocid: str | None = Field(None,max_length=100)
    code: str | None = Field(None,max_length=5)


class RtiTrack(cases.Body):
    submitted: str | None = None
    responded: str | None = None
    document_id: int | None = None


@router.get('/{case_id}/workspace')
def workspace(case_id:int):
    with cases.db() as con:
        cases.find(con,case_id)
        data={kind:records(con,case_id,kind) for kind in KINDS}
        data['current_revisions']=current_revisions(con,case_id,data['corrections'])
        data['findings']=[dict(f,current=reviewed_family(f,data['corrections'])) if f['snapshot']['finding']['kind']=='family' else f for f in data['findings']]
        return dict(data,outcomes=OUTCOMES)


def current_revisions(con,case_id,corrections):
    targets=list(dict.fromkeys((c['ocid'],c['code']) for c in corrections))
    result=[]
    for ocid,code in targets:
        active=[c for c in corrections if c['active'] and (c['ocid'],c['code'])==(ocid,code)]
        r=revision(con,case_id,ocid,code)
        r['hypothetical']=any(c['synthetic'] for c in active)
        result.append(dict(r,active_corrections=[c['id'] for c in active]))
    return result


def reviewed_family(saved,corrections):
    """Recalculate from saved inputs, retaining the original snapshot and annual baseline."""
    from engine.indicators import price_ratio
    f=deepcopy(saved['snapshot']['finding'])
    annual={s['supplier_id']:deepcopy(s['annual']) for s in f['complete']['suppliers']}
    awards=deepcopy(f.get('award_inputs',[]))
    if 'award_inputs' not in f:
        return dict(f,revision_warning='Older snapshot has no award inputs; resave before recalculation')
    members={m['ocid']:m for m in f['members']}
    for c in corrections:
        if not c['active'] or c['ocid'] not in members: continue
        m=members[c['ocid']]
        for k,v in c['changes'].items():
            if k in ('published','opens','closes','estimate'): m[k]=v
        if 'award' in c['changes'] and m['awards']==1:
            m['award_value']=c['changes']['award']
            for w in awards:
                if w['ocid']==m['ocid']: w['value']=c['changes']['award']
        m['date_problems']=discovery.date_problems(m)
    for w,old in zip(awards,f['award_inputs']):
        m=members[w['ocid']]
        w['counted']=w['value'] if w['value'] is not None and w['value']>0 and (not m['estimate'] or price_ratio(w['value'],m['estimate'],1) is not None) else None
        delta=Decimal(str(w['counted'] or 0))-Decimal(str(old['counted'] or 0))
        count_delta=int(w['counted'] is not None)-int(old['counted'] is not None)
        for supplier_id,values in annual.items():
            for a in values:
                if a['fy']==m['fy']:
                    a['total']=float(Decimal(str(a['total'] or 0))+delta)
                    a['eligible_awards']+=count_delta
                    if supplier_id==w['supplier_id']: a['supplier_value']=float(Decimal(str(a['supplier_value'] or 0))+delta)
    excluded=saved.get('excluded',f['excluded'])
    if set(excluded)-set(members): raise HTTPException(422,'Excluded record is not a saved family member')
    selected=[m for m in members.values() if m['ocid'] not in excluded]
    f.update(excluded=excluded,reviewed=discovery.distribution(selected,awards,annual),consistent=discovery.distribution([m for m in selected if not m['date_problems']],awards,annual),
      active_corrections=[c['id'] for c in corrections if c['active'] and c['ocid'] in members],current_inconsistent_dates=sum(bool(m['date_problems']) for m in members.values()),
      synthetic=any(c['synthetic'] for c in corrections if c['active'] and c['ocid'] in members),
      revision_notice='Case-only recalculation from saved award inputs. Annual comparisons retain the recorded financial-year grouping; cross-year date corrections require annual-register review.')
    return f


@router.post('/{case_id}/findings',status_code=201)
def save_finding(case_id:int,body:SaveFinding):
    snapshot=discovery.replay_finding(body.finding_id)
    if body.excluded:
        if not body.finding_id.startswith('family:'): raise HTTPException(422,'Only family members may be excluded')
        snapshot['finding']=discovery.family_detail(body.finding_id[7:],body.excluded)
    with cases.db(write=True) as con:
        cases.find(con,case_id)
        return put(con,case_id,'findings',dict(finding_id=body.finding_id,snapshot=snapshot,outcome='Awaiting documents',review_history=[]))


@router.post('/{case_id}/scenarios',status_code=201)
def scenario(case_id:int,body:Scenario):
    result=recalculate(body.ocid,body.code,body.changes,body.peer_changes)
    with cases.db(write=True) as con:
        cases.find(con,case_id)
        return put(con,case_id,'scenarios',dict(result,note=body.note))


@router.post('/{case_id}/documents',status_code=201)
async def upload(case_id:int,request:Request,filename:str=Query(...,min_length=1,max_length=200),synthetic:bool=False):
    with cases.db() as con: cases.find(con,case_id)
    data=bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data)>documents.LIMITS['max_bytes']: raise HTTPException(413,'Document exceeds the 10 MiB limit')
    d=documents.extract(bytes(data),filename)
    synthetic=synthetic or 'synthetic' in filename.casefold()
    d.update(filename=Path(filename).name,synthetic=synthetic)
    path=directory()/d['fingerprint']
    with cases.db(write=True) as con:
        cases.find(con,case_id)
        if not path.exists():
            with open(path,'xb') as f: f.write(data)
            try: path.chmod(0o600)
            except OSError: pass
        r=put(con,case_id,'documents',d)
        for fact in documents.candidate_facts(d):
            put(con,case_id,'facts',dict(fact,document_id=r['id'],synthetic=synthetic))
        return r


@router.get('/{case_id}/documents/{document_id}/download')
def download(case_id:int,document_id:int):
    with cases.db() as con: d=get(con,case_id,document_id,'documents')
    path=directory()/d['fingerprint']
    if not path.exists(): raise HTTPException(404,'Document file is unavailable')
    return FileResponse(path,filename=d['filename'],media_type='application/octet-stream',headers={'X-Content-Type-Options':'nosniff'})


@router.post('/{case_id}/documents/{document_id}/review')
def review_document(case_id:int,document_id:int,body:ConfirmRows):
    with cases.db(write=True) as con:
        r=get(con,case_id,document_id,'documents')
        items=body.rows
        if body.mapping:
            allowed={'code','description','specification','quantity','unit','rate','amount','tax'}
            if set(body.mapping)-allowed or any(v<0 or v>199 for v in body.mapping.values()): raise HTTPException(422,'Invalid column mapping')
            items=[dict({field:loc['values'][col] if col<len(loc['values']) else None for field,col in body.mapping.items()},location=loc['location']) for loc in r['locations'][body.skip_rows:] if any(v is not None and str(v).strip() for v in loc['values'])]
        confirmed=boq.confirm_rows(r,items)
        return update(con,case_id,r,dict(payload(r),rows=confirmed,confirmed=True),'Document rows confirmed')


@router.post('/{case_id}/facts',status_code=201)
def propose_fact(case_id:int,body:Fact):
    if len(dumps(body.value))>4000: raise HTTPException(422,'Fact is too large')
    with cases.db(write=True) as con:
        d=get(con,case_id,body.document_id,'documents')
        return put(con,case_id,'facts',dict(body.model_dump(),review='PENDING',synthetic=d['synthetic']))


@router.patch('/{case_id}/facts/{fact_id}')
def review_fact(case_id:int,fact_id:int,body:FactReview):
    with cases.db(write=True) as con:
        r=get(con,case_id,fact_id,'facts')
        if any(fact_id in c['fact_ids'] and c['active'] for c in records(con,case_id,'corrections')):
            raise HTTPException(409,'Reverse the correction before editing its supporting fact')
        d=payload(r)
        d.update(review=body.review,review_note=body.note,reviewed_at=cases.now())
        if 'value' in body.model_fields_set: d['value']=body.value
        return update(con,case_id,r,d,'Extracted fact reviewed')


def revision(con,case_id,ocid,code,extra=None,omit=None):
    changes={}
    for c in records(con,case_id,'corrections'):
        if c['active'] and c['ocid']==ocid and c['code']==code and c['id']!=omit:
            changes.update(c['changes'])
    changes.update(extra or {})
    return recalculate(ocid,code,changes)


@router.post('/{case_id}/corrections',status_code=201)
def correct(case_id:int,body:Correction):
    with cases.db(write=True) as con:
        cases.find(con,case_id)
        facts=[get(con,case_id,i,'facts') for i in body.fact_ids]
        if any(f['review']!='ACCEPTED' for f in facts): raise HTTPException(409,'Every proposed fact needs reviewer acceptance')
        if len({f['field'] for f in facts})!=len(facts): raise HTTPException(422,'Resolve conflicting facts before applying a correction')
        changes={f['field']:f['value'] for f in facts}
        result=revision(con,case_id,body.ocid,body.code,changes)
        cites=[dict(document_id=f['document_id'],fingerprint=get(con,case_id,f['document_id'],'documents')['fingerprint'],location=f['location'],fact_id=f['id']) for f in facts]
        synthetic=any(f['synthetic'] for f in facts)
        result['hypothetical']=synthetic
        return put(con,case_id,'corrections',dict(body.model_dump(),changes=changes,result=result,active=True,citations=cites,synthetic=synthetic,
          conclusion_label='Synthetic demonstration revision' if synthetic else 'Reviewed case-specific revision',hypothetical=synthetic))


@router.post('/{case_id}/corrections/{correction_id}/reverse')
def reverse(case_id:int,correction_id:int):
    with cases.db(write=True) as con:
        r=get(con,case_id,correction_id,'corrections')
        result=revision(con,case_id,r['ocid'],r['code'],omit=r['id'])
        return update(con,case_id,r,dict(payload(r),active=False,reversed_at=cases.now(),after_reversal=result),'Correction reversed')


@router.post('/{case_id}/boq/compare',status_code=201)
def compare_boq(case_id:int,body:BoqCompare):
    tenders=[one('select ocid,tender_id,estimate,award_value from tender where ocid=?',[o]) for o in (body.left_ocid,body.right_ocid)]
    if not all(tenders): raise HTTPException(404,'No tender with this ID')
    from decimal import Decimal
    difference=Decimal(str(tenders[1]['award_value']))-Decimal(str(tenders[0]['award_value'])) if all(t['award_value'] is not None for t in tenders) else None
    with cases.db(write=True) as con:
        cases.find(con,case_id)
        docs=[get(con,case_id,i,'documents') if i is not None else None for i in (body.left_document,body.right_document)]
        if any(d is not None and not d['confirmed'] for d in docs): raise HTTPException(409,'Confirm extracted BOQ rows before comparison')
        left,right=[d['rows'] if d else [] for d in docs]
        result=boq.compare(left,right,body.matches,difference)
        synthetic=any(d and d['synthetic'] for d in docs)
        return put(con,case_id,'comparisons',dict(result,tenders=tenders,left_document=body.left_document,right_document=body.right_document,
           proposed_matches=boq.suggestions(left,right),synthetic=synthetic,
           genuine_unexplained_difference=str(difference) if synthetic or not all(docs) else result['unexplained_balance'],
           notice='Synthetic BOQs demonstrate arithmetic only. They do not explain genuine award differences.' if synthetic else 'Missing quantities, specifications and taxes remain unresolved.'))


@router.post('/{case_id}/boq/matches')
def suggest_matches(case_id:int,body:BoqCompare):
    with cases.db() as con:
        if body.left_document is None or body.right_document is None: raise HTTPException(422,'Choose two confirmed documents')
        left=get(con,case_id,body.left_document,'documents')
        right=get(con,case_id,body.right_document,'documents')
        if not left['confirmed'] or not right['confirmed']: raise HTTPException(409,'Confirm extracted rows first')
        return dict(proposed_matches=boq.suggestions(left['rows'],right['rows']),confirmation_required=True)


@router.post('/{case_id}/requests',status_code=201)
def request_records(case_id:int,body:RtiRequest):
    if body.finding_id:
        f=discovery.finding(body.finding_id)
        questions={'family':['Complete award register and missing outcomes','Administrative sanction linking these projects','Publication, closing and opening notices including extensions'],
          'evaluation':['Technical evaluation sheets and recorded rejection reasons','Eligibility conditions and qualification requirements','Capacity restrictions and concurrent work commitments','Financial acceptance records'],
          'reissue':['Cancellation order and reasons','Replacement notice and document linking both processes','Publication records, extensions and approved bidding schedule']}
        requested=questions[f['kind']]
        subject=body.finding_id
    else:
        from .sensitivity import REQUIRED
        if body.code not in REQUIRED or not body.ocid or not one('select 1 from tender where ocid=?',[body.ocid]): raise HTTPException(422,'Select a finding or existing tender and indicator')
        requested=[REQUIRED[body.code]]
        subject=body.ocid+' / '+body.code
    draft='Please provide certified copies of the following existing records concerning '+subject+':\n'+'\n'.join(f'{i+1}. {s}' for i,s in enumerate(requested))+'\nThese records are requested to clarify the recorded procurement process. No allegation is made.'
    with cases.db(write=True) as con:
        cases.find(con,case_id)
        return put(con,case_id,'requests',dict(body.model_dump(),draft=draft,records=requested,submitted=None,responded=None,document_id=None,outcome='Awaiting documents'))


@router.patch('/{case_id}/requests/{request_id}')
def track_request(case_id:int,request_id:int,body:RtiTrack):
    from datetime import date
    with cases.db(write=True) as con:
        r=get(con,case_id,request_id,'requests')
        d=dict(payload(r),**body.model_dump(exclude_unset=True))
        try:
            submitted=date.fromisoformat(d['submitted']) if d['submitted'] else None
            responded=date.fromisoformat(d['responded']) if d['responded'] else None
            if responded and (not submitted or responded<submitted): raise ValueError()
        except (ValueError,TypeError): raise HTTPException(422,'Use ISO dates; response must follow submission')
        if d['document_id'] is not None: get(con,case_id,d['document_id'],'documents')
        d['outcome']='Evidence received' if d['document_id'] is not None else 'Awaiting documents'
        return update(con,case_id,r,d,'RTI response tracking updated')


@router.patch('/{case_id}/findings/{finding_id}')
def review_finding(case_id:int,finding_id:int,body:Review):
    with cases.db(write=True) as con:
        r=get(con,case_id,finding_id,'findings')
        d=payload(r)
        if body.outcome is not None: d['outcome']=body.outcome
        if body.excluded is not None:
            if r['snapshot']['finding']['kind']!='family': raise HTTPException(422,'Only family members may be excluded')
            d['excluded']=body.excluded
            reviewed_family(dict(r,excluded=body.excluded),records(con,case_id,'corrections'))
        d.update(review_history=[*r.get('review_history',[]),dict(at=cases.now(),**body.model_dump(exclude_none=True))])
        return update(con,case_id,r,d,'Finding review updated')


@router.get('/{case_id}/export')
def export(case_id:int):
    with cases.db() as con:
        case=cases.find(con,case_id)
        log=[dict(r) for r in con.execute('select at,action,detail from log where case_id=? order by id',(case_id,))]
        data={kind:records(con,case_id,kind) for kind in KINDS}
        data['current_revisions']=current_revisions(con,case_id,data['corrections'])
        data['findings']=[dict(f,current=reviewed_family(f,data['corrections'])) if f['snapshot']['finding']['kind']=='family' else f for f in data['findings']]
    result=documents.redact(dict(case=case,workspace=data,history=log,exported_at=cases.now(),notice='Original evidence, hypothetical scenarios and reviewed case revisions are distinct. Risk indicators are not proof of wrongdoing.'))
    return JSONResponse(result,headers={'Content-Disposition':f'attachment; filename="investigation-{case_id}.json"'})


@router.get('/{case_id}/{kind}/{entry_id}')
def read_entry(case_id:int,kind:str,entry_id:int):
    if kind not in KINDS: raise HTTPException(404,'No such collection')
    with cases.db() as con: return get(con,case_id,entry_id,kind)


@router.get('/{case_id}/{kind}')
def read_collection(case_id:int,kind:str):
    if kind not in KINDS: raise HTTPException(404,'No such collection')
    with cases.db() as con:
        cases.find(con,case_id)
        return records(con,case_id,kind)


@router.delete('/{case_id}/{kind}/{entry_id}')
def remove_entry(case_id:int,kind:str,entry_id:int):
    if kind not in KINDS: raise HTTPException(404,'No such collection')
    with cases.db(write=True) as con:
        r=get(con,case_id,entry_id,kind)
        if kind=='corrections': raise HTTPException(409,'Reverse corrections to preserve their history')
        if kind=='documents':
            if any(f['document_id']==entry_id for f in records(con,case_id,'facts')) or any(entry_id in (c.get('left_document'),c.get('right_document'),c.get('document_id')) for k in ('comparisons','requests') for c in records(con,case_id,k)):
                raise HTTPException(409,'Remove dependent facts, comparisons and response references first')
            cleanup_case_documents(con,case_id,entry_id)
        if kind=='facts' and any(entry_id in c['fact_ids'] for c in records(con,case_id,'corrections')): raise HTTPException(409,'Fact is cited by a correction history')
        con.execute('delete from investigation_records where case_id=? and id=?',(case_id,entry_id))
        cases.record(con,case_id,'Investigation entry removed',kind=kind,entry_id=entry_id)
        return dict(ok=True)
