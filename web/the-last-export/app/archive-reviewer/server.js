"use strict";

const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const tar = require("tar");

const MAX_ARCHIVE_BYTES = 32 * 1024;
const MAX_ENTRIES = 16;

function send(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

async function review(body) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "archive-review-"));
  const archivePath = path.join(directory, "upload.tar");
  try {
    await fs.writeFile(archivePath, body, { mode: 0o600, flag: "wx" });
    const entries = [];
    await tar.t({
      file: archivePath,
      onentry(entry) {
        if (entries.length < MAX_ENTRIES) {
          entries.push({ path: entry.path, type: entry.type });
        }
      },
    });
    return entries;
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

const server = http.createServer((request, response) => {
  if (request.method === "GET" && request.url === "/healthz") {
    return send(response, 200, { status: "ok" });
  }
  if (request.method !== "POST" || request.url !== "/review") {
    return send(response, 404, { error: "not found" });
  }

  const chunks = [];
  let length = 0;
  let oversized = false;
  request.on("data", (chunk) => {
    length += chunk.length;
    if (length > MAX_ARCHIVE_BYTES) {
      oversized = true;
    } else {
      chunks.push(chunk);
    }
  });
  request.on("end", async () => {
    if (oversized || length === 0) {
      return send(response, oversized ? 413 : 400, { error: "invalid archive size" });
    }
    try {
      const entries = await review(Buffer.concat(chunks, length));
      return send(response, 200, { entries });
    } catch {
      return send(response, 400, { error: "invalid archive" });
    }
  });
});

server.listen(8091, "0.0.0.0");
