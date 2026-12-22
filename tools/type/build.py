"""Build Swarm Sans from the outlines below. No font files or network required.

Development dependencies: fonttools 4.69.1, skia-pathops 0.9.2, brotli.
Run from the repository root with a destination directory. No files are installed.
"""
from pathlib import Path
import base64
import io
import sys
import xml.etree.ElementTree as ET

from fontTools.agl import UV2AGL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
import pathops as sk

def path(commands):
    shape = sk.Path()
    parse_path(commands, shape.getPen())
    return shape

def op(a, b, kind=sk.PathOp.UNION):
    return sk.op(a, b, kind)

def cut(a, b):
    return op(a, b, sk.PathOp.DIFFERENCE)

def join(*parts):
    glyph = sk.Path()
    for part in parts:
        glyph = op(glyph, path(part) if isinstance(part, str) else part)
    return glyph

def rect(x, y, w, h):
    return path(f'M{x} {y}h{w}v{h}h{-w}z')

def outlines(style):
    # Curvature controls the shoulder tension. Cap height 700, x-height 520.
    tension = {'Signal': .608, 'Panel': .78, 'Index': .525, 'Handheld': .675, 'Circuit': .75}[style]
    def bowl(x, y, w, h, c=None):
        if style=='Circuit' and c is None:
            a=min(w,h)*.227
            return path(f'M{x+a} {y}H{x+w-a}L{x+w} {y+a}V{y+h-a}L{x+w-a} {y+h}H{x+a}L{x} {y+h-a}V{y+a}Z')
        c = c or tension
        l, r, b, t = x, x+w, y, y+h
        u, v = x+w/2, y+h/2
        a, d = w*c/2, h*c/2
        return path(f'M{l} {v}C{l} {v+d} {u-a} {t} {u} {t}S{r} {v+d} {r} {v}S{u+a} {b} {u} {b}S{l} {v-d} {l} {v}Z')
    def oval(x=0,y=-10,w=475,h=540,v=86,z=75):
        return cut(bowl(x,y,w,h),bowl(x+v,y+z,w-v*2,h-z*2))
    def flip(glyph, w, h):
        return glyph.transform(-1,0,0,-1,w,h)
    def mirror(glyph, w):
        return glyph.transform(-1,0,0,1,w,0)
    def stem(h=520):
        return rect(0,0,85,h)
    metrics = {}
    def add(letter, shape, left=50, right=None):
        metrics[letter] = (join(shape), left, left if right is None else right)

    # Lowercase. The shoulders, overshoots, terminals and sidebearings are optical.
    o = oval()
    add('o',o,39)
    right = join(oval(w=455),rect(370,0,85,740))
    add('d',right,39,66)
    add('b',mirror(right,455),66,39)
    add('p',flip(right,455,520),66,39)
    add('q',flip(mirror(right,455),455,520),39,66)
    simple_a=join(oval(w=455),rect(370,0,85,520))
    double_a=path('M14 378C26 476 100 530 223 530C359 530 427 473 427 351V0H347L342 72Q289 -10 162 -10C55 -10 0 49 0 139C0 256 85 291 200 301L342 314V348Q342 458 220 458Q113 458 101 378Z M342 250L206 237Q85 226 85 143Q85 61 184 61C280 61 342 114 342 202Z')
    add('a',simple_a if style in ('Panel','Handheld','Circuit') else double_a,42,55)
    add('g',join(oval(0,1,455,529),rect(370,0,85,520),path('M455 31V15C455 -136 377 -214 221 -214Q43 -214 13 -76H102Q122 -142 224 -142Q370 -142 370 9V31Z')),38,61)
    add('c',cut(o,path('M227 260L510 392V128Z')),39,28)
    e=cut(o,rect(245,106,260,141))
    e=join(e,rect(45,232,420,68))
    e=cut(e,path('M238 231H500V97L391 144H357L260 181Z'))
    add('e',e,39,37)
    arch=path('M0 0V520H80L85 441C121 500 180 530 260 530C377 530 437 459 437 330V0H352V315C352 414 315 454 236 454C146 454 85 392 85 287V0Z')
    add('n',arch,66,62)
    add('h',join(arch,stem(740)),66,62)
    add('u',flip(arch,437,520),61,66)
    s=arch.transform(.9,0,0,1)
    add('m',join(s,s.transform(1,0,0,1,317,0),rect(0,0,83,520),rect(314,0,82,267),rect(628,0,82,314)),66,62)
    add('r','M0 0V520H79L84 416C119 496 177 538 287 526L258 444C143 451 85 384 85 263V0Z',66,10)
    dot=bowl(-8,633,101,101,.55) if style in ('Index','Handheld') else path('M-7 636H92V711L75 734H-7Z')
    add('i',join(stem(),dot),64)
    add('j',join(dot,'M0 520H85V-50C85 -157 39 -207 -68 -207H-105V-133H-78Q0 -133 0 -45Z'),-29,64)
    add('l',stem(740) if style=='Panel' else 'M0 740H85V125Q85 72 140 72H168L144 0H112Q0 0 0 109Z',67,19 if style!='Panel' else 67)
    add('t','M90 655L175 680V520H328L303 448H175V160Q175 73 255 73H328L303 0H243Q90 0 90 147V448H0V520H90Z',13,16)
    add('f','M93 0V448H0V520H93V563Q93 740 270 740H318L292 666H263Q178 666 178 568V520H309L284 448H178V0Z',13,0)
    add('k',join(stem(740),'M67 254L320 520H425L215 304L442 0H336L156 245L67 154Z'),66,11)
    add('v','M0 520H92L239 88L386 520H476L288 0H188Z',12)
    add('w','M0 520H89L196 100L312 520H407L523 100L630 520H717L569 0H477L359 417L240 0H148Z',12)
    add('x',join('M0 520H100L459 0H358Z','M357 520H455L98 0H0Z'),14)
    add('y','M0 520H94L246 107L386 520H478L264 -52Q209 -207 88 -207H30V-134H69Q151 -134 184 -41L201 6Z',10,12)
    add('z','M10 520H415V455L105 73H423V0H0V67L309 447H10Z',29)
    add('s','M0 152H85C95 87 143 60 227 60Q351 60 351 138C351 254 12 169 12 376C12 472 91 530 213 530C338 530 408 481 419 382H336Q322 460 213 460Q96 460 96 382C96 265 436 351 436 142Q436 -10 227 -10C92 -10 10 42 0 152Z',34)

    if style=='Circuit':
        add('s','M0 75V151H85V115L126 74H309L350 115V177L315 212L88 242L8 322V435L93 520H340L425 435V382H339V404L298 445H133L94 406V348L128 314L356 283L436 203V85L351 0H75Z',34)
        add('e',join(cut(oval(),rect(213,97,270,163)),rect(65,228,410,72)),41)
    # Capitals
    cap=oval(0,-11,622,722,92,80)
    add('O',cap,44)
    add('C',cut(cap,path('M300 350L654 506V194Z')),44,31)
    add('Q',join(cap,'M328 224H433L646 -32H535Z'),44,20)
    add('G',join(cut(cap,rect(318,346,350,123)),rect(318,274,304,79),rect(539,0,83,334)),44,51)
    add('S','M0 205H93C106 111 176 69 282 69C387 69 451 108 451 187C451 367 17 242 17 513C17 639 120 711 271 711C430 711 516 641 527 515H434C421 595 366 633 269 633C168 633 108 591 108 521C108 349 543 473 543 191C543 60 444 -11 280 -11C114 -11 10 64 0 205Z',40)
    add('A',join('M0 0L252 700H356L608 0H512L303 607L93 0Z',rect(136,174,344,78)),14)
    add('V','M0 700H97L304 94L511 700H606L355 0H252Z',12)
    add('W','M0 700H96L238 113L397 700H491L650 113L792 700H887L700 0H601L444 577L286 0H187Z',12)
    add('X',join('M0 700H107L581 0H474Z','M471 700H578L104 0H-3Z'),14)
    add('Y','M0 700H105L297 370L489 700H591L342 284V0H251V284Z',10)
    add('Z','M16 700H537V625L119 80H544V0H0V74L418 620H16Z',30)
    top='M0 700H505L477 621H90V396H450V318H90V0H0Z'
    add('F',top,73,15)
    add('E',join(top,rect(0,0,505,79)),73,36)
    add('L',join(rect(0,0,90,700),rect(0,0,460,80)),73,14)
    add('I',rect(0,0,91,700) if style!='Index' else join(rect(90,0,90,700),rect(0,625,270,75),rect(0,0,270,75)),78 if style!='Index' else 42)
    add('H',join(rect(0,0,90,700),rect(447,0,90,700),rect(0,319,537,80)),73)
    add('T',join(rect(240,0,91,700),rect(0,620,571,80)),16)
    add('N','M0 0V700H94L462 155V700H550V0H458L88 547V0Z',73)
    add('M','M0 0V700H118L350 137L583 700H698V0H611V558L389 25H310L87 558V0Z',73)
    add('K',join(rect(0,0,90,700),'M68 339L440 700H559L260 409L574 0H461L197 345L68 219Z'),73,11)
    add('U','M0 700H91V266Q91 70 278 70Q465 70 465 266V700H556V264Q556 -11 278 -11Q0 -11 0 264Z',64)
    add('J','M0 210H90Q94 69 230 69Q369 69 369 233V700H459V228Q459 -11 230 -11Q5 -11 0 210Z',26,64)
    def counter(y,w,h):
        return join(rect(0,y,w-h/2,h),bowl(w-h,y,h,h))
    def loop(y,w,h):
        return cut(counter(y,w,h),counter(y+78,w-91,h-156).transform(1,0,0,1,0,0))
    add('D',cut(path('M0 0V700H234C470 700 590 588 590 350C590 112 470 0 234 0Z'),path('M90 79H232C419 79 498 165 498 350C498 535 419 621 232 621H90Z')),73,44)
    add('B',join(rect(0,0,90,700),loop(321,492,379),loop(0,527,396)),73,38)
    P=join(rect(0,0,90,700),loop(262,520,438))
    add('P',P,73,30)
    add('R',join(P,'M241 298H343L541 0H434Z'),73,24)

    if style=='Circuit':
        add('S','M0 112V209H92V147L157 82H391L454 145V241L399 296L114 337L12 439V591L121 700H428L531 597V510H440V554L375 619H168L104 555V471L160 415L445 374L546 273V110L436 0H112Z',42)
        add('E',join(rect(0,0,90,700),'M0 700H520L477 622H0ZM0 394H453L411 317H0ZM0 78H507V0H0Z'),71,34)
        add('C',cut(cap,rect(383,207,255,286)),44,38)
    # Tabular figures. Keep I, l, 1 and 0 distinguishable.
    def digit(label, shape):
        shape=join(shape)
        pad=(582-shape.bounds[2]+shape.bounds[0])/2
        add(label,shape,pad)
    zero=oval(0,-11,498,722,88,78)
    if style=='Index':
        zero=join(zero,'M45 185L407 587L447 537L85 135Z')
    digit('0',zero)
    digit('1',join('M42 536L226 700H297V0H209V582L92 476Z',rect(31,0,413,76)))
    digit('2','M0 0V74L271 344C340 414 378 449 378 517Q378 635 241 635Q103 635 98 488H9C13 634 94 711 243 711Q469 711 469 521C469 422 412 361 337 287L120 79H483V0Z')
    digit('3','M0 190H90Q98 65 250 65Q401 65 401 193Q401 320 236 320H176V394H231Q381 394 381 521Q381 635 248 635Q114 635 102 512H14Q25 711 249 711Q470 711 470 528Q470 399 352 361Q492 329 492 192Q492 -11 248 -11Q13 -11 0 190Z')
    digit('4',cut(path('M0 239L313 700H431V229H525V153H431V0H345V153H0Z'),path('M93 229H345V603Z')))
    digit('5','M6 173H96Q118 65 250 65Q402 65 402 230Q402 391 252 391Q156 391 107 313H20L55 700H456V621H129L108 411Q166 466 268 466Q493 466 493 229Q493 -11 250 -11Q39 -11 6 173Z')
    six=join(oval(0,-11,490,462,87,76),path('M0 223V354Q0 711 264 711Q449 711 476 536H387Q366 636 261 636Q78 636 86 295L53 215Z'))
    digit('6',six)
    digit('7','M0 700H481V629L209 0H111L389 621H0Z')
    digit('8',join(oval(24,322,449,389,86,76),oval(0,-11,497,408,89,76)))
    digit('9',flip(six,490,700))

    period=rect(0,0,102,104)
    comma=path('M0 104H110V7L48 -128H-12L24 0H0Z')
    add('.',period,61)
    add(',',comma,53)
    add(':',join(period,rect(0,395,102,104)),69)
    add(';',join(comma,rect(0,395,102,104)),59)
    add('!',join(period,'M6 700H96L86 191H16Z'),78)
    add('?',join(rect(167,0,102,104),'M176 191V226C176 383 364 384 364 520Q364 635 229 635Q91 635 89 491H0C5 637 83 711 230 711Q454 711 454 525C454 351 260 337 260 223V191Z'),32)
    add('-',rect(0,235,315,76),49)
    add('_',rect(0,-132,517,71),-2)
    add('+',join(rect(0,248,480,73),rect(203,45,74,480)),58)
    add('=',join(rect(0,152,480,73),rect(0,352,480,73)),58)
    add('/', 'M0 -115L314 740H394L80 -115Z',18)
    add(chr(92),mirror(metrics['/'][0],394),18)
    add('|',rect(0,-163,70,935),88)
    for a,b,s in [('(',')','M0 260Q0 555 190 744H277Q88 535 88 260Q88 -15 277 -223H190Q0 -35 0 260Z'),
                  ('[',']','M0 -174V750H236V682H80V-106H236V-174Z'),
                  ('{','}','M0 322Q107 322 107 418V590Q107 750 284 750H309V683Q184 683 184 584V406Q184 314 88 288Q184 263 184 168V-7Q184 -106 309 -106V-174H284Q107 -174 107 -13V157Q107 252 0 252Z'),
                  ('<','>','M0 326L461 538V456L97 289L461 122V40L0 252Z')]:
        g=path(s)
        add(a,g,53,26)
        add(b,mirror(g,g.bounds[2]),26,53)
    quote=path('M0 700H90L78 458H12Z')
    add("'",quote,53)
    add('"',join(quote,quote.transform(1,0,0,1,157,0)),53)
    add(chr(96),'M0 740H113L213 595H142Z',57)
    add('^','M0 330L189 700H265L454 330H367L226 614L87 330Z',54)
    add('~','M0 177Q0 360 134 360C238 360 295 254 372 254Q433 254 433 356H505Q505 174 372 174C267 174 208 278 135 278Q72 278 72 177Z',49)
    add('%',join(oval(0,376,283,334,64,62),oval(438,-10,283,334,64,62),'M88 0L555 700H634L167 0Z'),42)
    add('#',join('M0 0L129 700H201L72 0Z','M224 0L353 700H425L296 0Z',rect(-27,188,482,65),rect(15,447,482,65)),39)
    add('$',join(metrics['S'][0],rect(246,-81,57,871)),40)
    add('*',join(rect(139,376,60,323),'M14 591L43 642L324 482L295 431Z','M14 482L43 431L324 591L295 642Z'),39)
    add('&',join('M598 0H486L123 413Q60 484 60 552Q60 711 248 711Q422 711 422 562Q422 457 261 370L193 420Q338 502 338 560Q338 637 245 637Q145 637 145 556Q145 511 195 454Z',
                 'M559 343Q538 -11 237 -11Q0 -11 0 183Q0 318 177 407L224 347Q90 277 90 188Q90 66 238 66Q447 66 474 343Z'),37)
    add('@',join(oval(190,72,350,404,70,63),rect(471,131,69,339),
        'M552 -95Q483 -147 342 -147Q0 -147 0 246Q0 710 397 710Q749 710 749 356Q749 73 558 73Q471 73 471 149H540Q540 136 564 136Q675 136 675 356Q675 643 395 643Q74 643 74 246Q74 -79 343 -79Q465 -79 552 -24Z'),49)
    return metrics

