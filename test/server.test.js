const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createServer, resolvePublicFile } = require('../server');

async function createFixture() {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'formpulse-test-'));
  await fs.writeFile(path.join(rootDir, 'index.html'), '<h1>FormPulse</h1>');
  await fs.writeFile(path.join(rootDir, 'form.html'), '<form></form>');
  await fs.writeFile(path.join(rootDir, 'app.js'), 'window.app = true;');
  await fs.writeFile(path.join(rootDir, 'server.js'), 'must not be served');
  return rootDir;
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve(server.address().port);
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function rawRequest(port, requestPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { hostname: '127.0.0.1', port, path: requestPath, method },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          resolve({
            statusCode: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    request.on('error', reject);
    request.end();
  });
}

test('resolves the homepage and query-string portal paths', async () => {
  const rootDir = await createFixture();
  try {
    assert.equal(resolvePublicFile('/', rootDir), path.join(rootDir, 'index.html'));
    assert.equal(
      resolvePublicFile('/form.html?client=cli_101', rootDir),
      path.join(rootDir, 'form.html'),
    );
  } finally {
    await fs.rm(rootDir, { recursive: true, force: true });
  }
});

test('rejects traversal paths in plain, encoded, and Windows separator forms', async () => {
  const rootDir = await createFixture();
  const attacks = [
    '/../../etc/passwd',
    '/%2e%2e/%2e%2e/etc/passwd',
    '/..%5c..%5cWindows%5cwin.ini',
  ];

  try {
    for (const target of attacks) {
      assert.throws(() => resolvePublicFile(target, rootDir), { statusCode: 403 }, target);
    }
  } finally {
    await fs.rm(rootDir, { recursive: true, force: true });
  }
});

test('rejects hidden files and server-side project files', async () => {
  const rootDir = await createFixture();
  try {
    assert.throws(() => resolvePublicFile('/.git/config', rootDir), { statusCode: 403 });
    assert.throws(() => resolvePublicFile('/.env', rootDir), { statusCode: 403 });
    assert.throws(() => resolvePublicFile('/server.js', rootDir), { statusCode: 404 });
    assert.throws(() => resolvePublicFile('/README.md', rootDir), { statusCode: 404 });
  } finally {
    await fs.rm(rootDir, { recursive: true, force: true });
  }
});

test('returns a client error for malformed encodings and null bytes', async () => {
  const rootDir = await createFixture();
  try {
    assert.throws(() => resolvePublicFile('/%E0%A4%A', rootDir), { statusCode: 400 });
    assert.throws(() => resolvePublicFile('/file%00.html', rootDir), { statusCode: 400 });
  } finally {
    await fs.rm(rootDir, { recursive: true, force: true });
  }
});

test('serves static files with safe headers and supports HEAD', async (t) => {
  const rootDir = await createFixture();
  const server = createServer({ rootDir });
  const port = await listen(server);
  t.after(async () => {
    await close(server);
    await fs.rm(rootDir, { recursive: true, force: true });
  });

  const page = await rawRequest(port, '/');
  assert.equal(page.statusCode, 200);
  assert.equal(page.body, '<h1>FormPulse</h1>');
  assert.equal(page.headers['x-content-type-options'], 'nosniff');
  assert.equal(page.headers['x-frame-options'], 'SAMEORIGIN');

  const head = await rawRequest(port, '/form.html', 'HEAD');
  assert.equal(head.statusCode, 200);
  assert.equal(head.body, '');
});

test('rejects traversal, unsupported methods, missing files, and private files over HTTP', async (t) => {
  const rootDir = await createFixture();
  const server = createServer({ rootDir });
  const port = await listen(server);
  t.after(async () => {
    await close(server);
    await fs.rm(rootDir, { recursive: true, force: true });
  });

  const traversal = await rawRequest(port, '/../../etc/passwd');
  assert.equal(traversal.statusCode, 403);
  assert.equal(traversal.body, 'Forbidden\n');

  const privateFile = await rawRequest(port, '/server.js');
  assert.equal(privateFile.statusCode, 404);

  const missing = await rawRequest(port, '/missing.js');
  assert.equal(missing.statusCode, 404);

  const post = await rawRequest(port, '/', 'POST');
  assert.equal(post.statusCode, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
});

test('does not follow symlinks outside the static root', async (t) => {
  const rootDir = await createFixture();
  const outsideFile = path.join(os.tmpdir(), 'formpulse-outside-' + process.pid + '.txt');
  const server = createServer({ rootDir });
  const port = await listen(server);

  await fs.writeFile(outsideFile, 'private');
  try {
    await fs.symlink(outsideFile, path.join(rootDir, 'outside.txt'));
  } catch (error) {
    await close(server);
    await fs.rm(rootDir, { recursive: true, force: true });
    await fs.rm(outsideFile, { force: true });
    if (error.code === 'EPERM' || error.code === 'EACCES') {
      t.skip('Symlink creation is not permitted in this environment');
      return;
    }
    throw error;
  }

  t.after(async () => {
    await close(server);
    await fs.rm(rootDir, { recursive: true, force: true });
    await fs.rm(outsideFile, { force: true });
  });

  const response = await rawRequest(port, '/outside.txt');
  assert.equal(response.statusCode, 403);
});
