import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Serve static files from dist
app.use(express.static(join(__dirname, 'dist')));

// API proxy - forward all /api requests to backend
app.use('/api', (req, res) => {
  const backendUrl = process.env.VITE_APP_BASE_URL || 'https://socialmatchbackend.onrender.com';
  const url = new URL(req.originalUrl.substring(1), backendUrl);
  
  fetch(url, {
    method: req.method,
    headers: {
      ...req.headers,
      'host': new URL(backendUrl).host,
    },
    body: req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
  })
    .then(response => response.text())
    .then(body => {
      res.status(response.status);
      response.headers.forEach((value, name) => {
        if (!['content-encoding', 'transfer-encoding'].includes(name)) {
          res.set(name, value);
        }
      });
      res.send(body);
    })
    .catch(err => res.status(500).json({ error: err.message }));
});

// Serve index.html for all other routes (SPA routing)
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
