from __future__ import annotations
import hashlib, hmac, json, mimetypes, os, re, shutil, subprocess, tempfile, threading, time, secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT=Path(__file__).resolve().parent.parent
HOST="127.0.0.1"; WEB_PORT=int(os.environ.get("SILMO_WEB_PORT","4173")); BAMBU_PORT=int(os.environ.get("SILMO_BAMBU_PORT","4174"))
MAX_UPLOAD=64*1024*1024; MAX_OUTPUT=MAX_UPLOAD*2
ALLOWED={"http://localhost:4173","http://127.0.0.1:4173"}
TOKEN=secrets.token_hex(24); ADAPTER=ROOT/"scripts"/"bambu-studio-bridge.ps1"
BLOCKED={".git",".github","node_modules","scripts","tests","docs","research","package.json","package-lock.json","pnpm-lock.yaml","yarn.lock",".gitignore",".gitattributes"}
NAME_RE=re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._ -]*\.(stl|3mf)$",re.I); ID_RE=re.compile(r"^[a-f0-9]{64}$",re.I)

def valid_name(v):
    if not isinstance(v,str) or len(v)>180 or Path(v).name!=v or ".." in v or not NAME_RE.fullmatch(v): raise ValueError("Erlaubt sind nur einfache STL- oder 3MF-Dateinamen.")
    return v

def settings(raw):
    if raw in (None,""): return {}
    x=json.loads(raw) if isinstance(raw,str) else raw
    if not isinstance(x,dict) or set(x)-{"layerHeight","wallLoops","infillPercent","supportEnabled"}: raise ValueError("Ungültige Druckeinstellungen.")
    o={}
    if "layerHeight" in x:
        n=x["layerHeight"]
        if isinstance(n,bool) or not isinstance(n,(int,float)) or not .04<=n<=.4 or abs(n/.01-round(n/.01))>1e-8: raise ValueError("Ungültige Schichthöhe.")
        o["layerHeight"]=n
    if "wallLoops" in x:
        n=x["wallLoops"]
        if isinstance(n,bool) or not isinstance(n,int) or not 1<=n<=10: raise ValueError("Ungültige Wandlinien.")
        o["wallLoops"]=n
    if "infillPercent" in x:
        n=x["infillPercent"]
        if isinstance(n,bool) or not isinstance(n,int) or not 0<=n<=100: raise ValueError("Ungültige Fülldichte.")
        o["infillPercent"]=n
    if "supportEnabled" in x:
        if not isinstance(x["supportEnabled"],bool): raise ValueError("Ungültige Stützstrukturen.")
        o["supportEnabled"]=x["supportEnabled"]
    return o

def profiles(raw):
    if raw in (None,""): return {}
    x=json.loads(raw) if isinstance(raw,str) else raw
    if not isinstance(x,dict) or set(x)-{"machineId","processId","filamentIds"}: raise ValueError("Ungültige Profil-Auswahl.")
    o={}
    for k in ("machineId","processId"):
        v=x.get(k)
        if v not in (None,""):
            if not isinstance(v,str) or not ID_RE.fullmatch(v): raise ValueError("Ungültige Profil-ID.")
            o[k]=v.lower()
    if "filamentIds" in x:
        a=x["filamentIds"]
        if not isinstance(a,list) or len(a)>8 or any(not isinstance(v,str) or not ID_RE.fullmatch(v) for v in a): raise ValueError("Ungültige Filamentprofil-Auswahl.")
        o["filamentIds"]=list(dict.fromkeys(v.lower() for v in a))
    return o

def run_ps(action, source=None, dest=None, proc=None, prof=None):
    args=["powershell.exe","-NoLogo","-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",str(ADAPTER),"-Action",action]
    if source: args += ["-InputFile",str(source)]
    if dest: args += ["-OutputFile",str(dest)]
    if action=="Slice" and proc: args += ["-ProcessSettingsJson",json.dumps(proc,separators=(",",":"))]
    if action=="Slice" and prof: args += ["-ProfileSelectionJson",json.dumps(prof,separators=(",",":"))]
    p=subprocess.run(args,cwd=str(ROOT),capture_output=True,text=True,timeout=300,check=False,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    if p.returncode: raise RuntimeError((p.stderr or p.stdout or "Bambu Studio wurde mit einem Fehler beendet.").strip()[-20000:])
    return p.stdout.strip()

class Handler(BaseHTTPRequestHandler):
    server_version="SILMO-local/1.0"
    def log_message(self,fmt,*args): print("[SILMO] "+(fmt%args))
    def json(self,status,obj):
        b=json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8"); self.send_header("Content-Length",str(len(b))); self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff"); self.end_headers()
        if self.command!="HEAD": self.wfile.write(b)
    def cors(self):
        origin=self.headers.get("Origin")
        if origin not in ALLOWED: self.json(403,{"error":"Nicht erlaubter SILMO-Ursprung."}); return False
        self._cors_origin=origin
        return True

class WebHandler(Handler):
    def do_GET(self): self.file()
    def do_HEAD(self): self.file()
    def file(self):
        try:
            p=unquote(urlsplit(self.path).path).lstrip("/") or "index.html"; parts=Path(p).parts
            if not parts or any(not x or x in (".","..") or x.startswith(".") for x in parts) or parts[0] in BLOCKED: raise PermissionError("Diese Projektdatei darf nicht ausgeliefert werden.")
            target=(ROOT/p).resolve(strict=True)
            if not target.is_relative_to(ROOT) or not target.is_file(): raise PermissionError("Ungültiger Projektpfad.")
            typ=mimetypes.guess_type(str(target))[0] or "application/octet-stream"
            if target.suffix.lower() in (".js",".mjs"): typ="text/javascript"
            if target.suffix.lower()==".wasm": typ="application/wasm"
            if target.suffix.lower() in (".html",".js",".mjs",".css",".json",".svg"): typ+="; charset=utf-8"
            size=target.stat().st_size; self.send_response(200); self.send_header("Content-Type",typ); self.send_header("Content-Length",str(size)); self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff"); self.send_header("Referrer-Policy","no-referrer"); self.end_headers()
            if self.command!="HEAD":
                with target.open("rb") as f: shutil.copyfileobj(f,self.wfile)
        except FileNotFoundError: self.send_error(404,"SILMO-Datei nicht gefunden.")
        except Exception as e: self.send_error(403,str(e))

