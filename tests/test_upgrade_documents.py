"""Independent arithmetic and bounded extraction tests use only invented records."""
from decimal import Decimal
from io import BytesIO

import pytest
from fastapi import HTTPException

from backend.app import boq, documents


def doc(): return {'fingerprint':'synthetic-fingerprint'}


def item(**changes):
    return dict(description='Synthetic concrete',code='DEMO',specification='M20',quantity='10',unit='m3',rate='100',amount='1000',tax='180',location='Sheet1!2',**changes)


def test_quantity_rate_tax_scope_reconcile_independently():
    a=boq.confirm_rows(doc(),[item()])
    b=boq.confirm_rows(doc(),[{**item(),'quantity':'12','rate':'110','amount':'1320','tax':'237.60'},
      {**item(),'code':'EXTRA','description':'Fixture','quantity':'1','rate':'50','amount':'50','tax':'9'}])
    r=boq.compare(a,b,[{'left':'0','right':'0','confirmed':True}],426.60)
    parts={k:Decimal(v) for k,v in r['components'].items()}
    assert parts==dict(quantity=Decimal(200),unit_rate=Decimal(120),scope=Decimal(50),tax=Decimal('66.60'),item_balance=Decimal(0))
    # An independent end-total calculation, not a repetition of the decomposition.
    assert sum(parts.values())==Decimal('1320')+Decimal('237.60')+Decimal(50)+Decimal(9)-Decimal(1000)-Decimal(180)
    assert Decimal(r['unexplained_balance'])==Decimal('-10.00')


def test_missing_quantities_are_not_invented_and_amount_residual_survives():
    a=boq.confirm_rows(doc(),[{**item(),'quantity':None,'rate':None}])
    b=boq.confirm_rows(doc(),[{**item(),'quantity':None,'rate':None,'amount':'1200','tax':None}])
    r=boq.compare(a,b,[dict(left='0',right='0',confirmed=True)],300)
    assert a[0]['quantity'] is None and a[0]['rate'] is None
    assert r['components']['item_balance']=='200' and r['components']['quantity']=='0'
    assert r['unexplained_balance']=='100' and r['matched'][0]['incomplete']


@pytest.mark.parametrize('change',[{'unit':'kg'},{'specification':'M30'},{'specification':''}])
def test_incompatible_specs_and_units_are_blocked(change):
    a=boq.confirm_rows(doc(),[item()]);b=boq.confirm_rows(doc(),[{**item(),**change}])
    assert boq.suggestions(a,b)==[]
    with pytest.raises(HTTPException): boq.compare(a,b,[dict(left='0',right='0',confirmed=True)],0)


def test_human_confirmation_and_unique_pairing_are_required():
    a=boq.confirm_rows(doc(),[item()])
    assert boq.suggestions(a,a)==[dict(left='0',right='0',confirmed=False)]
    for matches in [[dict(left='0',right='0',confirmed=False)],[dict(left='0',right='0',confirmed=True)]*2]:
        with pytest.raises(HTTPException): boq.compare(a,a,matches,0)


@pytest.mark.parametrize('v',['NaN','Infinity','-1','=A1*B1','bad','1e9999999'])
def test_invalid_boq_numbers_rejected(v):
    with pytest.raises(HTTPException): boq.confirm_rows(doc(),[{**item(),'quantity':v}])


def test_csv_locations_and_utf8():
    d=documents.extract('description,quantity\nकृत्रिम मद,3\n'.encode(),'sample.csv')
    assert d['locations'][1]['location']=='row 2'
    assert d['locations'][1]['values']==['कृत्रिम मद','3'] and not d['confirmed']


def test_xlsx_keeps_sheet_row_and_drops_formulas():
    from openpyxl import Workbook
    b=Workbook();b.active.title='Demo'
    b.active.append(['Description','Amount']);b.active.append(['Synthetic','=1+2'])
    f=BytesIO();b.save(f);b.close()
    d=documents.extract(f.getvalue(),'sample.xlsx')
    assert d['locations'][1]['location']=='Demo!2' and d['locations'][1]['values'][1] is None
    assert d['warnings']


def test_expanded_workbook_limit(monkeypatch):
    import zipfile
    f=BytesIO()
    with zipfile.ZipFile(f,'w') as z:z.writestr('large','x'*100)
    monkeypatch.setitem(documents.LIMITS,'max_expanded_bytes',50)
    with pytest.raises(HTTPException) as e: documents.extract(f.getvalue(),'bomb.xlsx')
    assert e.value.status_code==422


def test_text_pdf_and_scanned_page():
    from pypdf import PdfWriter
    from pypdf.generic import DictionaryObject,NameObject,DecodedStreamObject
    pdf=PdfWriter();page=pdf.add_blank_page(width=300,height=300)
    font=DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Helvetica')})
    page[NameObject('/Resources')]=DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):pdf._add_object(font)})})
    text=DecodedStreamObject();text.set_data(b'BT /F1 12 Tf 30 250 Td (bid_list=2) Tj ET')
    page[NameObject('/Contents')]=pdf._add_object(text)
    f=BytesIO();pdf.write(f)
    d=documents.extract(f.getvalue(),'response.pdf')
    assert d['locations'][0]['page']==1 and documents.candidate_facts(d)[0]['value']==2
    blank=PdfWriter();blank.add_blank_page(width=300,height=300);f=BytesIO();blank.write(f)
    assert 'manual entry' in documents.extract(f.getvalue(),'scan.pdf')['warnings'][0]


@pytest.mark.parametrize('filename,data',[('bad.pdf',b'bad'),('bad.xlsx',b'PKbad'),('bad.csv',b'\xff\x00'),('run.exe',b'MZ'),('empty.csv',b'')])
def test_malformed_unsupported_empty_files(filename,data):
    with pytest.raises(HTTPException): documents.extract(data,filename)


def test_redacted_exports_exclude_document_text_and_contact_fields():
    value=documents.redact(dict(note='Contact demo@example.org or +91 98765 43210',filename='private-name.pdf',locations=['private'],address='private',phone='9999999999',email='x@y.org'))
    assert 'example.org' not in str(value) and '98765' not in str(value)
    assert set(value)=={'note'}
