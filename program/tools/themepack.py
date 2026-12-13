# Packs the built-in themes into the one-file page (#265; spec docs/art-implementation.md section 3, tests section 7).
# Used by build.py; also a command for tests and for Graphics:
#   python3 tools/themepack.py [themes-dir]      prints each theme's packed size, exit 1 with a clear message on any refusal
# A theme listed in themes/index.json may name a CSS file at the top of themes/ (the one-file themes of today) or inside its
# own folder (themes/<folder>/theme.css). While packing:
#   url(...)   a relative file in the theme's folder or themes/fonts/ becomes a data: URI. Allowed: .webp .png .jpg .jpeg .svg .woff2.
#              Refused: absolute paths, '..', any scheme (http:, //, javascript: ...), files outside those folders, other types,
#              and data: URIs of any type but those images and woff2 fonts.
#   @import    refused anywhere.
#   pictures/  every *.svg in the theme's folder goes into the pack as text, once per css file (THEME_PACK.pictures[<css path>],
#              the same key as THEME_PACK.files, RMA-61); icons.svg too.
#   SVG        refused, never cleaned, unless it passes an allow list on its parsed tree (svg_check; ART-H6, WH-T4, SEC-013 (fix
#              in themepack.py)); a picture is packed as that checked tree written out again. SVGs packed from url() are checked too.
#   fonts      themes/fonts/fonts.css (if present) is packed the same way and returned separately, for the page's <style>.
#   budget     each theme's packed CSS + pictures, fonts not counted, must be at most 400 KB (ART-X4). Fonts are reported apart.
# Output is deterministic: the same files give the same bytes.
import base64, json, os, re, sys

BUDGET = 400 * 1024
MIME = {'.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'}
DATA_OK = re.compile(r'^data:(image/(webp|png|jpeg|svg\+xml)|font/woff2|application/font-woff2|application/x-font-woff2)[;,]', re.I)
URL = re.compile(r'url\(\s*(?P<q>["\']?)(?P<u>.*?)(?P=q)\s*\)', re.I | re.S)
FONTFACE = re.compile(r'@font-face\s*\{[^}]*\}', re.I | re.S)


KNOWN_SEEN = []   # nothing is excused any more: #268 self-hosted the last outside font (White Hat, #294)
DATA_URL = re.compile(r'url\(\s*(["\']?)data:.*?\1\s*\)', re.I | re.S)


class Refused(Exception):
    pass


# SEC-013 (fix in themepack.py): an SVG is checked as a parsed tree against an allow list, and a picture is packed as the
# tree written out again, so what reaches the page is exactly what was checked.
SVG_NS, XLINK_NS, XML_NS = 'http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/XML/1998/namespace'
SVG_ELEMENTS = frozenset('svg g path rect circle ellipse line polyline polygon text tspan title desc defs linearGradient radialGradient '
                         'stop clipPath mask pattern use'.split())
_NUM = r'[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?'
_NUMS = re.compile(r'^[-+\d.eE\s,%]*$')
_PATH = re.compile(r'^[MmLlHhVvCcSsQqTtAaZz\d.eE\s,+-]*$')
_TRANSFORM = re.compile(r'^\s*(?:(?:matrix|translate|scale|rotate|skewX|skewY)\s*\(\s*(?:' + _NUM + r'(?:\s*,?\s*|\s+))*\)\s*,?\s*)*$')
_PAINT = re.compile(r'^\s*(?:none|currentColor|transparent|inherit|[a-zA-Z]+|#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.%\s,]+\)|url\(#[A-Za-z][\w.-]*\)(?:\s+[a-zA-Z#][\w#]*)?)\s*$')
_IRI = re.compile(r'^\s*(?:none|url\(#[A-Za-z][\w.-]*\))\s*$')
_WORDS = re.compile(r'^[\w\s.,%#\'"-]*$')
_ID = re.compile(r'^[\w\s.-]*$')
SVG_ATTRS = {
    **{a: _NUMS for a in 'x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy width height points viewBox offset pathLength rotate textLength '
                         'stroke-width stroke-dasharray stroke-dashoffset stroke-miterlimit stroke-opacity fill-opacity opacity '
                         'stop-opacity font-size letter-spacing word-spacing version'.split()},
    'd': _PATH,
    **{a: _TRANSFORM for a in 'transform gradientTransform patternTransform'.split()},
    **{a: _PAINT for a in 'fill stroke stop-color color'.split()},
    **{a: _IRI for a in 'clip-path mask'.split()},
    **{a: _WORDS for a in 'preserveAspectRatio lengthAdjust gradientUnits spreadMethod clipPathUnits maskUnits maskContentUnits '
                          'patternUnits patternContentUnits fill-rule clip-rule stroke-linecap stroke-linejoin font-weight font-family '
                          'font-style text-anchor dominant-baseline alignment-baseline shape-rendering text-rendering vector-effect '
                          'paint-order display visibility role focusable'.split()},
    **{a: _ID for a in 'id class'.split()},
}
# SEC-015 (fix in themepack.py): the id, class and #reference rule of _scope_problems.
PIC_ID = re.compile(r'^tp-[A-Za-z0-9_.-]+$')
PIC_CLASSES = frozenset('te-catpic te-drawpic te-notepic hl hand lit'.split())
_ARIA_IDREFS = frozenset('aria-labelledby aria-describedby aria-controls aria-owns aria-flowto aria-activedescendant '
                         'aria-details aria-errormessage'.split())


