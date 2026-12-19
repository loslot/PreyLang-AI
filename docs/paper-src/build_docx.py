"""Build Word (.docx) versions of the PreyLang-AI research paper and technical report.

Run from this folder, after editing the settings at the top of build.py:
    pip install python-docx        (once)
    python3 build_docx.py
Needs: python-docx, rsvg-convert (diagrams), Google Chrome + pdftoppm (cover pages),
LibreOffice (only to work out the page numbers on the contents page).
Outputs: ../PreyLang-AI_Research_Paper.docx and ../PreyLang-AI_Technical_Report.docx

The text, tables, figures and placeholders all come from build.py, so the PDF and Word files stay the same.
In Word, right-click the contents table and choose "Update Field" after you change the text.
"""

import re
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_COLOR_INDEX, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt, RGBColor, Emu
from lxml import html as LH
from PIL import Image

import build as B

SERIF = "Times New Roman"
MONO = "Consolas"
WORK = Path(tempfile.mkdtemp(prefix="pl_docx_"))
COLORS = {"kw": "1F4E8C", "st": "9A3412", "cm": "6A737D", "m-GET": "1F6F4A", "m-POST": "2D5F8B",
          "m-PUT": "8A5A00", "m-PATCH": "8A5A00", "m-DELETE": "B42318"}
SVGS: list = []


def parse(html_text: str):
    """Parse body HTML; inline SVGs are set aside (lxml.html would lower-case their attributes)."""
    def keep(m):
        SVGS.append(m.group(0))
        return f'<img data-svg="{len(SVGS) - 1}">'
    return LH.fromstring("<div>" + re.sub(r"<svg.*?</svg>", keep, html_text, flags=re.S) + "</div>")


# --------------------------------------------------------------------------- low-level helpers

def insert_ordered(parent, el, later):
    """Insert el before the first child named in `later` (Word checks element order)."""
    for child in parent:
        if child.tag in [qn(n) for n in later]:
            child.addprevious(el)
            return el
    parent.append(el)
    return el


TC_AFTER_BORDERS = ["w:shd", "w:noWrap", "w:tcMar", "w:textDirection", "w:tcFitText", "w:vAlign", "w:hideMark"]
P_AFTER_BORDER = ["w:shd", "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap", "w:overflowPunct", "w:topLinePunct",
                  "w:autoSpaceDE", "w:autoSpaceDN", "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind",
                  "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc", "w:textDirection",
                  "w:textAlignment", "w:textboxTightWrap", "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr",
                  "w:sectPr", "w:pPrChange"]


def set_cell_border(cell, **edges):
    tcPr = cell._tc.get_or_add_tcPr()
    b = tcPr.find(qn("w:tcBorders"))
    if b is None:
        b = insert_ordered(tcPr, OxmlElement("w:tcBorders"), TC_AFTER_BORDERS)
    for edge, sz in edges.items():
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single" if sz else "nil")
        if sz:
            el.set(qn("w:sz"), str(sz))
            el.set(qn("w:color"), "000000")
        b.append(el)


def para_border(p, **edges):
    pPr = p._p.get_or_add_pPr()
    bdr = OxmlElement("w:pBdr")
    for edge, sz in edges.items():
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "2")
        el.set(qn("w:color"), "555555")
        bdr.append(el)
    insert_ordered(pPr, bdr, P_AFTER_BORDER)


def add_field(paragraph, instr, size=None, placeholder="1"):
    def r(tag, **attrs):
        run = paragraph.add_run()
        if size:
            run.font.size = size
        el = OxmlElement(tag)
        for k, v in attrs.items():
            el.set(qn(k), v)
        if tag == "w:instrText":
            el.set(qn("xml:space"), "preserve")
            el.text = instr
        run._r.append(el)
        return run
    r("w:fldChar", **{"w:fldCharType": "begin"})
    r("w:instrText")
    r("w:fldChar", **{"w:fldCharType": "separate"})
    t = paragraph.add_run(placeholder)
    if size:
        t.font.size = size
    r("w:fldChar", **{"w:fldCharType": "end"})


def set_cols(section, n, space_mm=7):
    sectPr = section._sectPr
    cols = sectPr.find(qn("w:cols"))
    if cols is None:
        cols = OxmlElement("w:cols")
        sectPr.append(cols)
    cols.set(qn("w:num"), str(n))
    cols.set(qn("w:space"), str(int(space_mm * 56.7)))


