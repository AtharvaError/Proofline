"""Full-data acceptance and case API tests, isolated from the user's SQLite file."""
import sqlite3
from decimal import Decimal
from pathlib import Path

import pytest

from tests.test_api import api,get,one,rows
from backend.app import cases,discovery
from backend.app.sensitivity import recalculate
from engine.indicators import RULES

FAMILY='2021_DAASC_23257'
OFFICE='ocds-f5kvwu-2021_DAASC_23257_2'
ROAD='ocds-f5kvwu-2022_PWD_26636_1'


@pytest.fixture(autouse=True)
def private_db(tmp_path,monkeypatch):
    monkeypatch.setattr(cases,'FILE',tmp_path/'cases.sqlite')


def post(path,body=None,code=201):
    r=api.post(path,json=body)
    assert r.status_code==code,r.text
    return r.json()


def create(): return '/api/cases/'+str(post('/api/cases',{'title':'Synthetic upgrade test'})['id'])


def upload(case,data=b'bid_list=2\nbid_field=2\nbid_cppp=2\n',name='synthetic-response.txt'):
    r=api.post(case+'/documents',params={'filename':name},content=data,headers={'content-type':'application/octet-stream'})
    assert r.status_code==201,r.text
    return r.json()


def test_family_acceptance_and_independent_denominators():
    f=get('/api/families/'+FAMILY)
    assert (len(f['members']),f['complete']['recorded_awards'],f['complete']['missing_outcomes'],f['inconsistent_dates'])==(17,14,3,8)
    assert (f['consistent']['tenders'],f['consistent']['recorded_awards'],f['consistent']['suppliers'][0]['wins'])==(9,7,5)
    s=f['complete']['suppliers'][0]
    awards=rows('select a.value from award a join tender t using(ocid) where starts_with(tender_id,?)',[FAMILY+'_'])
    total=sum(Decimal(str(a['value'])) for a in awards)
    assert Decimal(str(f['complete']['total_eligible_value']))==total
    assert s['wins']==10 and s['count_share']==pytest.approx(10/14)
    assert s['value_share']==pytest.approx(float(Decimal('42542919.66')/total))
    annual=s['annual'][0]
    independent=one('select sum(cast(w.counted as decimal(18,2))) total from win w join tender t using(ocid) where t.buyer_id=? and t.fy=?',[f['members'][0]['buyer_id'],annual['fy']])['total']
    assert annual['total']==float(independent)
    assert round(s['value_share']*100,1)==71.2 and round(annual['share']*100,1)==8.8
    assert all(m['grouping_decision'] and m['ocid'] for m in f['members'])
    search=get('/api/families',q='Duni- Pathorighat')
    assert next(x for x in search['items'] if x['id']==FAMILY)['members']==17


def test_evaluation_acceptance_and_exact_names_schedules():
    e=get('/api/evaluations')
    assert (e['total'],e['batches'],e['identical_estimates'])==(17,8,7)
    family=[r for r in e['items'] if r['batch']==FAMILY]
    assert len(family)==4 and {r['firm'] for r in family}=={'NORTH EAST ENTERPRISE'}
    for r in e['items']:
        ts=rows('select * from tender where ocid in (?,?)',[r['accepted_ocid'],r['rejected_ocid']])
        assert all(ts[0][k]==ts[1][k] for k in ('source','buyer_id','category','method','published','closes','opens'))
        for o in (r['accepted_ocid'],r['rejected_ocid']):
            assert one('select count(*) n from bid where ocid=? and name_raw=?',[o,r['firm']])['n']==1
    assert get('/api/findings/'+family[0]['id']+'/replay')['sources']


def test_reissue_acceptance_independent_date_subtraction():
    from datetime import datetime
    r=get('/api/reissues')
    assert r['total']==16
    x=next(x for x in r['items'] if x['original_tender']=='2022_APDCL_25618_1')
    assert x['replacement_tender']=='2022_APDCL_26015_2'
    assert (x['original_scheduled_clear_days'],x['gap_days'],x['replacement_clear_days'])==(32,93,7)
    assert x['original_estimate']==493219332 and x['elapsed_until_cancellation']==2
    delta=lambda a,b:(datetime.fromisoformat(b).date()-datetime.fromisoformat(a).date()).days
    assert delta(x['cancellation'],x['replacement_publication'])==93
    assert delta(x['original_publication'],x['original_opening'])-1==32
    assert delta(x['replacement_publication'],x['replacement_opening'])-1==7


