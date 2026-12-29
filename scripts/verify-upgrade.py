"""Reproduce the six-feature release's numerical examples without a web server."""
import json
import sys
from decimal import Decimal
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from backend.app.discovery import family_detail,evaluations,reissues
from backend.app.store import one,rows

family=family_detail('2021_DAASC_23257')
leader=family['complete']['suppliers'][0]
assert (family['complete']['tenders'],family['complete']['recorded_awards'],leader['wins'],family['complete']['missing_outcomes'],family['inconsistent_dates'])==(17,14,10,3,8)
assert (family['consistent']['tenders'],family['consistent']['recorded_awards'],family['consistent']['suppliers'][0]['wins'])==(9,7,5)
assert round(leader['value_share']*100,1)==71.2 and round(leader['annual'][0]['share']*100,1)==8.8
evaluation=evaluations(q='')
assert (evaluation['total'],evaluation['batches'],evaluation['identical_estimates'])==(17,8,7)
reissue=reissues()
assert reissue['total']==16
example=next(r for r in reissue['items'] if r['original_tender']=='2022_APDCL_25618_1')
assert (example['original_scheduled_clear_days'],example['gap_days'],example['replacement_clear_days'])==(32,93,7)
awards=rows("select tender_id,award_value from tender where tender_id in ('2021_DAASC_23257_2','2021_DAASC_23257_16') order by tender_id")
values={r['tender_id']:Decimal(str(r['award_value'])) for r in awards}
difference=values['2021_DAASC_23257_16']-values['2021_DAASC_23257_2']
assert difference==Decimal('791831.01')
print(json.dumps(dict(family=family['id'],tenders=17,recorded_awards=14,largest_supplier_wins=10,family_value_share=leader['value_share'],annual_buyer_share=leader['annual'][0]['share'],inconsistent_dates=8,date_consistent_tenders=9,evaluation_pairs=evaluation['total'],evaluation_batches=evaluation['batches'],identical_estimate_pairs=evaluation['identical_estimates'],reissue_candidates=reissue['total'],original_scheduled_days=32,republication_gap_days=93,replacement_days=7,unexplained_award_difference=str(difference)),indent=2))