def page_num_start(section, start=1):
    sectPr = section._sectPr
    pg = OxmlElement("w:pgNumType")
    pg.set(qn("w:start"), str(start))
    sectPr.find(qn("w:cols")).addprevious(pg)


def keep_with_next(p):
    p.paragraph_format.keep_with_next = True


def setup_styles(doc, body_pt):
    st = doc.styles
    normal = st["Normal"]
    normal.font.name = SERIF
    normal.font.size = Pt(body_pt)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), SERIF)
    normal.paragraph_format.space_after = Pt(2)
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.line_spacing = 1.08
    for name, size, before, after in [("Title", 17, 6, 10), ("Heading 1", 12, 10, 4), ("Heading 2", 10.5, 7, 3),
                                      ("Heading 3", 10, 6, 2)]:
        s = st[name]
        s.font.name = SERIF
        s.font.size = Pt(size)
        s.font.bold = True
        s.font.italic = False
        s.font.color.rgb = RGBColor(0x11, 0x11, 0x11)
        rf = s.element.rPr.rFonts
        for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
            rf.set(qn(a), SERIF)
        for a in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
            if rf.get(qn(a)) is not None:
                del rf.attrib[qn(a)]
        pf = s.paragraph_format
        pf.space_before, pf.space_after, pf.keep_with_next = Pt(before), Pt(after), True
        pf.alignment = WD_ALIGN_PARAGRAPH.CENTER if name == "Title" else WD_ALIGN_PARAGRAPH.LEFT
    t = st["Title"]
    t.element.pPr.remove(t.element.pPr.find(qn("w:pBdr"))) if t.element.pPr.find(qn("w:pBdr")) is not None else None
    for lvl in (1, 2):
        name = f"toc {lvl}"
        try:
            s = st[name]
        except KeyError:
            s = st.add_style(name, 1)
        s.base_style = st["Normal"]
        s.font.size = Pt(11 if lvl == 1 else 10)
        s.font.bold = lvl == 1
        s.paragraph_format.left_indent = Mm(0 if lvl == 1 else 6)
        s.paragraph_format.space_before = Pt(6 if lvl == 1 else 1)
        s.paragraph_format.tab_stops.add_tab_stop(Mm(95), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    for name in ("List Bullet", "List Bullet 2"):
        st[name].font.size = Pt(body_pt)
        st[name].paragraph_format.space_after = Pt(1)


# --------------------------------------------------------------------------- inline text

def classes(el):
    return set((el.get("class") or "").split())


def inline(par, node, fmt=None, pre=False, size=None):
    """Write the inline content of node (text + children) into paragraph par."""
    fmt = dict(fmt or {})
    segs = []

    def walk(n, f):
        if n.text:
            segs.append((n.text, dict(f)))
        for c in n:
            tag = c.tag if isinstance(c.tag, str) else ""
            g = dict(f)
            cl = classes(c)
            if tag in ("b", "strong"):
                g["bold"] = True
            elif tag in ("i", "em"):
                g["italic"] = True
            elif tag == "br":
                segs.append(("\n", dict(f)))
            elif tag in ("ul", "pre", "table", "figure"):
                if c.tail:
                    segs.append((c.tail, dict(f)))
                continue
            if "ph" in cl:
                g["hl"] = True
            if cl & {"mono", "u"}:
                g["mono"] = True
            for k in cl:
                if k in COLORS:
                    g["color"] = COLORS[k]
                    if k.startswith("m-"):
                        g["bold"] = True
                if k == "cm":
                    g["italic"] = True
                if k == "kw":
                    g["bold"] = True
            if tag != "br":
                walk(c, g)
                if "num" in cl:
                    segs.append(("  ", dict(f)))
            if c.tail:
                segs.append((c.tail, dict(f)))

    walk(node, fmt)
    if not pre:
        segs = [(re.sub(r"\s+", " ", t) if t != "\n" else t, f) for t, f in segs]
        while segs and not segs[0][0].strip():
            segs.pop(0)
        if segs:
            segs[0] = (segs[0][0].lstrip(), segs[0][1])
        while segs and not segs[-1][0].strip():
            segs.pop()
        if segs:
            segs[-1] = (segs[-1][0].rstrip(), segs[-1][1])
    for t, f in segs:
        parts = t.split("\n")
        for i, piece in enumerate(parts):
            if i:
                par.add_run().add_break()
            if not piece:
                continue
            r = par.add_run(piece)
            r.bold = f.get("bold") or None
            r.italic = f.get("italic") or None
            if f.get("mono") or pre:
                r.font.name = MONO
            if f.get("color"):
                r.font.color.rgb = RGBColor.from_string(f["color"])
            if f.get("hl"):
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW
            if size:
                r.font.size = size


# --------------------------------------------------------------------------- blocks

class Writer:
    def __init__(self, doc, text_w_mm, col_w_mm=None, body_pt=10, indent_paras=False):
        self.doc = doc
        self.full_w = text_w_mm
        self.col_w = col_w_mm or text_w_mm
        self.width = text_w_mm
        self.body_pt = body_pt
        self.indent_paras = indent_paras
        self.page_h = 230
        self.fig_n = 0

    # images ----------------------------------------------------------------
    def picture(self, png: Path, width_mm: float, align=WD_ALIGN_PARAGRAPH.CENTER, par=None):
        w, h = Image.open(png).size
        width_mm = min(width_mm, self.width)
        if width_mm * h / w > self.page_h:
            width_mm = self.page_h * w / h
        p = par or self.doc.add_paragraph()
        p.alignment = align
        p.paragraph_format.keep_with_next = True
        p.paragraph_format.space_before = Pt(4)
        p.add_run().add_picture(str(png), width=Mm(width_mm))
        return p

    def svg_png(self, i: int) -> Path:
        out = WORK / f"fig{i}.png"
        if not out.exists():
            data = SVGS[i]
            vb = re.search(r'viewBox="([^"]+)"', data).group(1)
            _, _, vw, vh = vb.split()
            data = data.replace("<svg ", f'<svg width="{vw}" height="{vh}" ', 1)
            src = WORK / f"fig{i}.svg"
            src.write_text(data, encoding="utf-8")
            subprocess.run(["rsvg-convert", "-w", "2200", "-b", "white", "-o", str(out), str(src)], check=True)
        return out

    def figure(self, el, width_mm=None, cell=None):
        style = el.get("style") or ""
        m = re.search(r"width:(\d+)%", style)
        pct = int(m.group(1)) / 100 if m else 1.0
        width_mm = (width_mm or self.width) * pct
        target = cell.paragraphs[0] if cell is not None else None
        img = el.find(".//img")
        if img.get("data-svg") is not None:
            png = self.svg_png(int(img.get("data-svg")))
        else:
            png = Path(img.get("src").replace("file://", ""))
        self.picture(png, width_mm, par=target)
        cap = el.find("figcaption")
        if cap is not None:
            p = cell.add_paragraph() if cell is not None else self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_after = Pt(8)
            inline(p, cap, size=Pt(9))

    # tables ----------------------------------------------------------------
    def table(self, el):
        cl = classes(el)
        small = bool(cl & {"small", "dd", "api"})
        fs = Pt(7.5 if "dd" in cl or "small" in cl else 8 if "api" in cl else 9)
        cap = el.find("caption")
        if cap is not None:
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(6)
            keep_with_next(p)
            inline(p, cap, size=Pt(9))
        head = [th for th in el.findall("./thead/tr/th")]
        rows = el.findall("./tbody/tr")
        ncol = len(head)
        widths = [float(c.get("style").split(":")[1].strip("%; ")) for c in el.findall("./colgroup/col")] or [100 / ncol] * ncol
        if "dd" in cl:
            widths = [38, 32, 14, 16]
        tw = self.width
        t = self.doc.add_table(rows=1 + len(rows), cols=ncol)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        for i, w in enumerate(widths):
            t.columns[i].width = Mm(tw * w / 100)
        # header
        hdr = t.rows[0]
        trPr = hdr._tr.get_or_add_trPr()
        th_el = OxmlElement("w:tblHeader")
        th_el.set(qn("w:val"), "true")
        trPr.append(th_el)
        for i, th in enumerate(head):
            c = hdr.cells[i]
            c.width = Mm(tw * widths[i] / 100)
            p = c.paragraphs[0]
            inline(p, th, {"bold": True}, size=fs)
            set_cell_border(c, top=12, bottom=6)
        for ri, tr in enumerate(rows, start=1):
            row = t.rows[ri]
            row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit")) if not small or "api" in cl else None
            tds = tr.findall("td")
            if len(tds) == 1 and tds[0].get("colspan"):
                merged = row.cells[0].merge(row.cells[ncol - 1])
                p = merged.paragraphs[0]
                p.paragraph_format.space_before = Pt(3)
                keep_with_next(p)
                inline(p, tds[0], {"bold": True}, size=fs)
                cells = [merged]
            else:
                cells = []
                for i, td in enumerate(tds[:ncol]):
                    c = row.cells[i]
                    c.width = Mm(tw * widths[i] / 100)
                    c.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
                    pre = td.find("pre")
                    p = c.paragraphs[0]
                    if pre is not None:
                        inline(p, pre, pre=True, size=Pt(6.5))
                    else:
                        inline(p, td, size=fs)
                    cells.append(c)
            if ri == len(rows):
                for c in row.cells:
                    set_cell_border(c, bottom=12)
        for row in t.rows:
            for c in row.cells:
                for p in c.paragraphs:
                    p.paragraph_format.space_after = Pt(1)
                    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)

    # lists, listings ---------------------------------------------------------
    def ul(self, el, level=1):
        for li in el.findall("li"):
            p = self.doc.add_paragraph(style="List Bullet" if level == 1 else "List Bullet 2")
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            inline(p, li)
            for sub in li.findall("ul"):
                self.ul(sub, level + 1)

    def listing(self, el):
        cap = el.find("div")
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(6)
        keep_with_next(p)
        inline(p, cap, size=Pt(8.5))
        code = self.doc.add_paragraph()
        code.paragraph_format.line_spacing = 1.0
        code.paragraph_format.space_after = Pt(6)
        para_border(code, top=4, bottom=4)
        inline(code, el.find("pre"), pre=True, size=Pt(6.8))

    def shots(self, el):
        figs = el.findall("figure")
        t = self.doc.add_table(rows=1, cols=2)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for i, f in enumerate(figs):
            c = t.rows[0].cells[i]
            c.width = Mm(self.width / 2)
            self.figure(f, width_mm=self.width / 2 - 4, cell=c)

    # generic ----------------------------------------------------------------
    def block(self, el):
        tag = el.tag if isinstance(el.tag, str) else ""
        cl = classes(el)
        if tag == "h1" and "ptitle" in cl:
            p = self.doc.add_paragraph(style="Title")
            inline(p, el)
        elif tag in ("h1", "h2", "h3", "h4"):
            level = {"h1": 1, "h2": 2, "h3": 2, "h4": 3}[tag] if self.indent_paras is False else {"h2": 1, "h3": 2}.get(tag, 3)
            p = self.doc.add_heading(level=level)
            inline(p, el)
            if tag == "h4":
                for r in p.runs:
                    r.text = r.text.upper()
        elif tag == "p":
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            prev = el.getprevious()
            if "i" in cl or (self.indent_paras and prev is not None and prev.tag == "p"):
                p.paragraph_format.first_line_indent = Mm(4)
            inline(p, el)
        elif tag == "ul":
            self.ul(el)
        elif tag == "table":
            self.table(el)
        elif tag == "figure":
            self.figure(el)
        elif "listing" in cl:
            self.listing(el)
        elif "shots" in cl:
            self.shots(el)
        elif "formula" in cl:
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = p.paragraph_format.space_after = Pt(5)
            inline(p, el, {"italic": True})
        elif "refs" in cl:
            for d in el.findall("div"):
                p = self.doc.add_paragraph()
                p.paragraph_format.left_indent = Mm(7)
                p.paragraph_format.first_line_indent = Mm(-7)
                p.paragraph_format.tab_stops.add_tab_stop(Mm(7))
                spans = d.findall("span")
                inline(p, spans[0], size=Pt(9))
                p.add_run("\t")
                inline(p, spans[1], size=Pt(9))
        elif cl & {"authors", "inst"}:
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            inline(p, el, size=Pt(10 if "authors" in cl else 9))
        elif cl & {"abstract", "kw"}:
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.left_indent = p.paragraph_format.right_indent = Mm(7)
            p.paragraph_format.space_before = Pt(10 if "abstract" in cl else 4)
            inline(p, el, size=Pt(9))
        elif tag == "div":
            for c in el:
                self.block(c)


