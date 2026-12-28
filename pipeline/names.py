"""Name rules shared by the pipeline and the API: normalising, and telling firms from people."""
import re

FIRM = re.compile(
    r"\b(pvt|private|ltd|limited|llp|inc|corp|corporation|compan(y|ies)|co|enterprises?|enterprize|constructions?|"
    r"builders?|traders?|trading|agenc(y|ies)|associates?|industr(y|ies)|engineers|engineering|works?|suppliers?|"
    r"suppl(y|ies)|services?|solutions?|systems?|technolog(y|ies)|infra\w*|projects?|consultan(t|ts|cy)|contractors|"
    r"stores?|motors?|electricals?|electronics|pharma\w*|medic\w*|surgicals?|scientific|instruments?|udyog|hardware|"
    r"furniture|press|printers?|printing|bros|brothers|sons|group|international|concern|society|samit[iy]|federation|"
    r"cooperative|co-operative|university|institute|hospital|laborator\w+|labs?|foundation|trust|jv|joint venture|"
    r"developers?|steels?|cements?|transports?|travels|security|energy|power|solar|telecom\w*|computers?|infotech|"
    r"software|commercials?|syndicate|mills?|farms?|nurser(y|ies)|plastics?|chemicals?|tiles|bricks?|fabricat\w+)\b", re.I)


def is_firm(name: str) -> bool:
    """Only an explicit business word counts. 'M/s Ram Das' stays a person: wrongly hiding a firm is the safer error."""
    return bool(FIRM.search(name or ""))


def norm(name: str) -> str:
    s = (name or "").lower()
    s = re.sub(r"\bm\s*/\s*s\b\.?|\bmessrs\b\.?", " ", s)
    s = s.replace("&", " and ")
    s = re.sub(r"\bcompany\b", "co", s)
    s = re.sub(r"\bprivate\b", "pvt", s)
    s = re.sub(r"\blimited\b", "ltd", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = " ".join(s.split())
    return s or (name or "").strip().lower()