def test_findings_save_replay_exclusion_and_review():
    c=create();f=get('/api/families/'+FAMILY)
    exclude=[m['ocid'] for m in f['members'] if m['date_problems']]
    saved=post(c+'/findings',dict(finding_id='family:'+FAMILY,excluded=exclude))
    assert saved['snapshot']['finding']['complete']['tenders']==17
    assert saved['snapshot']['finding']['reviewed']['tenders']==9
    assert len(saved['snapshot']['sources'])==17
    p=c+'/findings/'+str(saved['id'])
    assert api.patch(p,json=dict(outcome='Partially resolved',note='Awaiting evaluation sheets')).status_code==200
    assert get(p)['review_history'][0]['note']=='Awaiting evaluation sheets'
    assert get(c+'/workspace')['findings'][0]['snapshot']==saved['snapshot']


@pytest.mark.parametrize('code',list(RULES))
def test_unchanged_scenarios_preserve_all_six_results(code):
    r=recalculate(OFFICE,code,{})
    assert r['original']['state']==r['recalculated']['state']
    assert r['original']['value']==r['recalculated']['value']
    assert r['difference'] in (None,0) and r['hypothetical']


def test_sensitivity_conflicting_counts_date_extensions_scale_and_f7():
    r=recalculate(ROAD,'F1',dict(bid_list=2,bid_field=2,bid_cppp=2))
    assert r['original']['reason']=='CONFLICT' and r['recalculated']['state']=='NOT_TRIGGERED'
    r=recalculate(ROAD,'F2a',dict(opens='2022-09-30T12:00:00'))
    assert r['recalculated']['state']=='NOT_TRIGGERED' and r['difference']>0
    r=recalculate(OFFICE,'F3',dict(award=1))
    assert r['recalculated']['state']=='CANNOT_COMPUTE'
    r=recalculate(OFFICE,'F7',dict(amendment='re-tendered',amended='2021-11-16T12:00:00'))
    assert r['recalculated']['state']=='TRIGGERED'


def test_f4_boundary_and_identity_separation():
    o=one("select ocid from indicator where code='F4' and state='TRIGGERED' limit 1")['ocid']
    original=recalculate(o,'F4',{})
    p=original['original']['peer'];threshold=RULES['F4']['threshold']
    expected=max(0,p['won']/threshold-p['total'])
    assert original['boundary']['additional_spending']==pytest.approx(expected)
    r=recalculate(o,'F4',{},dict(additional_spending=expected+1,additional_awards=1))
    assert r['recalculated']['state']=='NOT_TRIGGERED'
    r=recalculate(o,'F4',{},dict(separated_supplier_value=p['won'],separated_wins=p['wins']))
    assert not r['boundary']['wins_requirement_met'] and r['recalculated']['state']=='NOT_TRIGGERED'


def test_invalid_scenarios_fail_without_saving():
    c=create()
    for body in [dict(ocid=OFFICE,code='F1',changes={'award':3}),dict(ocid=OFFICE,code='F1',changes={'bid_list':-1}),dict(ocid=OFFICE,code='F2a',changes={'opens':'bad'}),dict(ocid=OFFICE,code='F2b',peer_changes={'peer_key':'invented'})]:
        post(c+'/scenarios',body,422)
    assert get(c+'/scenarios')==[]