# --------------------------------------------------------------------------- document skeleton

def cover_pngs(kind, sections, name):
    pdf = WORK / f"{name}_cover.pdf"
    B.print_pdf(B.cover_html(kind, sections), pdf)
    subprocess.run(["pdftoppm", "-r", "150", "-png", str(pdf), str(WORK / f"{name}_cover")], check=True)
    return sorted(WORK.glob(f"{name}_cover-*.png"))


def new_doc(cover_imgs, body_pt):
    doc = Document()
    setup_styles(doc, body_pt)
    s = doc.sections[0]
    s.page_width, s.page_height = Mm(210), Mm(297)
    s.left_margin = s.right_margin = s.top_margin = s.bottom_margin = Mm(0)
    s.header_distance = s.footer_distance = Mm(0)
    first = True
    for png in cover_imgs:
        p = doc.paragraphs[0] if first and doc.paragraphs else doc.add_paragraph()
        first = False
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        p.add_run().add_picture(str(png), width=Mm(209), height=Mm(295.5))
    return doc


def body_section(doc, top, side, bottom):
    s = doc.add_section(WD_SECTION.NEW_PAGE)
    s.page_width, s.page_height = Mm(210), Mm(297)
    s.top_margin, s.bottom_margin = Mm(top), Mm(bottom)
    s.left_margin = s.right_margin = Mm(side)
    s.header_distance, s.footer_distance = Mm(top / 2.2), Mm(bottom / 2.2)
    s.header.is_linked_to_previous = False
    s.footer.is_linked_to_previous = False
    page_num_start(s, 1)
    return s


