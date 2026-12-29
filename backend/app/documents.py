"""Bounded local extraction. Never evaluates formulas, macros, or PDF scripts."""
import csv
import hashlib
import io
import re
import zipfile
from pathlib import Path

from fastapi import HTTPException

from pipeline.investigations import RULES

LIMITS=RULES['documents']


def extract(data,filename):
    suffix=Path(filename).suffix.lower()
    if suffix not in ('.csv','.xlsx','.pdf','.txt'):
        raise HTTPException(415,'Supported documents: CSV, XLSX, text PDF and TXT. Scans use manual entry.')
    if not data or len(data)>LIMITS['max_bytes']:
        raise HTTPException(413,'Document is empty or exceeds the 10 MiB limit')
    locations=[]
    warnings=[]
    try:
        if suffix=='.xlsx':
            import openpyxl
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if sum(f.file_size for f in z.infolist())>LIMITS['max_expanded_bytes'] or len(z.infolist())>10000:
                    raise ValueError('Expanded workbook is too large')
                if any('vbaproject' in f.filename.lower() or 'externallinks/' in f.filename.lower() for f in z.infolist()):
                    raise ValueError('Macros and external workbook links are not supported')
            book=openpyxl.load_workbook(io.BytesIO(data),read_only=True,data_only=False,keep_links=False)
            try:
                for sheet in book:
                    for i,row in enumerate(sheet.iter_rows(),1):
                        if len(locations)>=LIMITS['max_rows'] or len(row)>200:
                            raise ValueError('Workbook exceeds row or column limits')
                        values=[None if c.data_type=='f' else c.value for c in row]
                        if any(c.data_type=='f' for c in row): warnings.append(f'{sheet.title} row {i}: formula excluded; enter a verified value manually')
                        locations.append(dict(location=f'{sheet.title}!{i}',sheet=sheet.title,row=i,values=values))
            finally: book.close()
        elif suffix=='.pdf':
            if not data.startswith(b'%PDF-'): raise ValueError('Invalid PDF signature')
            from pypdf import PdfReader
            pdf=PdfReader(io.BytesIO(data),strict=True)
            if pdf.is_encrypted or len(pdf.pages)>LIMITS['max_pages']:
                raise ValueError('Encrypted PDF or page limit exceeded')
            for i,page in enumerate(pdf.pages,1):
                text=page.extract_text() or ''
                for line_no,line in enumerate(text.splitlines(),1):
                    locations.append(dict(location=f'page {i}, line {line_no}',page=i,line=line_no,values=[line]))
                    if len(locations)>LIMITS['max_rows']: raise ValueError('PDF exceeds extraction limit')
            if not locations: warnings.append('No readable text. Scanned pages require manual entry.')
        else:
            text=data.decode('utf-8-sig')
            if '\x00' in text: raise ValueError('Binary content is not text')
            source=csv.reader(io.StringIO(text)) if suffix=='.csv' else ([s] for s in text.splitlines())
            for i,row in enumerate(source,1):
                if i>LIMITS['max_rows'] or len(row)>200: raise ValueError('Document exceeds row or column limits')
                locations.append(dict(location=f'row {i}' if suffix=='.csv' else f'line {i}',row=i,values=row))
        if sum(len(str(r['values'])) for r in locations)>LIMITS['max_expanded_bytes']:
            raise ValueError('Extracted content exceeds limit')
    except HTTPException: raise
    except Exception as e:
        raise HTTPException(422,f'Could not read document: {type(e).__name__}. Use manual entry for unsupported layouts.') from e
    return dict(fingerprint=hashlib.sha256(data).hexdigest(),file_type=suffix,bytes=len(data),locations=locations,warnings=list(dict.fromkeys(warnings)),confirmed=False,rows=[])


def candidate_facts(document):
    """Conservative field=value suggestions only; OCR and interpretation stay manual."""
    out=[]
    for row in document['locations']:
        for value in row['values']:
            match=re.fullmatch(r'\s*(bid_list|bid_field|bid_cppp|published|opens|closes|estimate|award|amendment|amended|ocp_stage)\s*[:=]\s*(.+?)\s*',str(value or ''),re.I)
            if match:
                field,value=match.groups()
                if field.lower() in ('bid_list','bid_field','bid_cppp','estimate','award'):
                    try: value=float(value.replace(',',''))
                    except ValueError: continue
                out.append(dict(field=field.lower(),value=value,location=row['location'],review='PENDING'))
    return out


def redact(value):
    if isinstance(value,dict):
        return {k:redact(v) for k,v in value.items() if k not in ('locations','file_path','filename','content','before','after','address','email','phone','contact','contact_details')}
    if isinstance(value,list): return [redact(v) for v in value]
    if isinstance(value,str):
        value=re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[email removed]',value)
        value=re.sub(r'(?<![\w.])(?:\+91[ -]?)?[6-9][0-9 -]{8,13}[0-9](?![\w.])','[phone removed]',value)
    return value
