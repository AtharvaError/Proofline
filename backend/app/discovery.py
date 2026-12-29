"""Read-only discovery and reproducible evidence snapshots."""
from collections import defaultdict
from functools import lru_cache
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Query

from pipeline.investigations import RULES, RULE_SHA, date_problems, evaluations_sql as base_evaluations_sql, membership_sql as base_membership_sql, reissues_sql as base_reissues_sql
from .store import DATA, RUN, one, rows, like

router = APIRouter(prefix='/api', tags=['discovery'])
NOTICE = 'Provisional review lead. Eligibility, capacity restrictions and missing evaluation documents remain unresolved. Not proof of wrongdoing.'


@lru_cache(maxsize=4)
def dataset(name, fallback):
    if (DATA/(name+'.parquet')).exists():
        metadata=one(f'select any_value(rules_sha256) sha, count(distinct rules_sha256) versions from {name}')
        if metadata['versions']==0 or (metadata['versions']==1 and metadata['sha']==RULE_SHA):
            return f'select * exclude(rule_version,rules_sha256,processed_at) from {name}'
    return fallback()


def membership_sql(): return dataset('family_membership',base_membership_sql)
def evaluations_sql(): return dataset('evaluation_comparison',base_evaluations_sql)
def reissues_sql(): return dataset('reissue_timing',base_reissues_sql)


def provenance():
    return dict(rule_version=RULES['version'], rules_sha256=RULE_SHA, processed_at=RUN['processed_at'], provisional=True)


@lru_cache(maxsize=1)
def evaluation_rows():
    return rows(evaluations_sql()+' order by batch,firm,rejected_tender,accepted_tender')


@router.get('/families')
def families(q: str = Query('', max_length=200), ocid: str = '', page: int = Query(1, ge=1), size: int = Query(25, ge=1, le=100)):
    sql = membership_sql()
    where, args = f"family_id in (select family_id from ({sql}) where concat_ws(' ',family_id,title,buyer) ilike ? escape '\\')", [like(q)]
    if ocid:
        where += f' and family_id in (select family_id from ({sql}) where ocid=?)'
        args.append(ocid)
    base = f"select family_id id, any_value(batch) batch, any_value(title) title, any_value(buyer) buyer, any_value(estimate) estimate, count(*) members, count(*) filter(where closes < published or opens < closes or opens <= published) inconsistent_dates from ({sql}) where {where} group by family_id"
    total = one(f'select count(*) n from ({base})',args)['n']
    found = rows(f'select * from ({base}) order by members desc,id limit ? offset ?', [*args,size,(page-1)*size])
    return dict(items=found,total=total,page=page,size=size,**provenance())


def distribution(members,award_inputs=None,annual_inputs=None):
    ids = [m['ocid'] for m in members]
    won = [dict(w) for w in award_inputs if w['ocid'] in ids] if award_inputs is not None else award_rows(ids)
    total = sum((Decimal(str(w['counted'])) for w in won if w['counted'] is not None), Decimal(0))
    recorded = len(won)
    suppliers = defaultdict(lambda: dict(wins=0,eligible_wins=0,value=Decimal(0)))
    for w in won:
        s = suppliers[w['supplier_id']]
        s.update(supplier_id=w['supplier_id'],supplier=w['supplier'],uncertain_identity=w['kind']!='firm' or bool(w['caution']))
        s['wins'] += 1
        if w['counted'] is not None:
            s['eligible_wins'] += 1
            s['value'] += Decimal(str(w['counted']))
    for s in suppliers.values():
        s.update(count_share=s['wins']/recorded if recorded else None, value_share=float(s['value']/total) if total else None)
        annual = annual_inputs.get(s['supplier_id'],[]) if annual_inputs is not None else rows('''select t.fy, count(*) recorded_awards, count(w.counted) eligible_awards,
          sum(cast(w.counted as decimal(18,2))) total,
          sum(case when w.supplier_id=? then cast(w.counted as decimal(18,2)) else 0 end) supplier_value
          from win w join tender t using(ocid) where t.buyer_id=? and t.source=? and list_contains(?,t.fy) group by t.fy order by t.fy''',
          [s['supplier_id'], members[0]['buyer_id'], members[0]['source'], list({m['fy'] for m in members if m['fy']})])
        s['annual']=[dict(a,share=float(a['supplier_value']/a['total']) if a['total'] else None) for a in annual]
        s['value']=float(s['value'])
    return dict(tenders=len(members),recorded_awards=recorded,awarded_tenders=len({w['ocid'] for w in won}),missing_outcomes=sum(not m['awards'] for m in members),
      eligible_awards=sum(w['counted'] is not None for w in won),excluded_amounts=sum(w['counted'] is None for w in won),total_eligible_value=float(total),
      concentration_available=len(members)>=RULES['families']['min_concentration_members'],suppliers=sorted(suppliers.values(),key=lambda s:-s['value']))


def award_rows(ids):
    return rows('select w.*, n.display supplier, n.kind, n.caution from win w left join (select supplier_id, any_value(display) display, any_value(kind) kind, any_value(caution) caution from name group by 1) n using(supplier_id) where list_contains(?,ocid)',[ids]) if ids else []