def header_line(section_part, left, right_field=None, right_text=None, italic=False, border="bottom", width_mm=180):
    p = section_part.paragraphs[0]
    for pos in (Mm(82.55), Mm(165.1)):
        p.paragraph_format.tab_stops.add_tab_stop(pos, WD_TAB_ALIGNMENT.CLEAR)
    p.paragraph_format.tab_stops.add_tab_stop(Mm(width_mm), WD_TAB_ALIGNMENT.RIGHT)
    r = p.add_run(left)
    r.font.size, r.italic = Pt(9), italic or None
    p.add_run("\t").font.size = Pt(9)
    if right_text:
        p.add_run(right_text).font.size = Pt(9)
    if right_field:
        add_field(p, right_field, size=Pt(9))
    if border:
        para_border(p, **{border: 4})


# --------------------------------------------------------------------------- research paper

def build_paper(out: Path):
    covers = cover_pngs("RESEARCH PAPER", ["INTRODUCTION", "BACKGROUND", "SYSTEM ARCHITECTURE", "EVALUATION",
                                           "CONCLUSION", "REFERENCE"], "paper")
    doc = new_doc(covers, 10)
    s = body_section(doc, 30, 37, 30)
    s.different_first_page_header_footer = True
    tw = 210 - 2 * 37
    header_line(s.header, "PreyLang-AI", right_field="PAGE", italic=True, border=None, width_mm=tw)
    fp = s.first_page_footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_field(fp, "PAGE", size=Pt(9))
    w = Writer(doc, tw, body_pt=10, indent_paras=True)
    root = parse(B.paper_body())
    for el in root:
        w.block(el)
    save(doc, out)


