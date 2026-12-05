import sys, json, os, mimetypes, time
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath("..")
def handler(route):
    u=route.request.url
    if not u.startswith("http://mc.test/"): return route.abort()
    p=u.split("http://mc.test/",1)[1].split("?")[0].split("#")[0] or "index.html"
    f=os.path.join(ROOT,p)
    if not os.path.isfile(f): return route.fulfill(status=404,body="nf")
    route.fulfill(status=200,headers={"Content-Type":mimetypes.guess_type(f)[0] or "application/octet-stream"},body=open(f,"rb").read())
HS={344:882,390:844,430:932,820:1180,1366:768,1440:900,1920:998}
def open_page(b,w,qs="",hash="",errs=None):
    ctx=b.new_context(viewport={"width":w,"height":HS[w]},has_touch=w<1000); pg=ctx.new_page(); pg.route("**/*",handler)
    if errs is not None:
        pg.on("console",lambda m: errs.append(m.type+": "+m.text[:300]) if m.type in("error","warning") else None); pg.on("pageerror",lambda e: errs.append("PAGEERROR: "+str(e)[:400]))
    pg.goto("http://mc.test/index.html"+qs+hash)
    return pg
def wait_ready(pg,limit=120):
    t=time.time()
    while time.time()-t<limit:
        if pg.evaluate("!document.body.classList.contains('is-loading')"): return round(time.time()-t,1)
        pg.wait_for_timeout(250)
    return -1
def launch(p): return p.chromium.launch(executable_path="/opt/hatch/bin/hatch-chromium-sandbox",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
if __name__=="__main__":
    w=int(sys.argv[1]); qs=sys.argv[2] if len(sys.argv)>2 else ""; tag=sys.argv[3] if len(sys.argv)>3 else "a"
    with sync_playwright() as p:
        b=launch(p); errs=[]; pg=open_page(b,w,qs,"",errs); t=wait_ready(pg)
        print("ready",t,"state",pg.evaluate("MC.Store.state"),"marks",pg.evaluate("MC.D&&MC.D.marks"),"q",pg.evaluate("MC.D&&JSON.stringify(MC.D.q)"))
        pg.wait_for_timeout(2500); pg.screenshot(path=f"../_qa/s/{tag}-{w}-start.jpg",type="jpeg",quality=80)
        if t>=0 and pg.evaluate("MC.Store.state")=="start":
            pg.evaluate("MC.Store.intent('start',{skip:true})"); pg.wait_for_timeout(1500)
            print(pg.evaluate("JSON.stringify(MC.Drive.state())")); pg.screenshot(path=f"../_qa/s/{tag}-{w}-drive.jpg",type="jpeg",quality=80)
            print("info",pg.evaluate("JSON.stringify(MC.D.info())"),"fps",pg.evaluate("MC.Store.fps"))
        print("ERRS",json.dumps(errs[:12],indent=1)); b.close()