def test_document_fact_review_correction_reversal_export_and_immutability():
    before=one('select fingerprint from indicator where ocid=? and code=?',[OFFICE,'F1'])['fingerprint']
    c=create();d=upload(c)
    assert d['synthetic'] and (cases.FILE.parent/'documents'/d['fingerprint']).exists()
    facts=get(c+'/facts')
    assert len(facts)==3 and all(f['review']=='PENDING' for f in facts)
    body=dict(ocid=OFFICE,code='F1',fact_ids=[f['id'] for f in facts],outcome='Finding revised',note='Synthetic response for demonstration only; certified records still needed')
    post(c+'/corrections',body,409)
    for f in facts: assert api.patch(c+'/facts/'+str(f['id']),json=dict(review='ACCEPTED')).status_code==200
    corrected=post(c+'/corrections',body)
    assert corrected['synthetic'] and corrected['result']['recalculated']['state']=='NOT_TRIGGERED'
    assert all(x['fingerprint']==d['fingerprint'] and x['location'] for x in corrected['citations'])
    assert api.patch(c+'/facts/'+str(facts[0]['id']),json=dict(review='REJECTED')).status_code==409
    reversed=post(c+'/corrections/'+str(corrected['id'])+'/reverse',None,200)
    assert not reversed['active']
    assert reversed['after_reversal']['original']['state']==reversed['after_reversal']['recalculated']['state']
    exported=get(c+'/export')
    assert exported['workspace']['corrections'][0]['citations']
    assert exported['history'] and 'locations' not in exported['workspace']['documents'][0]
    assert one('select fingerprint from indicator where ocid=? and code=?',[OFFICE,'F1'])['fingerprint']==before
    assert get(c)['log_check']['ok']
    assert api.delete(c).status_code==200
    assert not (cases.FILE.parent/'documents'/d['fingerprint']).exists()


def test_shared_file_survives_other_case_reference_and_scope_is_enforced():
    a,b=create(),create();da=upload(a);db=upload(b)
    assert da['fingerprint']==db['fingerprint']
    assert api.get(b+'/documents/'+str(da['id'])).status_code==404
    assert api.delete(a).status_code==200
    assert (cases.FILE.parent/'documents'/da['fingerprint']).exists()
    assert api.delete(b).status_code==200
    assert not (cases.FILE.parent/'documents'/da['fingerprint']).exists()


def test_boq_genuine_difference_before_upload_and_synthetic_demo_separation():
    c=create();missing=post(c+'/boq/compare',{})
    assert missing['unexplained_balance']=='791831.01'
    root=Path(__file__).parents[1]/'docs'/'demo'
    docs=[]
    for name in ('synthetic-office-2.csv','synthetic-office-16.csv'):
        d=upload(c,(root/name).read_bytes(),name)
        r=api.post(c+'/documents/'+str(d['id'])+'/review',json=dict(mapping={k:i for i,k in enumerate(('code','description','specification','quantity','unit','rate','amount','tax'))},confirmed=True))
        assert r.status_code==200,r.text
        docs.append(r.json())
    result=post(c+'/boq/compare',dict(left_document=docs[0]['id'],right_document=docs[1]['id'],matches=[dict(left='0',right='0',confirmed=True),dict(left='1',right='1',confirmed=True)]))
    assert result['synthetic'] and result['genuine_unexplained_difference']=='791831.01'
    assert Decimal(result['compared_difference'])==Decimal('483.80')
    assert Decimal(result['unexplained_balance'])+sum(Decimal(v) for v in result['components'].values())==Decimal('791831.01')


def test_rti_draft_neutral_dates_and_response_document():
    c=create();r=post(c+'/requests',dict(finding_id='family:'+FAMILY))
    assert 'certified copies' in r['draft'] and 'corrupt' not in r['draft'].lower()
    path=c+'/requests/'+str(r['id'])
    assert api.patch(path,json=dict(submitted='2026-12-01',responded='2026-11-30')).status_code==422
    d=upload(c)
    assert api.patch(path,json=dict(submitted='2026-12-01',responded='2026-12-20',document_id=d['id'])).status_code==200
    assert get(path)['outcome']=='Evidence received'


def test_existing_cases_survive_additive_migration():
    with sqlite3.connect(cases.FILE) as con:
        con.executescript(cases.SCHEMA.split('create table if not exists investigation_records')[0])
        con.execute("insert into cases(title,created,updated,note) values('Old saved case','2025','2025','Kept')")
    assert get('/api/cases/1')['note']=='Kept'
    post('/api/cases/1/scenarios',dict(ocid=OFFICE,code='F1',changes={}))
    assert get('/api/cases/1')['title']=='Old saved case'


