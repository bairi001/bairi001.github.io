"""Local/LAN-only, non-production review server. Never use as a production host."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, unquote
import argparse
import html
import mimetypes
import re
import socket

ROOT=Path(__file__).resolve().parent.parent
CSP="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; form-action 'none'; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'"
QA_FILES = {"scripts/fixtures/" + name + ".html" for name in
            ("menu-v2-harness", "booking-mock-submit", "booking-mobile-width-check")}
GUARD="""<script>
(()=> {
  const note="REVIEW ONLY — no real reservation, message, call or analytics is sent.";
  window.open=()=>{alert(note);return null};
  window.fetch=()=>Promise.reject(new Error(note));
  window.gtag=()=>{};
  window.__isolatedReview=true;
  const lockLink=a=>{
    const raw=a.getAttribute("href");if(!raw||raw.startsWith("#"))return;
    try{
      const u=new URL(raw,location.href);
      if(u.origin===location.origin && /^https?:$/.test(u.protocol))return;
      if(u.origin==="https://shinyuuan.jp"){a.setAttribute("href",u.pathname+u.search+u.hash);return;}
    }catch{}
    a.dataset.reviewUrl=raw;a.setAttribute("href","#review-blocked");
  };
  const scan=n=>{if(n.nodeType===1){if(n.matches("a[href]"))lockLink(n);n.querySelectorAll("a[href]").forEach(lockLink);}};
  new MutationObserver(records=>{for(const m of records){if(m.type==="attributes")scan(m.target);else m.addedNodes.forEach(scan);}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["href"]});
  document.addEventListener("click",e=>{
    const link=e.target.closest("a[href]");if(link)lockLink(link);
    const a=e.target.closest("a[data-review-url],#emailApply,#lineApply,#webSubmitButton,#submitButton,button[type=submit],input[type=submit]");
    if(a){e.preventDefault();e.stopImmediatePropagation();alert(note);}
  },true);
  document.addEventListener("submit",e=>{e.preventDefault();e.stopImmediatePropagation();alert(note);},true);
})();
</script>"""
def safe_html(source):
    # Candidate source is not rewritten on disk. Only the review response is sanitized.
    source=re.sub(r'<meta\b[^>]*name=["\']robots["\'][^>]*>','',source,flags=re.I)
    source=re.sub(r'<script\b[^>]*src=["\']https?://[^"\']+["\'][^>]*>[\s\S]*?</script>','',source,flags=re.I)
    source=re.sub(r'<script(?:\s[^>]*)?>(?=[\s\S]*?</script>)([\s\S]*?)</script>',
                  lambda m:'' if re.search(r'gtag\s*\(\s*["\']config["\']',m.group(1)) else m.group(0),
                  source,flags=re.I)
    source=re.sub(r'<link\b[^>]*\brel=["\x27](?:preconnect|dns-prefetch|stylesheet|preload|prefetch)["\x27][^>]*>',
                  lambda m:"" if "https://" in m.group(0) or "http://" in m.group(0) else m.group(0),
                  source,flags=re.I)
    # External links cannot be activated, including long-press in mobile Safari.
    def anchor(m):
        tag=m.group(0)
        def href(h):
            dest=html.unescape(h.group(2))
            if dest.startswith("https://shinyuuan.jp/"):
                return 'href="'+html.escape(dest[len("https://shinyuuan.jp"):],quote=True)+'"'
            if re.match(r'(?i)^(?:https?://|tel:|mailto:|//)',dest):
                return 'href="#review-blocked" data-review-url="'+html.escape(dest,quote=True)+'"'
            return h.group(0)
        return re.sub(r'\bhref\s*=\s*(["\'])(.*?)\1',href,tag,flags=re.I)
    source=re.sub(r'<a\b[^>]*>',anchor,source,flags=re.I)
    source=re.sub(r'<head\b[^>]*>',lambda m:m.group(0)+'<meta name="robots" content="noindex,nofollow">'+GUARD,source,count=1,flags=re.I)
    source=re.sub(r'<body\b[^>]*>',lambda m:m.group(0)+'<div role="status" style="background:#f0e5c9;color:#263b38;text-align:center;padding:5px;font:12px sans-serif">REVIEW ONLY · 予約・送信はできません · 测试版，不会真实提交</div>',source,count=1,flags=re.I)
    return source.encode("utf-8")

class ReviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy",CSP)
        self.send_header("X-Robots-Tag","noindex, nofollow, noarchive")
        self.send_header("Cache-Control","no-store")
        super().end_headers()
    def log_message(self,fmt,*args):
        if not self.server.quiet: super().log_message(fmt,*args)
    def do_POST(self): self.send_error(405,"Review server does not accept submissions")
    def do_GET(self):
        try:
            self.serve(False)
        except (BrokenPipeError, ConnectionResetError):
            # A menu navigation can cancel a pending image download.
            self.close_connection=True
    def do_HEAD(self): self.serve(True)
    def serve(self,head):
        request_path=unquote(urlsplit(self.path).path)
        if request_path=="/robots.txt":
            content=b"User-agent: *\nDisallow: /\n"
            self.send_response(200);self.send_header("Content-Type","text/plain");self.send_header("Content-Length",str(len(content)));self.end_headers()
            if not head:self.wfile.write(content)
            return
        if request_path.endswith("/"):request_path+="index.html"
        relative=request_path.lstrip("/")
        parts=Path(relative).parts
        allowed=(len(parts)==1 and relative.endswith(".html")) or (len(parts)==2 and parts[0] in {"en","zh","ko","recruit"} and relative.endswith(".html")) or (relative.startswith("assets/") and not any(p.startswith(".") for p in parts)) or relative=="data/prices.json" or (self.server.qa and relative in QA_FILES)
        file=(ROOT/relative).resolve()
        if not allowed or any(part.startswith(".") for part in parts) or ROOT not in file.parents or not file.is_file():
            self.send_error(404);return
        if file.suffix==".html":
            source=file.read_text(encoding="utf-8")
            if self.server.qa and relative in QA_FILES:
                source=re.sub(r'<meta data-review-lock [^>]+>', "", source, count=1)
            data=safe_html(source)
            ctype="text/html; charset=utf-8"
        else:
            data=file.read_bytes();ctype=mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        self.send_response(200);self.send_header("Content-Type",ctype);self.send_header("Content-Length",str(len(data)));self.end_headers()
        if not head:self.wfile.write(data)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--host",default="127.0.0.1")
    p.add_argument("--port",type=int,default=8765)
    p.add_argument("--quiet",action="store_true")
    p.add_argument("--qa",action="store_true",help="Enable isolated fixtures on loopback only")
    args=p.parse_args()
    if args.qa and args.host != "127.0.0.1":
        p.error("--qa requires 127.0.0.1")
    server=ThreadingHTTPServer((args.host,args.port),ReviewHandler);server.quiet=args.quiet
    server.qa=args.qa
    print("Local review: http://127.0.0.1:%d/menu.html"%args.port,flush=True)
    if args.host=="0.0.0.0":
        try:
            addresses=set(socket.gethostbyname_ex(socket.gethostname())[2])
            for address in sorted(addresses):
                if not address.startswith("127."):print("Same Wi-Fi phone: http://%s:%d/menu.html"%(address,args.port),flush=True)
        except OSError:pass
        print("Trusted LAN only. Do not port-forward or expose to the internet.",flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
