import concurrent.futures
import http.cookiejar
import json
from pathlib import Path
import socket
import sys
import threading
import time
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import app


class SharedServiceTests(unittest.TestCase):
    def setUp(self):
        self.server = app.UpgradeServer(("127.0.0.1", 0), "SSL_CTF{test}")
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = "http://127.0.0.1:" + str(self.server.server_port)
        self.client = self.new_client()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def new_client(self):
        return urllib.request.build_opener(
            urllib.request.ProxyHandler({}),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
        )

    def request(self, path, data=None, client=None, method=None, headers=None):
        request = urllib.request.Request(
            self.base + path,
            data=json.dumps(data).encode() if data is not None else None,
            method=method,
            headers={"Content-Type": "application/json", **(headers or {})},
        )
        try:
            response = (client or self.client).open(request, timeout=3)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            return response.status, response.headers, response.read()

    def test_slow_patch_does_not_block_other_players(self):
        with socket.create_connection(("127.0.0.1", self.server.server_port)) as slow:
            slow.sendall(b"PATCH /api/creator/applications/test HTTP/1.1\r\nHost: localhost\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{")
            time.sleep(0.1)
            try:
                with concurrent.futures.ThreadPoolExecutor() as pool:
                    other = pool.submit(self.request, "/api/session")
                    self.assertEqual(other.result(timeout=1)[0], 200)

                    self.assertTrue(self.server.lock.acquire(timeout=1))
                    self.server.lock.release()
            finally:
                slow.sendall(b"}")
                slow.recv(4096)

    def test_invalid_patch_body(self):
        for data in ([], "invalid"):
            self.assertEqual(self.request("/api/creator/applications/test", data, method="PATCH")[0], 400)

    def test_auth_rate_limit_and_refill(self):
        data = {"username": "tester", "password": "password123"}
        with patch.object(app, "password_hash", return_value=bytes(32)) as hashing:
            self.server.auth_tokens = 0
            self.server.auth_updated = time.monotonic()
            for path in ("/api/auth/login", "/api/auth/register"):
                response = self.request(path, data)
                self.assertEqual(response[0], 429)
                self.assertEqual(response[1]["Retry-After"], "1")
            hashing.assert_not_called()
            self.assertEqual(self.request("/api/auth/logout", {})[0], 200)
            self.server.auth_updated -= 1
            self.assertEqual(self.request("/api/auth/register", data)[0], 200)
            self.assertEqual(hashing.call_count, 1)

    def test_parallel_auth_rejected_without_blocking_gameplay(self):
        entered, release = threading.Event(), threading.Event()
        real_hash = app.password_hash
        def slow_hash(*args):
            entered.set()
            release.wait(3)
            return real_hash(*args)
        data = {"username": "tester", "password": "password123"}
        with patch.object(app, "password_hash", side_effect=slow_hash) as hashing:
            with concurrent.futures.ThreadPoolExecutor() as pool:
                first = pool.submit(self.request, "/api/auth/register", data)
                try:
                    self.assertTrue(entered.wait(1))
                    self.assertEqual(self.request("/api/auth/login", data)[0], 429)
                    self.assertEqual(self.request("/api/session")[0], 200)
                    self.assertEqual(hashing.call_count, 1)
                finally:
                    release.set()
                self.assertEqual(first.result()[0], 200)
        self.assertEqual(self.request("/api/auth/login", data)[0], 200)

    def test_two_players_solve_independently(self):
        clients = [self.client, self.new_client()]
        applications, rounds = [], []
        for index, client in enumerate(clients):
            self.assertEqual(self.request("/api/auth/register", {"username": "tester" + str(index), "password": "password123"}, client)[0], 200)
            response = self.request("/api/creator/applications", {}, client)
            aid = json.loads(response[2])["id"]
            applications.append(aid)
            path = "/api/creator/applications/" + aid
            self.assertEqual(self.request("/api/broadcasts/framebyfox-live/join", {"application_id": aid}, client)[0], 200)
            package = json.loads(self.request(path + "/export?version=1", client=client)[2])
            package["links"][0]["relation"] = "channel_endorsement"
            tag = self.request(path, client=client)[1]["ETag"]
            response = self.request(path + "/imports", {"package": package}, client, headers={"If-Match": tag})
            self.assertEqual(response[0], 200)
            response = self.request(path + "/submit", {}, client, headers={"If-Match": response[1]["ETag"]})
            self.assertEqual(json.loads(response[2])["role"], "youtuber")
            response = self.request("/api/upgrade/start", {"source_ids": ["ak47-redline"], "target_id": "flag"}, client)
            round_ = json.loads(response[2])["round"]
            rid, nonce = round_["id"], round_["input_nonce"]
            tag = self.request("/api/studio/round", client=client)[1]["ETag"]
            for key in tag.strip('"').split(":")[2].split("-"):
                response = self.request("/api/upgrade/input", {"round_id": rid, "key": "Key" + key, "nonce": nonce}, client)
                nonce = json.loads(response[2])["round"]["input_nonce"]
            rounds.append(rid)
        self.assertEqual(self.request("/api/creator/applications/" + applications[0], client=clients[1])[0], 404)
        time.sleep(12.1)
        rewards = []
        for client, rid in zip(clients, rounds):
            response = self.request("/api/upgrade/finish", {"round_id": rid}, client)
            rewards.append(json.loads(response[2])["reward_url"])
        self.assertEqual(self.request(rewards[0], client=clients[1])[0], 404)
        for client, reward in zip(clients, rewards):
            response = self.request(reward, client=client)
            self.assertEqual(response[0], 200)
            self.assertTrue(response[2].startswith(b"\x89PNG"))


if __name__ == "__main__":
    unittest.main()
