import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve backend/.env explicitly so scripts work from either repo root or /backend.
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });
