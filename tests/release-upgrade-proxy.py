"""Test-only same-origin bridge: node glass.3 on 48780, candidate on 48781."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

class Bridge(BaseHTTPRequestHandler):
    upgraded = False
    network_drop = False
    def do_POST(self):
        if self.path in {"/test-switch", "/test-network-drop"}:
            if self.path == "/test-switch": Bridge.upgraded = True
            else: Bridge.network_drop = True
            self.send_response(200)
            self.send_header("Content-Length", "0")
            self.end_headers()
        else:
            self.forward("POST")
    def do_GET(self):
        self.forward("GET")
    def forward(self, method):
        if Bridge.network_drop:
            self.close_connection = True
            return
        port = 48781 if self.upgraded else 48780
        payload = self.rfile.read(int(self.headers.get("Content-Length", "0"))) if method == "POST" else None
        headers = {"Content-Type": self.headers.get("Content-Type", "application/json")} if payload else {}
        req = Request(f"http://127.0.0.1:{port}{self.path}", data=payload, method=method, headers=headers)
        try:
            response = urlopen(req, timeout=30)
        except HTTPError as ex:
            response = ex
        with response:
            body = response.read()
            self.send_response(response.status)
            for header in ("Content-Type","Cache-Control","Content-Security-Policy","Service-Worker-Allowed"):
                if response.headers.get(header): self.send_header(header,response.headers[header])
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            try: self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError): pass

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1",48782), Bridge).serve_forever()