# --------------------------------------------------------------------------- technical report

def toc_field(doc, toc, pages):
    p = doc.add_paragraph()
    r = p.add_run("CONTENTS")
    r.bold, r.font.size = True, Pt(12)
    p.paragraph_format.space_after = Pt(8)
    paras = []
    for kind, num, title in toc:
        q = doc.add_paragraph(style="toc 1" if kind == "m" else "toc 2")
        paras.append(q)
    first, last = paras[0], paras[-1]

    def fld(par, typ, instr=None, at_start=True):
        run = OxmlElement("w:r")
        fc = OxmlElement("w:fldChar")
        fc.set(qn("w:fldCharType"), typ)
        run.append(fc)
        if at_start:
            par._p.insert(len(par._p.findall(qn("w:pPr"))), run)
        else:
            par._p.append(run)
        if instr:
            ir = OxmlElement("w:r")
            it = OxmlElement("w:instrText")
            it.set(qn("xml:space"), "preserve")
            it.text = instr
            ir.append(it)
            run.addnext(ir)
            return ir
        return run

    for q, (kind, num, title) in zip(paras, toc):
        key = f"{num} {title.upper() if kind == 'm' else title}"
        q.add_run(f"{num}\t" if False else f"{num}  {title}")
        q.add_run(f"\t{pages.get(key, '')}")
    # TOC field around the pre-filled entries (Word: right-click > Update Field)
    b = fld(first, "begin", None, True)
    ir = OxmlElement("w:r")
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = ' TOC \\o "1-2" \\h \\z \\u '
    ir.append(it)
    b.addnext(ir)
    sep = OxmlElement("w:r")
    fc = OxmlElement("w:fldChar")
    fc.set(qn("w:fldCharType"), "separate")
    sep.append(fc)
    ir.addnext(sep)
    fld(last, "end", None, False)


