import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';

test('same-origin proxy forwards HTTP bodies and WebSocket upgrades', { timeout: 15000 }, async () => {
  const sockets = new Set();
  let resolveUpgradeClosed;
  const upgradeClosed = new Promise((resolve) => { resolveUpgradeClosed = resolve; });
  const backend = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      response.writeHead(201, { 'Content-Type': 'application/json', 'X-Upstream': 'yes' });
      response.end(JSON.stringify({
        path: request.url,
        authorization: request.headers.authorization,
        body: Buffer.concat(chunks).toString('base64'),
      }));
    });
  });
  backend.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  backend.on('upgrade', (request, socket) => {
    assert.equal(request.url, '/api/members/messages/live');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
    socket.on('data', (data) => socket.write(data));
    socket.on('end', () => socket.end());
    socket.on('close', resolveUpgradeClosed);
  });
  await new Promise((resolve) => backend.listen(0, '127.0.0.1', resolve));
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', VITE_APP_BASE_URL: `http://127.0.0.1:${backend.address().port}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stderr.on('data', (chunk) => { output += chunk; });
  try {
    const port = await new Promise((resolve, reject) => {
      let text = '';
      child.stdout.on('data', (chunk) => {
        text += chunk;
        const match = /Server running on port (\d+)/.exec(text);
        if (match) resolve(Number(match[1]));
      });
      child.once('error', reject);
      child.once('exit', (code) => reject(new Error(`Proxy exited: ${code} ${output}`)));
    });
    const body = Buffer.from([0, 1, 2, 255]);
    const result = await fetch(`http://127.0.0.1:${port}/api/test?value=1`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/octet-stream' },
      body,
    });
    assert.equal(result.status, 201);
    assert.equal(result.headers.get('x-upstream'), 'yes');
    assert.deepEqual(await result.json(), {
      path: '/api/test?value=1', authorization: 'Bearer test', body: body.toString('base64'),
    });
    await new Promise((resolve, reject) => {
      const socket = net.connect(port, '127.0.0.1');
      let response = Buffer.alloc(0);
      let upgraded = false;
      socket.on('connect', () => socket.write(
          'GET /api/members/messages/live HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n',
      ));
      socket.on('data', (data) => {
        response = Buffer.concat([response, data]);
        if (!upgraded) {
          const end = response.indexOf('\r\n\r\n');
          if (end < 0) return;
          assert.match(response.subarray(0, end).toString(), /^HTTP\/1\.1 101/);
          response = response.subarray(end + 4);
          upgraded = true;
          socket.write('probe');
        }
        if (upgraded && response.toString().includes('probe')) {
          socket.destroy();
          resolve();
        }
      });
      socket.on('error', reject);
    });
    await upgradeClosed;
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => backend.close(resolve));
  }
});
