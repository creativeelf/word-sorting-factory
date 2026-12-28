from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
import random,math,subprocess
W,H=1280,720
base=Path(__file__).resolve().parent.parent/'web'/'media'
styles={
'intro':((12,18,35),(96,72,76),False, (1040,150), 10),
'nightfall':((7,12,29),(49,63,89),False,(960,150),6),
'dawn_attack':((46,36,58),(154,80,64),True,(990,240),8),
'dawn_safe':((45,58,80),(203,156,101),True,(1030,210),7),
'trial':((25,21,31),(128,77,48),False,(1000,174),7),
'trial_none':((30,29,43),(105,83,57),False,(1010,158),6),
'village_win':((40,59,81),(223,175,108),True,(1020,202),10),
'wolves_win':((18,15,35),(109,38,44),False,(980,150),10)
}
def lerp(a,b,t):return tuple(int(x+(y-x)*t) for x,y in zip(a,b))
def tree(d,x,y,height,col):
    d.rectangle((x-3,y-height*.86,x+3,y),fill=col)
    for i in range(4):
        top=y-height+i*height*.16; wide=height*(.14+i*.038)
        d.polygon([(x,top),(x-wide,top+height*.45),(x+wide,top+height*.45)],fill=col)
def house(d,x,y,ww,hh,wall,roof,lit=True):
    d.rectangle((x,y-hh,x+ww,y),fill=wall)
    d.polygon([(x-ww*.16,y-hh),(x+ww*.45,y-hh-ww*.55),(x+ww*1.14,y-hh)],fill=roof)
    d.rectangle((x+ww*.70,y-hh-ww*.32,x+ww*.81,y-hh+5),fill=roof)
    if lit:
        for u in [.22,.68]:
            w=max(3,int(ww*.12));xx=int(x+ww*u);yy=int(y-hh*.64)
            d.rectangle((xx,yy,xx+w,yy+w*1.4),fill=(210,133,57));d.line((xx+w*.5,yy,xx+w*.5,yy+w*1.4),fill=wall,width=1)
    d.rectangle((x+ww*.43,y-hh*.35,x+ww*.57,y),fill=roof)
for i,(key,(top,bottom,day,moon,dur)) in enumerate(styles.items()):
    r=random.Random(812+i); img=Image.new('RGB',(W,H));d=ImageDraw.Draw(img)
    for y in range(H):d.line((0,y,W,y),fill=lerp(top,bottom,min(1,y/(H*.82))))
    glow=Image.new('RGBA',(W,H),(0,0,0,0));gd=ImageDraw.Draw(glow);x,y=moon
    gd.ellipse((x-145,y-145,x+145,y+145),fill=(*((240,176,120) if day else (188,203,232)),50))
    glow=glow.filter(ImageFilter.GaussianBlur(45));img=Image.alpha_composite(img.convert('RGBA'),glow);d=ImageDraw.Draw(img)
    rad=48 if day else 58;d.ellipse((x-rad,y-rad,x+rad,y+rad),fill=(245,205,151) if day else (211,216,217))
    if not day:
        for _ in range(125):
            sx=r.randrange(W);sy=r.randrange(10,335);a=r.randrange(80,190)
            if math.hypot(sx-x,sy-y)>rad+4:d.ellipse((sx,sy,sx+1,sy+1),fill=(a,a,a+10))
    for layer in range(3):
        col=lerp(bottom,(15,25,36),.48+layer*.15)
        pts=[(0,H)]+[(xx,325+layer*55+r.randrange(-60,60)) for xx in range(0,W+80,80)]+[(W,H)]
        d.polygon(pts,fill=col)
    # Ghostly forest and hills around village.
    for j in range(80):
        tx=r.randrange(W);ty=r.randrange(438,570);th=r.randrange(40,140);tree(d,tx,ty,th,lerp((21,35,43),(7,15,23),(ty-438)/140))
    d.polygon([(0,565),(260,508),(420,560),(720,530),(1020,585),(1280,530),(1280,H),(0,H)],fill=(10,19,25))
    # Roof silhouettes and church tower.
    for j in range(10):
        xx=60+j*116+r.randrange(-15,15);yy=530+r.randrange(-12,18);ww=r.randrange(62,108);hh=r.randrange(45,72)
        house(d,xx,yy,ww,hh,(31,31,35),(12,19,25),key!='wolves_win' or j%3==0)
    xx=647;yy=552
    d.rectangle((xx-26,yy-162,xx+26,yy),fill=(25,28,34));d.polygon([(xx-38,yy-162),(xx,yy-245),(xx+38,yy-162)],fill=(12,18,24))
    d.rectangle((xx-2,yy-258,xx+2,yy-245),fill=(15,21,29))
    d.rectangle((xx-4,yy-110,xx+4,yy-88),fill=(206,137,74))
    # foreground silhouettes, path, atmospheric fog and ember.
    d.polygon([(490,H),(585,560),(664,552),(825,H)],fill=(47,42,39))
    for tx in [-30,95,1180,1300]:tree(d,tx,H+20,r.randrange(310,520),(5,12,18))
    # horizon fog over roofs, but not glowing text.
    fog=Image.new('RGBA',(W,H));fd=ImageDraw.Draw(fog)
    for j in range(14):
        fy=r.randrange(485,630);fx=r.randrange(-200,W);fd.ellipse((fx,fy,fx+r.randrange(140,410),fy+r.randrange(18,50)),fill=(176,174,169,15))
    fog=fog.filter(ImageFilter.GaussianBlur(15));img=Image.alpha_composite(img,fog)
    # gently vignette corners
    vig=Image.new('L',(W,H));vp=vig.load()
    for yy in range(H):
        for xx in range(W):
            dist=((xx-W/2)/(W*.72))**2+((yy-H/2)/(H*.75))**2
            vp[xx,yy]=min(155,int(dist*85))
    black=Image.new('RGBA',(W,H),(0,0,0));black.putalpha(vig);img=Image.alpha_composite(img,black).convert('RGB')
    jpg=base/(key+'.jpg');img.save(jpg,quality=87)
    # Silent placeholder cinematic with a gentle camera push and film fade.
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-loop','1','-i',str(jpg),'-vf',f"scale=1920:-1,zoompan=z='min(zoom+0.00035,1.09)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=960x540:fps=24,fade=t=in:st=0:d=0.65,fade=t=out:st={dur-.55}:d=0.55",'-t',str(dur),'-an','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',str(base/(key+'.mp4'))],check=True)
    print(key,flush=True)
