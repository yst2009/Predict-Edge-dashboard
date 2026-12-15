import app from '../server/index.js';

export default function handler(req, res) {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const forwardedPath = urlObj.searchParams.get('__vercel_path');
  if (forwardedPath !== null) {
    urlObj.searchParams.delete('__vercel_path');
    const qs = urlObj.searchParams.toString();
    req.url = `/api/${forwardedPath}${qs ? `?${qs}` : ''}`;
  }
  return app(req, res);
}