def build(out, style, bold):
    # Only project-drawn paths enter this font. Fixed timestamps make rebuilds comparable.
    width={'Signal':1.0,'Panel':1.055,'Index':.887,'Handheld':1.027,'Circuit':1.048}[style]
    family='Swarm '+style
    weight='Bold' if bold else 'Regular'
    name=family.replace(' ','')+'-'+weight
    data=outlines(style)
    assert set(data)==set(map(chr,range(33,127)))
    cmap={ord(c):UV2AGL.get(ord(c),'uni%04X'%ord(c)) for c in data}
    cmap[32]='space'
    advances={'.notdef':(500,0),'space':(243,0)}
    glyphs={g:TTGlyphPen(None).glyph() for g in advances}
    for c,(shape,l,r) in data.items():
        x,_,end,_=shape.bounds
        weight_delta=37 if bold else 0
        if style=='Handheld':
            weight_delta=57 if bold else 5
            # Open the internal corners, then round the outside terminals.
            radius=29 if bold else 22
            inset=shape.transform(1,0,0,1)
            inset.stroke(2*radius,sk.LineCap.ROUND_CAP,sk.LineJoin.ROUND_JOIN,2)
            inset.convertConicsToQuads(.5)
            shape=cut(shape,inset)
        else:
            radius=0
        if radius or bold:
            outline=shape.transform(1,0,0,1)
            outline.stroke(2*radius+weight_delta,sk.LineCap.BUTT_CAP,
                           sk.LineJoin.ROUND_JOIN if radius else sk.LineJoin.MITER_JOIN,2.3)
            outline.convertConicsToQuads(.5)
            shape=join(shape,outline)
            height_ratio=700/(700+weight_delta)
            shape=shape.transform(1,0,0,height_ratio,0,weight_delta*height_ratio/2)
        advance=round((end-x+l+r+weight_delta*.8)*width)
        left=round((l-weight_delta*.1)*width)
        shape=shape.transform(width,0,0,1,left-width*shape.bounds[0],0)
        shape.simplify(clockwise=True)
        pen=TTGlyphPen(None)
        shape.draw(Cu2QuPen(pen,.73))
        glyphs[cmap[ord(c)]]=pen.glyph()
        advances[cmap[ord(c)]]=(advance,left)
    if style=='Handheld':
        # Preserve every letter and gap in the approved, drawn wordmark.
        root=ET.parse(Path(__file__).resolve().parents[2]/'brand'/'handheld.svg')
        mark=sk.Path()
        for part in root.findall('.//{http://www.w3.org/2000/svg}path'):
            letter=path(part.attrib['d'])
            letter.fillType=sk.FillType.EVEN_ODD
            letter.simplify(clockwise=True)
            mark=join(mark,letter)
        mark=mark.transform(1,0,0,-1,36,700)
        mark.simplify(clockwise=True)
        pen=TTGlyphPen(None)
        mark.draw(Cu2QuPen(pen,.45))
        glyphs['SwarmCam']=pen.glyph()
        advances['SwarmCam']=(5064,36)
    fb=FontBuilder(1000,isTTF=True)
    fb.font.recalcTimestamp=False
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(advances)
    fb.setupHorizontalHeader(ascent=960,descent=-264,lineGap=0)
    fb.setupNameTable(dict(familyName=family,styleName=weight,uniqueFontIdentifier=name+' 1.000',
                          fullName=family+' '+weight,psName=name,version='Version 1.000'))
    fb.setupOS2(sTypoAscender=960,sTypoDescender=-264,sTypoLineGap=0,usWinAscent=960,
                usWinDescent=264,usWeightClass=700 if bold else 400,
                fsSelection=32 if bold else 64,sxHeight=520,sCapHeight=700)
    fb.setupPost()
    fb.font['head'].macStyle=int(bold)
    fb.font['head'].created=fb.font['head'].modified=3849120000
    pairs={'Sw':20,'Ca':10,'ft':38,'ff':33,'tt':23,'fr':5,'rm':8,'ri':4,'fi':1,'rw':21,'ry':18,'rt':25,'rv':27,'fa':8,'fo':7,'fw':15,'tw':22,'tr':5,'wa':2,'wv':22,'wi':8,'vv':18,'ov':-8,'cv':4,'xy':20,'wx':24,'xt':16,'tx':19,'Of':13,'To':-63,'Te':-60,'Ty':-46,'Tr':-32,'Ti':-14,
           'Av':-37,'Aw':-32,'AV':-71,'WA':-45,'Wa':-30,'We':-24,'VA':-71,'Vo':-36,
           'Va':-44,'Yo':-61,'Ya':-61,'LA':-5,'Ly':-40,'LT':-60,'Fa':-30,'Fo':-24,'Pa':-27,
           'ro':-7,'ra':-5,'vy':19,'Y.':-77,'v.':-42,'r.':-39,
           'P.':-55,'T.':-78,'ay':-8,'Ta':-55,'AT':-55,'ck':-4,'rc':-12,'oo':-7}
    kern=' '.join('pos %s %s %s;'%(cmap[ord(a)],cmap[ord(b)],v) for (a,b),v in pairs.items())
    features='feature kern { '+kern+' } kern;'
    if style=='Handheld':
        features+=' feature dlig { sub S w a r m space C a m by SwarmCam; } dlig;'
    addOpenTypeFeaturesFromString(fb.font,features)
    fp=out/(name+'.ttf')
    fb.font.save(fp)
    fb.font.flavor='woff2'
    target=io.BytesIO()
    fb.font.save(target)
    packed=target.getvalue()
    (out/(name+'.woff2')).write_bytes(packed)
    return '@font-face{font-family:"'+family+'";src:url(data:font/woff2;base64,'+base64.b64encode(packed).decode('ascii')+') format("woff2");font-weight:'+('550 950' if bold else '100 549')+';font-style:normal;font-display:swap}\n'

if __name__=='__main__':
    destination=Path(sys.argv[1])
    destination.mkdir(exist_ok=True,parents=True)
    sheets=[]
    for style in sys.argv[2:] or ['Signal','Panel','Index','Handheld','Circuit']:
        css=''.join(build(destination,style,w) for w in [False,True])
        sheets.append(css)
        (destination/(style.lower()+'.css')).write_text(css,encoding='ascii')

    (destination/'type.css').write_text('/* Swarm Sans. Rebuild from tools/type/build.py. */\n'+''.join(sheets),encoding='ascii')
