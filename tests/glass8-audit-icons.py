from PIL import Image
from urllib.request import urlopen
from io import BytesIO
from pathlib import Path
import hashlib, json, re, sys
base=sys.argv[1].rstrip("/")
linked=sys.argv[2:] != ["--asset-only"]

def get(path,content_type):
  with urlopen(base+path,timeout=15) as res:
    assert res.status==200
    assert res.headers.get_content_type()==content_type, (path,res.headers)
    return res.read()

if linked:
  main=get("/","text/html").decode()
  manifest_path=re.search(r'<link rel="manifest" href="([^"]+)"',main).group(1)
  manifest=json.loads(get(manifest_path,"application/manifest+json"))
  got={x["purpose"]+x["sizes"]:x["src"] for x in manifest["icons"]}
  assert got == {"any192x192":"/icons/forma-pink-192.png","any512x512":"/icons/forma-pink-512.png","maskable512x512":"/icons/forma-pink-maskable-v2-512.png"}
  assert manifest["start_url"]==manifest["scope"]=="/" and manifest["display"]=="standalone"
  assert re.search(r'<link rel="apple-touch-icon"[^>]*href="[^"]*forma-pink-touch-180\.png(?:\?[^"]*)?"',main)
  assert re.search(r'<link rel="icon"[^>]*href="[^"]*forma-pink-favicon\.ico(?:\?[^"]*)?"',main)
  sw=get("/sw.js","text/javascript").decode()
  assert "/icons/forma-pink-maskable-v2-512.png" in sw and "/icons/forma-pink-maskable-512.png" not in sw
  print(manifest_path,got,"SW refs and HTML links verified")
for name,kind,n in [('forma-pink-touch-180.png','png',180),('forma-pink-192.png','png',192),('forma-pink-512.png','png',512),('forma-pink-maskable-v2-512.png','png',512),('forma-pink-favicon.ico','x-icon',48)]:
  data=get("/icons/"+name,"image/"+kind)
  image=Image.open(BytesIO(data))
  assert image.size==(n,n)
  if kind=='x-icon': assert image.ico.sizes()=={(16,16),(32,32),(48,48)}
  if name=='forma-pink-maskable-v2-512.png':
    assert hashlib.sha256(data).hexdigest()=='01f649de0ee69de82e38b1e2178797704210bc15b13d2409858f8a448b89a4fc'
  print("200",kind,name,image.size,len(data))
