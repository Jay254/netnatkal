import dotenv from 'dotenv';
import path from 'path';

// Always load the project's .env (from src/server/lib or dist/server/lib), wherever the process was started.
// Imported first by server.ts so every module sees the variables at load time.
dotenv.config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

// `npm start` runs the compiled .js files and `npm run dev` runs the .ts files. Next.js and React read NODE_ENV
// as they load, so settle it here, before server.ts imports them.
if (!process.env.NODE_ENV) Object.assign(process.env, { NODE_ENV: __filename.endsWith('.js') ? 'production' : 'development' });

export const PORT = Number(process.env.PORT) || 3000;
