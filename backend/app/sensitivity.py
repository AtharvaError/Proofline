"""Case-local alternatives evaluated by the existing indicator engine."""
from copy import deepcopy
from datetime import datetime
from math import isfinite

from fastapi import HTTPException

from engine.indicators import ENGINE, RULES, PEER_STATS, fingerprint, peer_key, price_ratio, share_sql
from pipeline.normalize import normalize, add_outside, fiscal_year
from .replay import raw_of, stored, cppp_count, ocp_stage
from .store import one

FIELDS = {
 'F1': {'bid_list','bid_field','bid_cppp'},
 'F2a': {'published','opens','closes'},
 'F2b': {'published','opens','closes'},
 'F3': {'award','estimate'},
 'F4': {'award','estimate'},
 'F7': {'amendment','amendment_reason','amended','ocp_stage'},
}
REQUIRED = {
 'F1':'Certified bidder register and reconciliation of each conflicting count.',
 'F2a':'Dated publication, opening notice and documented extensions.',
 'F2b':'Corrected date notices and records establishing eligibility of the alternative peer group.',
 'F3':'Signed award, estimate and scope or scale documentation.',
 'F4':'Award register with eligible values, independent supplier identities and corrected award counts.',
 'F7':'Certified amendment register and documents linking any replacement tender.',
}


def recalculate(ocid,code,changes,peer_changes=None):
    if code not in ENGINE:
        raise HTTPException(422,'Unknown indicator')
    raw=raw_of(ocid)
    if not raw:
        raise HTTPException(404,'No tender with this ID')
    import json
    rec=normalize(raw['source'],json.loads(raw['raw']))
    facts=add_outside(rec.facts,cppp_count(ocid),ocp_stage(ocid))
    facts=deepcopy(facts)
    original_award,original_estimate=facts['award']['value'],facts['estimate']['value']
    original=stored(ocid,code)[0]
    if set(changes)-FIELDS[code]:
        raise HTTPException(422,'An assumption is not supported for this indicator')
    for key,value in changes.items():
        if key in ('published','opens','closes','amended'):
            try: value=datetime.fromisoformat(str(value)) if value is not None else None
            except ValueError: raise HTTPException(422,'Use an ISO date')
            if value is not None and value.tzinfo is not None:
                raise HTTPException(422,'Use a local portal date without a timezone')
        elif key in ('award','estimate','bid_list','bid_field','bid_cppp'):
            if value is not None and (isinstance(value,bool) or not isinstance(value,(int,float)) or not isfinite(value) or value<0 or value>1e18):
                raise HTTPException(422,'Amounts and counts must be finite nonnegative numbers')
            if key.startswith('bid_') and value is not None and (int(value)!=value or value>100000):
                raise HTTPException(422,'Bidder counts must be whole numbers')
        elif key=='amendment' and value not in (None,'cancelled','re-tendered','cancelled or re-tendered'):
            raise HTTPException(422,'Unsupported amendment kind')
        elif value is not None and (not isinstance(value,str) or len(value)>2000):
            raise HTTPException(422,'Invalid amendment text')
        f=facts.setdefault(key,dict(field=key,label=key,path='Case evidence',source='case'))
        # A corrected scalar must not erase a source multi-award warning.
        f.update(value=value)
        if key!='award' or not isinstance(f.get('raw'),list) or len(f['raw'])<=1:
            f['raw']=changes[key]
    peer=deepcopy(original.get('peer'))
    options=peer_changes or {}
    if code in PEER_STATS:
        allowed={'peer_key'}
        if set(options)-allowed: raise HTTPException(422,'Unsupported peer assumption')
        t=one('select * from tender where ocid=?',[ocid])
        default=peer_key(t['state'],facts['method']['value'],facts['estimate']['value'],fiscal_year(facts['published']['value']))
        key=options.get('peer_key',default)
        peer=one('select * exclude(code) from peer where code=? and key=?',[code,key])
        if 'peer_key' in options:
            if not peer or not key.startswith(t['state']+' | '+str(facts['method']['value'])+' | '):
                raise HTTPException(422,'Alternative peers must exist and share state and procurement method')
    elif code=='F4':
        if peer is None:
            peer=one(f'select * exclude(ocid) from ({share_sql("win","tender")}) where ocid=?',[ocid])
        if set(options)-{'additional_spending','additional_awards','separated_supplier_value','separated_wins'}:
            raise HTTPException(422,'Unsupported supplier-share assumption')
        for k,v in options.items():
            if isinstance(v,bool) or not isinstance(v,(int,float)) or not isfinite(v) or v<0 or v>1e18 or (k.endswith('awards') or k.endswith('wins')) and int(v)!=v:
                raise HTTPException(422,'Invalid supplier-share assumption')
        if peer:
            if 'award' in changes or 'estimate' in changes:
                new,estimate=facts['award']['value'],facts['estimate']['value']
                old_eligible=original_award is not None and original_award>0 and (not original_estimate or price_ratio(original_award,original_estimate,1) is not None)
                new_eligible=new is not None and new>0 and (not estimate or price_ratio(new,estimate,1) is not None)
                delta=(new if new_eligible else 0)-(original_award if old_eligible else 0)
                peer['won']+=delta
                peer['total']+=delta
                peer['n']+=int(bool(new_eligible))-int(bool(old_eligible))
                peer['wins']+=int(bool(new_eligible))-int(bool(old_eligible))
            removed=options.get('separated_supplier_value',0)
            wins=options.get('separated_wins',0)
            if removed>peer['won'] or wins>peer['wins']:
                raise HTTPException(422,'Separated identity exceeds recorded supplier totals')
            if bool(removed)!=bool(wins):
                raise HTTPException(422,'Identity separation requires both eligible value and win count')
            if options.get('additional_spending',0)>0 and options.get('additional_awards',0)<1:
                raise HTTPException(422,'Additional spending must include at least one eligible award')
            peer.update(total=peer['total']+options.get('additional_spending',0),n=peer['n']+options.get('additional_awards',0),won=peer['won']-removed,wins=peer['wins']-wins)
    elif options:
        raise HTTPException(422,'This indicator has no peer assumptions')
    revised=ENGINE[code](facts,peer)
    revised['fingerprint']=fingerprint(revised)
    before,after=original.get('value'),revised.get('value')
    out=dict(ocid=ocid,code=code,original=original,recalculated=revised,changes=changes,peer_changes=options,
      difference=after-before if before is not None and after is not None else None,state_changed=original['state']!=revised['state'],
      evidence_required=REQUIRED[code],hypothetical=True,public_evidence_unchanged=True)
    if code=='F4' and peer:
        rule=RULES[code]
        out['boundary']=dict(additional_spending=max(0,peer['won']/rule['threshold']-peer['total']),threshold=rule['threshold'],
          min_awards=rule['min_awards'],additional_awards_for_minimum=max(0,rule['min_awards']-peer['n']),
          min_wins=rule['min_wins'],supplier_wins=peer['wins'],wins_requirement_met=peer['wins']>=rule['min_wins'],
          formula='max(0, supplier value / threshold - total eligible spending)')
    return out
