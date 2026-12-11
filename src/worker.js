import {handle} from './api.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (!env.PIN_KEY || !env.INSTRUCTOR_PASSWORD) {
        return Response.json({error:'The instructor must finish setting the classroom secrets.'}, {status:503});
      }
      return handle(request, env, request.headers.get('CF-Connecting-IP') || 'unknown');
    }
    if (url.pathname === '/healthz') {
      try {
        await env.DB.prepare('SELECT number FROM students LIMIT 1').first();
        const ready = Boolean(env.INSTRUCTOR_PASSWORD && env.PIN_KEY);
        return new Response(ready ? 'Ready' : 'Set both classroom secrets.', {
          status:ready ? 200 : 503, headers:{'Cache-Control':'no-store'}
        });
      } catch {
        return new Response('Database unavailable. Check the D1 binding and migration.', {status:503});
      }
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      return Response.redirect(env.CLASSROOM_PAGES_URL,302);
    }
    if (url.pathname === '/instructor') return Response.redirect(new URL('/instructor/', url),302);
    if (url.pathname === '/instructor/') {
      url.pathname = '/instructor/index.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  }
};