def _local(name):
    return name.split('}', 1)[1] if name.startswith('{') else name


def svg_check(text):
    """-> (packed text or None, problems). Empty problems = fine, and the packed text is the checked tree written out again.
    Refused, not cleaned (ART-H6): one <svg> root in the SVG namespace and nothing after it; only the elements in SVG_ELEMENTS;
    only the attributes in SVG_ATTRS (each value of its own kind), aria-* and data-* (plain words and numbers only), and
    href / xlink:href as a '#id' reference; no style element or attribute, no event attribute, no DOCTYPE, ENTITY, CDATA or
    processing instruction, and no character reference."""
    import xml.etree.ElementTree as ET
    p = []
    if not isinstance(text, str): return None, ['not text']
    low = text.lower()
    # the old word checks stay as a second net, and name the common cases
    if re.search(r'<\s*script', low): p.append('a <script>')
    if re.search(r'<\s*foreignobject', low): p.append('a <foreignObject>')
    if re.search(r'[\s/"\']on[a-z]+\s*=', low): p.append('an on* event attribute')
    if 'javascript:' in low: p.append('a javascript: link')
    for m in re.finditer(r'(?:xlink:)?href\s*=\s*["\']?\s*([^"\'\s>]*)', text, re.I):
        h = m.group(1).strip()
        if h.lower().startswith('data:image/') and not h.lower().startswith('data:image/svg'): p.append('an embedded raster image')
        elif not h.startswith('#'): p.append('an outside link (' + h[:40] + ')')
    for m in re.finditer(r'url\(\s*["\']?\s*([^"\')\s]*)', text, re.I):
        if not m.group(1).startswith('#'): p.append('a url() that is not a #reference')
    if re.search(r'<\s*image\b', low) and 'an embedded raster image' not in p: p.append('an <image> element')
    if '&#' in text: p.append('a character reference (&#)')
    body = re.sub(r'^﻿?\s*<\?xml[^?>]*\?>', '', text)
    if '<?' in body: p.append('a processing instruction')
    if re.search(r'<!(?!--)', body): p.append('a DOCTYPE, ENTITY or CDATA')
    if p: return None, sorted(set(p))
    try:
        root = ET.fromstring(body)
    except ET.ParseError as e:
        return None, [f'not well-formed XML ({e})']
    if root.tag != '{%s}svg' % SVG_NS: return None, ['the root is not one <svg> in the SVG namespace']
    for el in root.iter():
        if not isinstance(el.tag, str): continue
        ns, name = (el.tag[1:].split('}', 1) if el.tag.startswith('{') else ('', el.tag))
        if ns != SVG_NS: p.append(f'an element outside the SVG namespace (<{name}>)'); continue
        if name == 'style': p.append('a <style> element')
        elif name not in SVG_ELEMENTS: p.append(f'an element that is not allowed (<{name}>)')
        for k, v in el.attrib.items():
            local = _local(k)
            if k.startswith('{') and not k.startswith('{%s}' % XLINK_NS) and not k.startswith('{%s}' % XML_NS):
                p.append(f'an attribute in another namespace ({local})'); continue
            if local.lower().startswith('on'): p.append('an on* event attribute'); continue
            if local == 'style': p.append('a style attribute'); continue
            if local == 'href':
                if not re.fullmatch(r'#[A-Za-z][\w.-]*', v): p.append('an outside link (' + v[:40] + ')')
                continue
            if k == '{%s}space' % XML_NS:
                if v not in ('default', 'preserve'): p.append('an xml:space value that is not allowed')
                continue
            if k.startswith('{'): p.append(f'an attribute that is not allowed ({local})'); continue
            if local.startswith('aria-'):
                if '<' in v or '>' in v: p.append(f'a value that is not allowed in {local}')
                continue
            if local.startswith('data-') and re.fullmatch(r'data-[a-z][a-z0-9-]*', local):
                if not re.fullmatch(r'[\w\s.,%#+-]*', v): p.append(f'a value that is not allowed in {local}')
                continue
            rule = SVG_ATTRS.get(local)
            if rule is None: p.append(f'an attribute that is not allowed ({local})')
            elif not rule.match(v): p.append(f'a value that is not allowed in {local} ({v[:30]})')
    if p: return None, sorted(set(p))
    p = _scope_problems(root)
    if p: return None, p
    ET.register_namespace('', SVG_NS); ET.register_namespace('xlink', XLINK_NS)
    out = ET.tostring(root, encoding='unicode', short_empty_elements=True)
    return out, []


