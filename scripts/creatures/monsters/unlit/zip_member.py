# list or fetch single members of a remote zip by HTTP range
import sys, io, zipfile, urllib.request, os
U="https://zenodo.org/records/8127870/files/100STYLE.zip?download=1"
def rng(a,b):
    r=urllib.request.Request(U,headers={'Range':f'bytes={a}-{b}','User-Agent':'curl/8'})
    with urllib.request.urlopen(r,timeout=100) as f: return f.read(), f.headers
_,h=rng(0,0); N=int(h['Content-Range'].split('/')[1])
class F(io.RawIOBase):
    p=0
    def seekable(s): return True
    def readable(s): return True
    def seek(s,o,w=0): s.p={0:0,1:s.p,2:N}[w]+o; return s.p
    def tell(s): return s.p
    def readinto(s,b):
        d=s.get(len(b)); b[:len(d)]=d; return len(d)
    def get(s,n=-1):
        if n<0: n=N-s.p
        if n<=0: return b''
        d,_=rng(s.p,min(N,s.p+n)-1); s.p+=len(d); return d
z=zipfile.ZipFile(io.BufferedReader(F(),1<<20))
if sys.argv[1]=='ls': print(N,'\n'.join(i.filename+' '+str(i.compress_size) for i in z.infolist() if i.filename.endswith('.bvh') and '_FW' in i.filename or i.filename.endswith('.csv')))
else:
    for n in sys.argv[2:]:
        with open(os.path.join(sys.argv[1],os.path.basename(n)),'wb') as o: o.write(z.read(n)); print(n,o.tell())
