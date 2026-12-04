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
 * Vercel Serverless Function: POST /api/contact
 * Stores Contact Us / Early Access submissions in CSV format (never readable by visitors).
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';
    const role = typeof body.role === 'string' ? body.role.trim() : 'student';

    if (!email || !mobile) {
      return res.status(400).json({ error: 'Email and mobile number are required.' });
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const submittedAt = new Date().toISOString();
    const entry = { id, role, email, mobile, submittedAt };

    const csvFile = path.join('/tmp', 'contacts.csv');
    if (!fs.existsSync(csvFile)) {
      fs.writeFileSync(csvFile, 'ID,Role,Email,Mobile,SubmittedAt\r\n', 'utf8');
    }
    const row = [id, role, email, mobile, submittedAt].map(escapeCsv).join(',') + '\r\n';
    fs.appendFileSync(csvFile, row, 'utf8');

    // Optional external webhook forwarding (e.g., Google Sheets / Discord / Slack / CRM)
    if (process.env.CONTACT_WEBHOOK_URL) {
      try {
        await fetch(process.env.CONTACT_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entry),
        });
      } catch {
        // Keep submission successful even if optional webhook fails
      }
    }

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(400).json({ error: 'Invalid request payload.' });
  }
}
