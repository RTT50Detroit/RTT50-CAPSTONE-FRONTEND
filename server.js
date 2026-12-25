import express from 'express';
import http from 'node:http';
import https from 'node:https';
import process from 'node:process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const backendUrl = (process.env.VITE_APP_BASE_URL || 'https://smbe.tigerhost.domains').replace(/\/+$/, '');
const transportFor = (url) => url.protocol === 'https:' ? https : http;

// Serve static files from dist
app.use(express.static(join(__dirname, 'dist')));

// API proxy - forward all /api requests to backend
app.use('/api', (req, res) => {
  const url = new URL(`${backendUrl}${req.originalUrl}`);
  const headers = { ...req.headers, host: url.host };
  delete headers.connection;
  delete headers['transfer-encoding'];
  const upstream = transportFor(url).request(url, {
    method: req.method,
    headers,
  }, (response) => {
    const responseHeaders = { ...response.headers };
    delete responseHeaders.connection;
    delete responseHeaders['transfer-encoding'];
    res.writeHead(response.statusCode, responseHeaders);
    response.pipe(res);
  });
  upstream.on('error', (error) => {
    console.error('API proxy request failed:', error.name);
    if (res.headersSent) res.destroy(error);
    else res.status(502).json({ message: 'The service is unavailable.' });
  });
  req.pipe(upstream);
});

// Serve index.html for all other routes (SPA routing)
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${server.address().port}`);
});

server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/api/members/messages/live') {
    socket.destroy();
    return;
  }
  const url = new URL(`${backendUrl}${req.url}`);
  const upstream = transportFor(url).request(url, {
    method: 'GET',
    headers: { ...req.headers, host: url.host },
  });
  upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
    const lines = [`HTTP/${response.httpVersion} ${response.statusCode} ${response.statusMessage}`];
    for (let index = 0; index < response.rawHeaders.length; index += 2) {
      lines.push(`${response.rawHeaders[index]}: ${response.rawHeaders[index + 1]}`);
    }
    socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length) upstreamSocket.write(head);
    if (upstreamHead.length) socket.write(upstreamHead);
    socket.on('error', () => upstreamSocket.destroy());
    upstreamSocket.on('error', () => socket.destroy());
    socket.on('close', () => upstreamSocket.destroy());
    upstreamSocket.on('close', () => socket.destroy());
    socket.pipe(upstreamSocket).pipe(socket);
  });
  upstream.on('response', (response) => {
    response.resume();
    socket.end(`HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\nConnection: close\r\n\r\n`);
  });
  upstream.on('error', (error) => {
    console.error('WebSocket proxy failed:', error.name);
    socket.destroy();
  });
  upstream.end();
});
