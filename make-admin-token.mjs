#!/usr/bin/env node
/**
 * Usage (PowerShell):
 * $env:TENANT_ID="0f5a3b7b-4e32-4fa8-8f9e-3b0b2d15a6ce"
 * node .\make-admin-token.mjs
 * Paste output into apps/admin-web/.env.local => VITE_ADMIN_TOKEN=...
 */
import jwt from 'jsonwebtoken';

const secret = process.env.CLOUD_JWT_SECRET ?? 'cloud-secret';
const tenantId = process.env.TENANT_ID;
if (!tenantId) {
  process.stderr.write('TENANT_ID is required\n');
  process.exit(1);
}
const payload = { sub: 'dev-admin', tenantId };

const token = jwt.sign(payload, secret, { expiresIn: '2h' });
process.stdout.write(token);
