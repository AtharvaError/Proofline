"""Versioned exploratory datasets, separate from the six indicator states.

The same SQL is used by the pipeline and API. All identifiers are supplied by
the application; search text and reviewer exclusions are always parameters.
"""
import hashlib
from pathlib import Path

import yaml

CONFIG = Path(__file__).parents[1] / 'config' / 'investigations.yaml'
RULES = yaml.safe_load(CONFIG.read_text(encoding='utf-8'))
RULE_SHA = hashlib.sha256(CONFIG.read_bytes().replace(b'\r\n', b'\n')).hexdigest()


def date_problems(t):
    problems = []
    for a, b in [('published', 'closes'), ('published', 'opens'), ('closes', 'opens')]:
        if t.get(a) and t.get(b) and t[b] < t[a]:
            problems.append(f'{b} precedes {a}')
    return problems


def membership_sql():
    words = int(RULES['families']['title_words'])
    fields={'source':'source','buyer':'buyer_id','tender_id_prefix':'batch','procurement_method':'method','category':'category','normalized_title_prefix':'title_prefix','estimated_amount':'cast(estimate as varchar)','common_closing_date':'cast(cast(closes as date) as varchar)'}
    grouping=', '.join(fields[key] for key in RULES['families']['group_by'])
    return f"""with keys as (
      select *, regexp_replace(tender_id, '_[0-9]+$', '') batch,
        array_to_string(list_slice(string_split(trim(regexp_replace(lower(title), '[^a-z0-9]+', ' ', 'g')), ' '), 1, {words}), ' ') title_prefix
      from tender), grouped as (
      select *, concat_ws('|', {grouping}) grouping_key
      from keys where source is not null and buyer_id is not null and batch <> tender_id and method is not null and category is not null and title_prefix <> '' and estimate > 0 and closes is not null),
      candidates as (select *, count(*) over(partition by grouping_key) members, count(distinct grouping_key) over(partition by batch) variants from grouped)
      select *, case when variants = 1 then batch else batch || '-' || substr(sha256(grouping_key),1,10) end family_id
      from candidates where members >= {int(RULES['families']['min_members'])}"""


def evaluations_sql():
    near = float(RULES['evaluations']['near_estimate_fraction'])
    return f"""with b as materialized (select b.*, t.source, t.buyer_id, t.category, t.method, t.estimate, t.tender_id,
       regexp_replace(t.tender_id, '_[0-9]+$', '') batch,
       t.published publication, t.closes closing, t.opens opening,
       count(*) over(partition by b.ocid, b.name_raw) duplicates, n.kind, n.caution
       from bid b join tender t using(ocid) join name n on n.name_raw=b.name_raw and n.source=t.source),
       eligible as materialized (select * from b where duplicates=1 and kind='firm' and caution is null and estimate > 0
         and publication is not null and closing is not null and opening is not null and category is not null and method is not null)
       select 'evaluation-' || substr(sha256(concat_ws('|', a.ocid,z.ocid,a.name_raw)),1,24) id,
         a.batch, a.name_raw firm, a.ocid rejected_ocid, z.ocid accepted_ocid, a.tender_id rejected_tender, z.tender_id accepted_tender,
         a.status rejected_stage, z.status accepted_stage, a.estimate rejected_estimate, z.estimate accepted_estimate,
         case when a.estimate=z.estimate then 'IDENTICAL' when abs(a.estimate-z.estimate)/greatest(a.estimate,z.estimate) <= {near} then 'WITHIN_5_PERCENT' else 'LARGER_OR_UNKNOWN' end estimate_comparison,
         a.publication, a.closing, a.opening
       from eligible a join eligible z on a.name_raw=z.name_raw and a.source=z.source and a.buyer_id=z.buyer_id
         and a.batch=z.batch and a.category=z.category and a.method=z.method
         and a.publication=z.publication and a.closing=z.closing and a.opening=z.opening and a.ocid<>z.ocid
       where a.status='Rejected-Technical' and z.status in ('Accepted-Technical','Accepted-Finance','Accepted-Financial','Accepted-AOC')"""


def reissues_sql():
    return """select 'reissue-' || substr(sha256(r.ocid || r.next_ocid),1,24) id,
      r.ocid original_ocid, r.next_ocid replacement_ocid, a.tender_id original_tender, b.tender_id replacement_tender,
      a.title original_title, b.title replacement_title, a.buyer original_buyer, b.buyer replacement_buyer,
      a.method original_method, b.method replacement_method, a.estimate original_estimate, b.estimate replacement_estimate,
      a.published original_publication, a.amended cancellation, b.published replacement_publication,
      a.closes original_closing, b.closes replacement_closing, a.opens original_opening, b.opens replacement_opening,
      date_diff('day', cast(a.amended as date), cast(b.published as date)) gap_days,
      a.clear_days original_scheduled_clear_days, b.clear_days replacement_clear_days,
      date_diff('day', cast(a.published as date),cast(a.amended as date)) elapsed_until_cancellation,
      coalesce(s.state='TRIGGERED',false) f2a_triggered
      from reissue r join tender a on a.ocid=r.ocid join tender b on b.ocid=r.next_ocid
      left join state_of s on s.ocid=b.ocid and s.code='F2a'"""


def build(con, folder, stamp):
    """Write additive derived Parquet files; original records and tiers stay intact."""
    for name in ('tender','bid','name','reissue'):
        con.execute(f"create or replace temp view {name} as select * from '{(folder / (name+'.parquet')).as_posix()}'")
    con.execute(f"create or replace temp view state_of as select ocid,code,state from '{(folder / 'indicator.parquet').as_posix()}'")
    for name, sql in [('family_membership',membership_sql()),('evaluation_comparison',evaluations_sql()),('reissue_timing',reissues_sql())]:
        con.execute(f"copy (select *, '{RULES['version']}' rule_version, '{RULE_SHA}' rules_sha256, timestamp '{stamp}' processed_at from ({sql})) to '{(folder/(name+'.parquet')).as_posix()}' (format parquet, compression zstd)")
    con.execute(f"copy (select family_id, any_value(batch) batch, count(*) members, '{RULES['version']}' rule_version, '{RULE_SHA}' rules_sha256, timestamp '{stamp}' processed_at from '{(folder/'family_membership.parquet').as_posix()}' group by 1) to '{(folder/'project_family.parquet').as_posix()}' (format parquet)")
