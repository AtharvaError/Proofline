"""Synthetic edge cases exercise the actual derived SQL independently of Assam."""
from datetime import datetime,timedelta

import duckdb
import pyarrow as pa
import pytest

from pipeline.investigations import membership_sql,evaluations_sql


def tender(i,**changes):
    return dict(ocid=f'synthetic-{i}',source='synthetic',buyer_id='B1',tender_id=f'2021_DEMO_123_{i}',title='Construction of synthetic office building with standard water supply and electrical work at site '+str(i),method='open',category='Works',estimate=1000.0,published=datetime(2021,1,1,12),closes=datetime(2021,1,10,12),opens=datetime(2021,1,11,12),**changes)


def test_family_grouping_explains_each_member_and_keeps_only_matches():
    ts=[tender(1),tender(2),{**tender(3),'closes':datetime(2021,1,9,12)},{**tender(4),'estimate':2000.0},{**tender(5),'buyer_id':'B2'},{**tender(6),'title':'Supply of unrelated synthetic equipment'}]
    with duckdb.connect() as con:
        con.register('tender',pa.Table.from_pylist(ts))
        r=con.sql(membership_sql()).to_arrow_table().to_pylist()
        assert {x['ocid'] for x in r}=={'synthetic-1','synthetic-2'}
        assert {x['members'] for x in r}=={2}
        assert all(len({x[k] for x in r})==1 for k in ('source','buyer_id','batch','method','category','title_prefix','estimate','closes'))


@pytest.mark.parametrize('problem',['none','duplicate','person','ambiguous','different_schedule','different_name','missing_estimate'])
def test_evaluation_exact_name_and_schedule_exclusions(problem):
    ts=[tender(1),tender(2)]
    bids=[dict(ocid='synthetic-1',name_raw='Synthetic Company Ltd',status='Rejected-Technical'),dict(ocid='synthetic-2',name_raw='Synthetic Company Ltd',status='Accepted-Finance')]
    names=[dict(name_raw='Synthetic Company Ltd',source='synthetic',kind='firm',caution=None)]
    if problem=='duplicate':bids.append(dict(bids[0]))
    if problem=='person':names[0]['kind']='person'
    if problem=='ambiguous':names[0]['caution']='SHORT_NAME'
    if problem=='different_schedule':ts[1]['published']+=timedelta(minutes=1)
    if problem=='different_name':
        bids[1]['name_raw']='Synthetic Co Ltd'
        names.append(dict(names[0],name_raw='Synthetic Co Ltd'))
    if problem=='missing_estimate':ts[0]['estimate']=None
    with duckdb.connect() as con:
        con.register('tender',pa.Table.from_pylist(ts));con.register('bid',pa.Table.from_pylist(bids));con.register('name',pa.Table.from_pylist(names))
        r=con.execute(evaluations_sql()).fetchall()
        assert len(r)==(1 if problem=='none' else 0)