def build_report(out: Path, pages: dict):
    covers = cover_pngs("TECHNICAL REPORT", ["INTRODUCTION", "REQUIREMENT", "ANALYSIS", "PLANNING", "SYSTEM DESIGN",
                                             "IMPLEMENTATION", "EVALUATION", "CONCLUSION"], "report")
    doc = new_doc(covers, 10)
    s = body_section(doc, 18, 15, 17)
    tw = 180
    header_line(s.header, B.INSTITUTE_SHORT, right_text=B.GENERATION, width_mm=tw)
    header_line(s.footer, "PreyLang-AI", right_text="Page | ", right_field="PAGE", border="top", width_mm=tw)
    for part in (s.header, s.footer):
        for r in part.paragraphs[0].runs:
            if re.search(r"\[.*\]", r.text or "") and B.HIGHLIGHT_PLACEHOLDERS:
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW
    w = Writer(doc, tw, col_w_mm=(tw - 7) / 2, body_pt=10)
    toc: list = []
    root = parse(B.report_body(toc))
    state = {"cols": 1, "started": False}

    def mode(cols, new_page):
        if not state["started"]:
            state["started"] = True
        elif new_page:
            doc.add_section(WD_SECTION.NEW_PAGE)
        elif cols != state["cols"]:
            doc.add_section(WD_SECTION.CONTINUOUS)
        else:
            return
        set_cols(doc.sections[-1], cols)
        state["cols"] = cols
        w.width = w.col_w if cols == 2 else w.full_w

    for el in root:
        cl = classes(el)
        if "ctitle" in cl:
            mode(1, False)
            continue
        if "toc" in cl:
            toc_field(doc, toc, pages)
            continue
        if "cols" in cl:
            mode(2, "pb" in cl)
            for c in el:
                if "span" in classes(c):
                    mode(1, False)
                    w.block(c)
                    mode(2, False)
                else:
                    w.block(c)
        else:
            mode(1, "pb" in cl)
            w.block(el)
    save(doc, out)
    return toc


def save(doc, out: Path):
    zoom = doc.settings.element.find(qn("w:zoom"))
    if zoom is not None and zoom.get(qn("w:percent")) is None:
        zoom.set(qn("w:percent"), "100")
    body = doc.element.body
    starts = body.findall(".//" + qn("w:pgNumType"))
    for el in starts[1:]:
        el.getparent().remove(el)
    doc.core_properties.title = out.stem.replace("_", " ")
    doc.core_properties.author = "PreyLang-AI Team"
    doc.save(out)
    import zipfile  # drop folder entries if any: some cloud Word viewers refuse them
    with zipfile.ZipFile(out) as z:
        items = [(i, z.read(i)) for i in z.infolist() if not i.filename.endswith("/")]
        if len(items) == len(z.infolist()):
            return
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for i, data in items:
            z.writestr(i, data)


def docx_pages(docx: Path, toc: list) -> dict:
    """Render with LibreOffice and find on which numbered page each heading lands."""
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(WORK), str(docx)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300)
    txt = subprocess.run(["pdftotext", "-layout", str(WORK / (docx.stem + ".pdf")), "-"],
                         capture_output=True, text=True, check=True).stdout
    pages = txt.split("\f")
    found = {}
    for kind, num, title in toc:
        key = f"{num} {title.upper() if kind == 'm' else title}"
        pat = re.compile(r"(^|\s{2,})" + re.escape(key).replace(r"\ ", r"\s+") + r"(\s|$)", re.M)
        for i, pg in enumerate(pages):
            if i < 3:  # cover, team page, contents
                continue
            if pat.search(pg):
                found[key] = i - 1  # contents page is page 1
                break
    return found


def main():
    paper = B.OUT / "PreyLang-AI_Research_Paper.docx"
    report = B.OUT / "PreyLang-AI_Technical_Report.docx"
    build_paper(paper)
    toc = build_report(report, {})
    try:
        pages = docx_pages(report, toc)
        build_report(report, pages)
    except (subprocess.SubprocessError, FileNotFoundError) as exc:
        print("note: contents page numbers left empty (LibreOffice not available):", exc)
    print("wrote", paper)
    print("wrote", report)


if __name__ == "__main__":
    main()
