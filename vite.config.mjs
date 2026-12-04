import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function escapeCsv(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Hidden backend storage for Contact Us / Early Access submissions.
 * Saves submissions into data/contacts.csv (Excel-compatible, never exposed to browser users).
 */
function contactStoragePlugin() {
  const attachMiddleware = (middlewares) => {
    middlewares.use('/api/contact', (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }

      let rawBody = '';
      req.on('data', (chunk) => {
        rawBody += chunk.toString('utf8');
        if (rawBody.length > 16384) {
          req.destroy();
        }
      });

      req.on('end', () => {
        try {
          const payload = JSON.parse(rawBody || '{}');
          const email = typeof payload.email === 'string' ? payload.email.trim() : '';
          const mobile = typeof payload.mobile === 'string' ? payload.mobile.trim() : '';
          const role = typeof payload.role === 'string' ? payload.role.trim() : 'student';

          if (!email || !mobile) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Email and mobile number are required.' }));
            return;
          }

          const dataDir = path.resolve(process.cwd(), 'data');
          const csvFile = path.join(dataDir, 'contacts.csv');
          if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
          }

          if (!fs.existsSync(csvFile)) {
            fs.writeFileSync(csvFile, 'ID,Role,Email,Mobile,SubmittedAt\r\n', 'utf8');
          }

          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const submittedAt = new Date().toISOString();
          const row = [id, role, email, mobile, submittedAt].map(escapeCsv).join(',') + '\r\n';
          fs.appendFileSync(csvFile, row, 'utf8');

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true }));
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Invalid request payload.' }));
        }
      });
    });
  };

  return {
    name: 'arcanum-contact-storage',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), contactStoragePlugin()],
  server: {
    port: 3000,
    open: true,
  },
});
