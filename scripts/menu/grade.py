# capture.py's PNGs (the folder given) -> public/textures/menu/{L,V}-{plate,far,near}.webp. Prints the boxes menuscene.js needs.
# Figures: sunk towards silhouette, with the corona's light along the edges that face it
from PIL import Image,ImageFilter,ImageChops
from scipy import ndimage
import numpy as np, os, sys
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public','textures','menu','');os.makedirs(OUT,exist_ok=True)
S=os.path.join(sys.argv[1],'')
def go(tag,size,sun):
    W,H=size
    pl=Image.open(f'{S}{tag}-plate.png').resize(size,Image.LANCZOS)
    pl.save(OUT+f'{tag}-plate.webp',quality=74,method=6)
    rep={}
    for k in ('far','near'):
        big=Image.open(f'{S}{tag}-{k}.png');m=Image.open(f'{S}{tag}-{k}Mask.png').convert('L').point(lambda v:255 if v>90 else 0)
        # spread the figures' own colours past their edge, so no background light is left round them
        inner=m.filter(ImageFilter.MinFilter(3))
        a=np.asarray(m.resize(size,Image.LANCZOS),np.float32)/255
        c=np.asarray(big.resize(size,Image.LANCZOS),np.float32)/255
        yy,xx=np.mgrid[0:H,0:W].astype(np.float32);sx,sy=sun[0]*W,sun[1]*H
        dx,dy=sx-xx,sy-yy;d=np.hypot(dx,dy)/H
        blur=np.asarray(Image.fromarray((a*255).astype('uint8')).filter(ImageFilter.GaussianBlur(H/360)),np.float32)/255
        gy,gx=np.gradient(blur);n=np.hypot(gx,gy)+1e-5
        face=np.clip((-gx*dx-gy*dy)/(n*(np.hypot(dx,dy)+1e-3)),0,1)*np.clip(n*H/70,0,1)
        glow=np.exp(-d*2.6)
        body=c*(.42+.3*np.exp(-d*5))[...,None]
        rim=(face*.75+np.clip(n*H/70,0,1)*.25)*glow
        o=np.clip(body+rim[...,None]*np.array([1.,.84,.55],np.float32)*.85,0,1)
        # each one's shadow, thrown towards the eye by the light behind it
        lab,n_=ndimage.label(a>.5);sh=np.zeros((H,W),np.float32)
        for i,sl in enumerate(ndimage.find_objects(lab)):
            y0,y1,x0,x1=sl[0].start,sl[0].stop,sl[1].start,sl[1].stop
            if (y1-y0)<H*.02: continue
            part=lab[sl]==i+1;hh=y1-y0;w=x1-x0;any_=part.any(0)
            foot=np.where(any_,hh-1-np.argmax(part[::-1],0),0);foot=ndimage.maximum_filter1d(foot,max(3,int(W*.045)));foot=ndimage.uniform_filter1d(foot.astype(np.float32),max(3,int(W*.008))).astype(int)
            top=int(np.argmax(part.any(1)));X0=np.arange(w);lean=((x0+x1)/2/W-sun[0])*1.2
            for j in range(int(hh*.8)):
                src=foot-int(j/.8);ok=src>=top
                if not ok.any(): break
                val=np.where(ok,part[np.clip(src,0,hh-1),X0],0)*.62*np.clip(1-j/(np.maximum(foot-top,1)*.8),0,1)
                y=y0+foot-int(H*.004)+j;x=x0+X0+int(lean*j);g=(y<H)&(x>=0)&(x<W)&(val>0)
                np.maximum.at(sh,(y[g],x[g]),val[g].astype(np.float32))
        sh=np.asarray(Image.fromarray((sh*255).astype('uint8')).filter(ImageFilter.GaussianBlur(H/400)),np.float32)/255
        al=a+sh*(1-a);o=o*(a/np.maximum(al,1e-4))[...,None];a=al
        im=Image.fromarray((o*255).astype('uint8')).convert('RGBA');im.putalpha(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')))
        box=im.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox();pad=6;box=(max(0,box[0]-pad),max(0,box[1]-pad),min(W,box[2]+pad),min(H,box[3]+pad))
        im.crop(box).save(OUT+f'{tag}-{k}.webp',quality=78,alpha_quality=85,method=6)
        rep[k]=[round(box[0]/W,5),round(box[1]/H,5),round(box[2]/W,5),round(box[3]/H,5)]
        t=pl.convert('RGBA');t.alpha_composite(im);t.convert('RGB').save(f'{S}{tag}-comp-{k}.png')
    print(tag,rep)
go('L',(1920,1080),(.68,.403));go('V',(1080,2160),(.58,.34))