class BambuHandler(Handler):
    def do_OPTIONS(self):
        if not self.cors(): return
        self.send_response(204); self.send_header("Access-Control-Allow-Origin",self._cors_origin); self.send_header("Vary","Origin"); self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS"); self.send_header("Access-Control-Allow-Headers","Authorization, Content-Type, X-File-Name, X-Process-Settings, X-Profile-Selection"); self.send_header("Cache-Control","no-store"); self.end_headers()
    def do_GET(self):
        if not self.cors(): return
        if self.path=="/health": return self.json(200,{"ok":True,"service":"SILMO local Bambu bridge","platform":"win32"})
        if self.path=="/api/bambu/session": return self.json(200,{"ok":True,"token":TOKEN})
        return self.json(404,{"error":"Unbekannter lokaler Endpunkt."})
    def do_POST(self):
        if not self.cors(): return
        supplied=re.sub(r"^Bearer\s+","",self.headers.get("Authorization",""),flags=re.I)
        if not hmac.compare_digest(supplied,TOKEN): return self.json(401,{"error":"Lokales Zugriffstoken fehlt oder ist ungültig."})
        if os.name!="nt": return self.json(501,{"error":"Die Bambu-Desktop-Brücke benötigt Windows."})
        prefix="/api/bambu/"; action=self.path[len(prefix):] if self.path.startswith(prefix) else ""
        if action not in {"detect","profiles","open","info","prepare","slice"}: return self.json(400,{"error":"Diese Bambu-Aktion ist nicht freigegeben."})
        folder=None; keep=False
        try:
            if action=="detect": return self.json(200,{"ok":True,"action":action,"details":run_ps("Detect")})
            if action=="profiles":
                raw=run_ps("Profiles"); items=json.loads(raw) if raw else []
                if not isinstance(items,list): items=[items]
                safe=[{k:v for k,v in x.items() if k!="path"} for x in items if isinstance(x,dict)]
                return self.json(200,{"ok":True,"action":action,"profiles":safe})
            name=valid_name(unquote(self.headers.get("X-File-Name",""))); length=int(self.headers.get("Content-Length","0"))
            if length<=0 or length>MAX_UPLOAD: raise ValueError("Datei ist leer oder grösser als 64 MB.")
            folder=Path(tempfile.mkdtemp(prefix="silmo-bambu-")); source=folder/name
            remaining=length
            with source.open("xb") as out:
                while remaining:
                    chunk=self.rfile.read(min(1024*1024,remaining))
                    if not chunk: raise ValueError("Dateiübertragung wurde vorzeitig beendet.")
                    out.write(chunk); remaining-=len(chunk)
            proc=settings(self.headers.get("X-Process-Settings")) if action=="slice" else {}
            prof=profiles(self.headers.get("X-Profile-Selection")) if action=="slice" else {}
            dest=folder/("silmo-"+action+".3mf") if action in ("prepare","slice") else None
            result=run_ps(action.capitalize(),source,dest,proc,prof)
            if action=="open":
                keep=True; t=threading.Timer(600,lambda:shutil.rmtree(folder,ignore_errors=True)); t.daemon=True; t.start()
            if dest:
                if not dest.is_file() or not 0<dest.stat().st_size<=MAX_OUTPUT: raise RuntimeError("Bambu Studio hat keine gültige 3MF-Ausgabedatei erstellt.")
                body=dest.read_bytes(); self.send_response(200); self.send_header("Access-Control-Allow-Origin",self._cors_origin); self.send_header("Vary","Origin"); self.send_header("Content-Type","model/3mf"); self.send_header("Content-Length",str(len(body))); self.send_header("Content-Disposition",'attachment; filename="silmo-'+action+'.3mf"'); self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff"); self.end_headers(); self.wfile.write(body); return
            return self.json(200,{"ok":True,"action":action,"filename":name,"details":result if action=="info" else "Datei wurde an Bambu Studio übergeben."})
        except Exception as e: return self.json(400,{"error":str(e) or e.__class__.__name__})
        finally:
            if folder and not keep: shutil.rmtree(folder,ignore_errors=True)

def main():
    if os.name!="nt": raise SystemExit("Die Bambu-Studio-Steuerung benötigt derzeit Windows.")
    if not ADAPTER.is_file(): raise SystemExit("PowerShell-Adapter fehlt: "+str(ADAPTER))
    web=ThreadingHTTPServer((HOST,WEB_PORT),WebHandler); bambu=ThreadingHTTPServer((HOST,BAMBU_PORT),BambuHandler)
    for s in (web,bambu): threading.Thread(target=s.serve_forever,daemon=True).start()
    print("SILMO läuft lokal auf diesem Laptop."); print("Weboberfläche: http://127.0.0.1:%d/"%WEB_PORT); print("Bambu-Brücke: http://127.0.0.1:%d"%BAMBU_PORT)
    print("Python-Standardbibliothek: keine Zusatzpakete, keine Downloads."); print("Token bleibt im Arbeitsspeicher. Es werden keine Druckaufträge gestartet."); print("Beenden mit Ctrl+C.")
    try:
        while True: time.sleep(1)
    except KeyboardInterrupt: print("\nSILMO wird beendet.")
    finally:
        web.shutdown(); bambu.shutdown(); web.server_close(); bambu.server_close()

if __name__=="__main__": main()
