"""Confirmed item comparisons with a reconciled, ordered price decomposition."""
import re
from decimal import Decimal, InvalidOperation

from fastapi import HTTPException


def number(v,optional=False):
    if v in ('',None) and optional: return None
    try:
        d=Decimal(str(v).replace(',',''))
        if not d.is_finite() or d<0 or d>Decimal('1e18'): raise InvalidOperation
        return d
    except (InvalidOperation,ValueError): raise HTTPException(422,'BOQ values must be finite nonnegative numbers')


def norm(v): return re.sub(r'\s+',' ',str(v or '').strip().casefold())


def confirm_rows(document,items):
    if len(items)>5000: raise HTTPException(422,'Too many BOQ rows')
    out=[]
    for i,item in enumerate(items):
        if not item.get('location') or not item.get('description') or not item.get('unit'):
            raise HTTPException(422,'Description, unit and source location are required for every row')
        if len(str(item))>10000: raise HTTPException(422,'BOQ row is too large')
        row={k:str(item.get(k,'') or '') for k in ('code','description','specification','unit','location')}
        row['id']=str(i)
        for field in ('quantity','rate','amount','tax'):
            n=number(item.get(field),optional=True)
            row[field]=str(n) if n is not None else None
        # No missing quantities or rates are invented from a recorded total.
        if row['amount'] is None and row['quantity'] is not None and row['rate'] is not None:
            row['amount']=str(Decimal(row['quantity'])*Decimal(row['rate']))
            row['amount_calculated']=True
        row['fingerprint']=document['fingerprint']
        out.append(row)
    return out


def compatible(a,b):
    # Incomplete specifications can be manually resolved by updating the confirmed rows.
    return norm(a['unit'])==norm(b['unit']) and norm(a['specification'])==norm(b['specification']) and bool(norm(a['specification']))


def suggestions(left,right):
    return [dict(left=a['id'],right=b['id'],confirmed=False) for a in left for b in right if compatible(a,b) and
      ((a['code'] and norm(a['code'])==norm(b['code'])) or norm(a['description'])==norm(b['description']))]


def compare(left,right,matches,observed_difference):
    used_a,used_b=set(),set()
    totals={k:Decimal(0) for k in ('quantity','unit_rate','scope','tax','item_balance')}
    details=[]
    a_rows={r['id']:r for r in left}; b_rows={r['id']:r for r in right}
    for match in matches:
        a,b=a_rows.get(str(match.get('left'))),b_rows.get(str(match.get('right')))
        if not a or not b or a['id'] in used_a or b['id'] in used_b or not match.get('confirmed'):
            raise HTTPException(422,'Every match must be confirmed, unique and refer to existing rows')
        if not compatible(a,b): raise HTTPException(422,'Incompatible or unspecified units/specifications cannot be compared')
        used_a.add(a['id']);used_b.add(b['id'])
        amounts=[number(r.get(k),True) for r in (a,b) for k in ('quantity','rate','amount','tax')]
        qa,ra,aa,ta,qb,rb,ab,tb=amounts
        q=(qb-qa)*ra if all(v is not None for v in (qa,qb,ra)) else Decimal(0)
        rate=qb*(rb-ra) if all(v is not None for v in (qb,ra,rb)) else Decimal(0)
        tax=tb-ta if ta is not None and tb is not None else Decimal(0)
        balance=(ab-aa)-q-rate if aa is not None and ab is not None else Decimal(0)
        totals['quantity']+=q;totals['unit_rate']+=rate;totals['tax']+=tax;totals['item_balance']+=balance
        details.append(dict(left=a,right=b,quantity=str(q),unit_rate=str(rate),tax=str(tax),item_balance=str(balance),incomplete=any(v is None for v in amounts)))
    unmatched=[]
    for sign,rs,used in [(-1,left,used_a),(1,right,used_b)]:
        for r in rs:
            if r['id'] not in used:
                unmatched.append(dict(side='left' if sign<0 else 'right',row=r))
                amount=number(r.get('amount'),True)
                tax=number(r.get('tax'),True)
                if amount is not None: totals['scope']+=sign*amount
                if tax is not None: totals['tax']+=sign*tax
    observed=Decimal(str(observed_difference)) if observed_difference is not None else None
    explained=sum(totals.values())
    return dict(components={k:str(v) for k,v in totals.items()},compared_difference=str(explained),observed_difference=str(observed) if observed is not None else None,
      unexplained_balance=str(observed-explained) if observed is not None else None,matched=details,unmatched=unmatched,
      formula='Quantity: (qB-qA)*rA; rate: qB*(rB-rA); amount residual: (amountB-amountA)-quantity-rate; plus scope and tax.',
      tax_convention='Confirmed amounts exclude tax; tax is an absolute amount, not a percentage. Missing tax stays unresolved.')
