import { NextRequest, NextResponse } from 'next/server';

/**
 * Password check for the Monster Walk admin panel.
 *
 * Exists so the admin screen can verify a password without POSTing a dummy
 * upload to `/api/halloween/photos` and reading the status code — which turned
 * the upload endpoint into a password oracle and wrote junk on success.
 *
 * Fails closed: if no password is configured the panel cannot be opened.
 */
function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.HALLOWEEN_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD;
  if (!expected) {
    console.error(
      'Halloween admin routes are disabled: set HALLOWEEN_ADMIN_PASSWORD (or ADMIN_PASSWORD).',
    );
    return false;
  }
  return req.headers.get('x-admin-password') === expected;
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