def _scope_problems(root):
    """SEC-015 (fix in themepack.py): every id starts 'tp-', every class word is on PIC_CLASSES or starts 'tp-', and every
    '#id' in href, url(#id) or an aria id list names an id defined in the same file."""
    p, ids, refs = [], set(), []
    for el in root.iter():
        if not isinstance(el.tag, str): continue
        for k, v in el.attrib.items():
            local = _local(k)
            if k == 'id':
                if not PIC_ID.match(v): p.append(f"an id that does not start 'tp-' ({v[:30]})")
                ids.add(v)
            elif k == 'class':
                for w in v.split():
                    if w not in PIC_CLASSES and not PIC_ID.match(w): p.append(f"a class that is not allowed ({w[:30]})")
            elif local == 'href':
                refs.append(v[1:])
            elif local in _ARIA_IDREFS:
                refs.extend(v.split())
            else:
                refs.extend(re.findall(r'url\(\s*#([^)\s]*)\s*\)', v))
    for r in refs:
        if r not in ids: p.append(f'a #reference to an id that is not in this picture ({r[:30]})')
    return sorted(set(p))


def svg_problems(text):
    """Why an SVG can't be packed (empty list = fine). Refused, not cleaned (ART-H6). See svg_check."""
    return svg_check(text)[1]


def _inside(path, roots):
    rp = os.path.realpath(path)
    return any(rp == os.path.realpath(r) or rp.startswith(os.path.realpath(r) + os.sep) for r in roots)


def pack_css(css, base_dir, roots, what):
    """Return css with every relative url() inlined; raise Refused on anything not allowed."""
    if re.search(r'@import\b', css, re.I): raise Refused(f'{what}: @import is not allowed (themes load nothing from outside, WH-N4)')

    def one(m):
        u = m.group('u').strip()
        if u.startswith('#'): return m.group(0)
        if u.lower().startswith('data:'):
            if not DATA_OK.match(u): raise Refused(f'{what}: data: URI of a type that is not allowed ({u[:40]}...)')
            if u.lower().startswith('data:image/svg'):
                body = u.split(',', 1)[1] if ',' in u else ''
                try: text = base64.b64decode(body).decode('utf-8', 'replace') if ';base64' in u.split(',', 1)[0].lower() else __import__('urllib.parse').parse.unquote(body)
                except Exception: raise Refused(f'{what}: an SVG data: URI that does not decode')
                bad = svg_problems(text)
                if bad: raise Refused(f'{what}: an inline SVG has ' + ', '.join(bad))
            return m.group(0)
        if re.match(r'^[a-z][a-z0-9+.-]*:', u, re.I) or u.startswith('//'): raise Refused(f'{what}: url({u}) points outside the theme (no schemes or outside links)')
        if u.startswith('/') or u.startswith('\\'): raise Refused(f'{what}: url({u}) is an absolute path')
        if '..' in u.replace('\\', '/').split('/'): raise Refused(f"{what}: url({u}) uses '..'")
        clean = u.split('?')[0].split('#')[0]
        ext = os.path.splitext(clean)[1].lower()
        if ext not in MIME: raise Refused(f'{what}: url({u}): {ext or "no extension"} is not an allowed file type ({" ".join(sorted(MIME))})')
        f = os.path.join(base_dir, clean)
        if not _inside(f, roots): raise Refused(f'{what}: url({u}) is outside the theme folder and themes/fonts/')
        if not os.path.isfile(f): raise Refused(f'{what}: url({u}): file not found')
        data = open(f, 'rb').read()
        if ext == '.svg':
            bad = svg_problems(data.decode('utf-8', 'replace'))
            if bad: raise Refused(f'{what}: {clean} has ' + ', '.join(bad))
        return 'url("data:' + MIME[ext] + ';base64,' + base64.b64encode(data).decode('ascii') + '")'

    out = URL.sub(one, css)
    # last check on the packed text, outside data: URIs (White Hat, #294): nothing may still point outside the page,
    # and no CSS escapes (a backslash can spell 'url(' or 'http' in a way the checks above don't read)
    rest = DATA_URL.sub('url()', out)
    if re.search(r'https?:', rest, re.I) or '//' in rest: raise Refused(f'{what}: an outside address (http:, https: or //) is left after packing')
    if '\\' in rest: raise Refused(f'{what}: a backslash escape is not allowed in theme CSS')
    return out