def test_foreign_webpage_cannot_upload_documents_or_change_cases():
    c=create()
    for headers in [{'origin':'https://unrelated.example','content-type':'text/plain'}, {'origin':'null','content-type':'text/plain'}, {'sec-fetch-site':'cross-site'}]:
        r=api.post(c+'/documents?filename=unwanted.txt',content=b'bid_list=2',headers=headers)
        assert r.status_code==403
    assert get(c+'/documents')==[]


def test_in_case_exclusions_and_reviewed_amounts_recalculate_saved_family():
    c=create();f=post(c+'/findings',dict(finding_id='family:'+FAMILY))
    target=c+'/findings/'+str(f['id'])
    assert api.patch(target,json=dict(excluded=[OFFICE],note='Verify membership')).status_code==200
    w=get(c+'/workspace');current=w['findings'][0]['current']
    assert current['reviewed']['tenders']==16 and current['complete']['tenders']==17
    assert current['reviewed']['total_eligible_value']==pytest.approx(59741919.66-3606806.39)
    assert api.patch(target,json=dict(excluded=['not-a-member'])).status_code==422
    assert api.patch(target,json=dict(excluded=[])).status_code==200
    d=upload(c,b'award=4000000\n','reviewed-response.txt')
    fact=get(c+'/facts')[0]
    api.patch(c+'/facts/'+str(fact['id']),json=dict(review='ACCEPTED'))
    corr=post(c+'/corrections',dict(ocid=OFFICE,code='F3',fact_ids=[fact['id']],outcome='Finding revised',note='Reviewed amount in source response'))
    w=get(c+'/workspace');current=w['findings'][0]['current']
    assert not corr['synthetic'] and not corr['result']['hypothetical']
    assert current['reviewed']['total_eligible_value']==pytest.approx(59741919.66-3606806.39+4000000)
    assert w['findings'][0]['snapshot']==f['snapshot']
    post(c+'/corrections/'+str(corr['id'])+'/reverse',None,200)
    assert get(c+'/workspace')['findings'][0]['current']['reviewed']['total_eligible_value']==pytest.approx(59741919.66)


def test_reversal_recomputes_current_result_with_other_corrections_active():
    c=create();upload(c)
    facts=get(c+'/facts')
    for f in facts: api.patch(c+'/facts/'+str(f['id']),json=dict(review='ACCEPTED'))
    first=post(c+'/corrections',dict(ocid=OFFICE,code='F1',fact_ids=[f['id'] for f in facts],outcome='Finding revised',note='First synthetic response'))
    upload(c,b'bid_list=3\nbid_field=3\nbid_cppp=3','synthetic-response-2.txt')
    new=[f for f in get(c+'/facts') if f['id'] not in first['fact_ids']]
    for f in new: api.patch(c+'/facts/'+str(f['id']),json=dict(review='ACCEPTED'))
    second=post(c+'/corrections',dict(ocid=OFFICE,code='F1',fact_ids=[f['id'] for f in new],outcome='Finding revised',note='Second synthetic response'))
    post(c+'/corrections/'+str(second['id'])+'/reverse',None,200)
    current=get(c+'/workspace')['current_revisions'][0]
    assert current['recalculated']['value']==2 and current['active_corrections']==[first['id']]
    assert get(c+'/export')['workspace']['current_revisions'][0]['recalculated']['value']==2


def test_bug_regressions_all_search_words_all_winners_agreed_counts_and_quality():
    title='Construction of ADO Office Building under APART at FTS, Patboushi'
    assert get('/api/tenders',q=title)['total']==1
    assert get('/api/tenders',q=title.replace('FTS, Patboushi','zznonexistent'))['total']==0
    assert get('/api/tenders',q='2021_HFWD_21610_1',supplier='M B Traders')['total']==1
    assert get('/api/tenders',q='2022_PWD_26636_1',bidders=1)['total']==0
    assert get('/api/tenders',q='2018_AEGCL_7923_1',bidders=1)['total']==1
    for status in ('CONFLICT','INVALID'):
        assert get('/api/tenders',q='2021_BoTC_23178_1',quality=status)['total']==1
    assert get('/api/tenders',q='2021_BoTC_23178_1',quality='CLEAR')['total']==0
    assert get('/api/tenders/ocds-f5kvwu-2022_GMC_24485_30')['date_problems']
