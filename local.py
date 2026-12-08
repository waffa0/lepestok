"""Local threaded HTTP adapter; uses the same HTTP webhook as cloud runtime."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

from app import handler


class Request(BaseHTTPRequestHandler):
    def handle_petal(self):
        parts = urlsplit(self.path)
        if parts.path != "/":
            self.send_error(404)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error(400)
            return
        if not 0 <= size <= 2048:
            self.send_error(413)
            return
        try:
            body = self.rfile.read(size).decode()
        except UnicodeError:
            self.send_error(400)
            return
        result = handler({"httpMethod":self.command,"headers":dict(self.headers.items()),
                          "queryStringParameters":{k:v[0] for k,v in parse_qs(parts.query).items()},
                          "body":body}, SimpleNamespace(token={}))
        data = result["body"].encode()
        self.send_response(result["statusCode"])
        for key, value in result["headers"].items():
            self.send_header(key, value)
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = handle_petal
    do_POST = handle_petal


def server(host="127.0.0.1", port=8080):
    return ThreadingHTTPServer((host,port),Request)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8080)
    p.add_argument("--mock",action="store_true",help="explicit test mode, no request to AI Studio")
    args = p.parse_args()
    defaults = {"PETAL_LOCAL_DB":"petal.sqlite3",
        "PETAL_LOCAL_WEBHOOK_URL":f"http://127.0.0.1:{args.port}/?route=webhook"}
    if args.mock:
        defaults.update(PETAL_LOCAL_MOCK="1",PETAL_WEBHOOK_SECRET="test-only-webhook-secret-do-not-publish")
    for k,v in defaults.items():
        os.environ.setdefault(k,v)
    for k in ("PETAL_WEBHOOK_SECRET",):
        if not os.environ.get(k):
            p.error(f"Set {k} or use --mock.")
    if not args.mock and not all(os.environ.get(k) for k in ("YC_FOLDER_ID","YANDEX_API_KEY")):
        p.error("Set YC_FOLDER_ID and YANDEX_API_KEY or use --mock.")
    with server(args.host,args.port) as httpd:
        print(f"Лепесток: http://{args.host}:{args.port}/",flush=True)
        httpd.serve_forever()