def family_detail(family_id, exclude=()):
    members=rows(f'select * from ({membership_sql()}) where family_id=? order by tender_id',[family_id])
    if not members:
        raise HTTPException(404,'No candidate family with this ID')
    if set(exclude)-{m['ocid'] for m in members}:
        raise HTTPException(422,'Excluded record is not a family member')
    for m in members:
        m['date_problems']=date_problems(m)
        m['excluded']=m['ocid'] in exclude
        m['grouping_decision']={k:m[k] for k in ('source','buyer_id','batch','method','category','title_prefix','estimate','closes')}
    selected=[m for m in members if not m['excluded']]
    awards=award_rows([m['ocid'] for m in members])
    return dict(id=family_id,kind='family',notice=NOTICE,members=members,award_inputs=awards,excluded=list(exclude),complete=distribution(members),reviewed=distribution(selected),
       consistent=distribution([m for m in selected if not m['date_problems']]),inconsistent_dates=sum(bool(m['date_problems']) for m in members),**provenance())


@router.get('/families/{family_id}')
def family(family_id: str):
    return family_detail(family_id)


@router.get('/evaluations')
def evaluations(batch: str = '', q: str = Query('',max_length=200)):
    found=[r for r in evaluation_rows() if (not batch or r['batch']==batch) and q.casefold() in (r['firm']+' '+r['batch']).casefold()]
    return dict(items=found,total=len(found),batches=len({r['batch'] for r in found}),identical_estimates=sum(r['estimate_comparison']=='IDENTICAL' for r in found),exclusions='Individual contractors, ambiguous names, repeated entries, incomplete schedules and missing estimates are excluded. Publication, closing and opening timestamps must match exactly.',notice=NOTICE,**provenance())


def reissue_detail(r):
    rule=RULES['reissues']
    problems=[]
    for prefix in ('original','replacement'):
        t={k:r[prefix+'_'+v] for k,v in [('published','publication'),('closes','closing'),('opens','opening')]}
        problems += [prefix+': '+p for p in date_problems(t)]
    if r['cancellation'] and r['original_publication'] and r['cancellation']<r['original_publication']:
        problems.append('Cancellation precedes original publication')
    if r['gap_days'] is not None and r['gap_days']<0:
        problems.append('Replacement precedes cancellation')
    r.update(date_problems=problems,changes={k:r['original_'+k]!=r['replacement_'+k] for k in ('estimate','method','title','buyer')},
      match_uncertainty='Proposed replacement: exact normalized title and buyer, unique next publication within one year; no official linking document.',
      window_definition='Scheduled clear days exclude publication and opening dates. Elapsed time until cancellation is not the scheduled window.', **provenance())
    r['highlighted']=bool(not problems and r['gap_days'] is not None and r['gap_days']>=rule['min_gap_days']
      and (not rule['require_unchanged_estimate'] or (r['original_estimate'] is not None and not r['changes']['estimate']))
      and (not rule['require_shorter_window'] or (r['replacement_clear_days'] is not None and r['original_scheduled_clear_days'] is not None and r['replacement_clear_days']<r['original_scheduled_clear_days']))
      and (not rule['require_f2a'] or r['f2a_triggered']))
    return r


@router.get('/reissues')
def reissues(highlighted: bool = True):
    found=[reissue_detail(r) for r in rows(reissues_sql())]
    return dict(items=[r for r in found if not highlighted or r['highlighted']],total=sum(not highlighted or r['highlighted'] for r in found),rule=RULES['reissues'],notice=NOTICE,**provenance())


def finding(finding_id):
    if finding_id.startswith('family:'):
        return family_detail(finding_id[7:])
    for kind,sql in [('evaluation',evaluations_sql()),('reissue',reissues_sql())]:
        if finding_id.startswith(kind+'-'):
            r=next((dict(x) for x in evaluation_rows() if x['id']==finding_id),None) if kind=='evaluation' else one(f'select * from ({sql}) where id=?',[finding_id])
            if r:
                if kind=='reissue': r=reissue_detail(r)
                return dict(r,kind=kind,notice=NOTICE,**provenance())
    raise HTTPException(404,'No finding with this ID')


@router.get('/findings/{finding_id}/replay')
def replay_finding(finding_id: str):
    result=finding(finding_id)
    ids=([m['ocid'] for m in result['members']] if result['kind']=='family' else
         [result['rejected_ocid'],result['accepted_ocid']] if result['kind']=='evaluation' else [result['original_ocid'],result['replacement_ocid']])
    sources=rows('select ocid,source,position+1 record_number,sha256 from raw_record where list_contains(?,ocid) order by ocid',[ids])
    return dict(finding=result,sources=sources,grouping_rules=RULES,inputs=rows('select * from tender where list_contains(?,ocid)',[ids]),**provenance())


@router.get('/discovery/summary')
def summary():
    return dict(families=families(q='',page=1,size=1)['total'],evaluations=evaluations(q='')['total'],reissues=reissues()['total'],featured=family_detail('2021_DAASC_23257') if one("select 1 from tender where tender_id='2021_DAASC_23257_2'") else None)


@router.get('/discovery/date-quality')
def date_quality():
    return rows('select ocid,tender_id,published,closes,opens from tender where closes<published or opens<=published or opens<closes order by tender_id')