def font_bytes(css):
    return sum(len(m.group(0).encode('utf-8')) for m in FONTFACE.finditer(css))


def pack(tdir):
    """-> (pack dict for the page, fonts css, report lines). Raises Refused."""
    rd = lambda p: open(p, encoding='utf-8').read()
    idx = json.loads(rd(os.path.join(tdir, 'index.json')))
    fonts_dir = os.path.join(tdir, 'fonts')
    files, lst, pictures, report = {}, [], {}, []
    for t in idx['themes']:
        tid = t.get('id')
        if t.get('format') != 'truss-explorer-theme' or t.get('version') != 1: raise Refused(f'theme {tid}: unknown format or version')
        css = t.get('css')
        if css:
            if '..' in css.replace('\\', '/').split('/') or css.startswith('/') or not css.endswith('.css'): raise Refused(f'theme {tid}: css "{css}" must be a .css file inside themes/')
            path = os.path.join(tdir, css)
            folder = os.path.dirname(path)
            own = folder if os.path.realpath(folder) != os.path.realpath(tdir) else None
            roots = [own or tdir, fonts_dir]
            if css not in files:
                files[css] = pack_css(rd(path), folder, roots, f'theme {tid} ({css})')
            # pictures and icons live only in a theme's own folder; keyed by the css path (as files is), so the themes that
            # share one css share one copy (RMA-61); each SVG goes in as its checked tree written out again (SEC-013)
            if css not in pictures and own:
                pics = {}
                pdir = os.path.join(own, 'pictures')
                if os.path.isdir(pdir):
                    for name in sorted(os.listdir(pdir)):
                        if not name.endswith('.svg'): continue
                        out, bad = svg_check(rd(os.path.join(pdir, name)))
                        if bad: raise Refused(f'theme {tid}: pictures/{name} has ' + ', '.join(bad))
                        pics[name[:-4]] = out
                    pcss = os.path.join(pdir, 'pictures.css')
                    if os.path.isfile(pcss): pics['css'] = pack_css(rd(pcss), pdir, [own, fonts_dir], f'theme {tid} (pictures.css)')
                icons = os.path.join(own, 'icons.svg')
                if os.path.isfile(icons):
                    out, bad = svg_check(rd(icons))
                    if bad: raise Refused(f'theme {tid}: icons.svg has ' + ', '.join(bad))
                    pics['icons'] = out
                if pics: pictures[css] = pics
            pics = pictures.get(css, {})
            size = len(files[css].encode('utf-8')) + sum(len(v.encode('utf-8')) for v in pics.values())
            fb = font_bytes(files[css]); counted = size - fb
            report.append(f'theme {tid}: {counted / 1024:.0f} KB packed' + (f' (+ {fb / 1024:.0f} KB fonts)' if fb else ''))
            if counted > BUDGET: raise Refused(f'theme {tid}: {counted / 1024:.0f} KB packed, over the {BUDGET // 1024} KB budget (ART-X4; fonts not counted)')
        lst.append({k: t[k] for k in ('id', 'name', 'css') if k in t})
    fonts = ''
    fcss = os.path.join(fonts_dir, 'fonts.css')
    if os.path.isfile(fcss):
        fonts = pack_css(rd(fcss), fonts_dir, [fonts_dir], 'themes/fonts/fonts.css')
        report.append(f'shared fonts: {len(fonts.encode("utf-8")) / 1024:.0f} KB')
    out = {'files': files, 'list': lst}
    if pictures: out['pictures'] = pictures
    return out, fonts, report


def pack_json(p):
    # inside a <script>: no "</" can close it early
    return json.dumps(p, ensure_ascii=True, sort_keys=False).replace('</', '<\\/')


if __name__ == '__main__':
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    tdir = args[0] if args else os.path.join(here, 'themes')
    try:
        p, fonts, report = pack(tdir)
    except Refused as e:
        print('REFUSED: ' + str(e)); sys.exit(1)
    if '--json' in sys.argv:
        print(json.dumps({'pack': p, 'fonts': fonts}, ensure_ascii=True)); sys.exit(0)
    for line in KNOWN_SEEN + report: print(line)
    print('ok')
