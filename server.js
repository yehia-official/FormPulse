const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

const BLOCKED_FILES = new Set([
  'license',
  'license.md',
  'readme.md',
  'server.js',
  'vercel.json',
]);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function resolvePublicFile(requestTarget, rootDir = PUBLIC_DIR) {
  const rawPath = String(requestTarget || '/').split('?')[0];

  if (!rawPath.startsWith('/')) {
    throw httpError(400, 'Invalid request path');
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    throw httpError(400, 'Malformed URL encoding');
  }

  if (decodedPath.includes('\0')) {
    throw httpError(400, 'Invalid request path');
  }

  // Treat both slash styles as separators so traversal checks work on Windows and Linux.
  const segments = decodedPath.replace(/\\/g, '/').split('/').filter(Boolean);

  if (segments.some((segment) => segment === '.' || segment === '..' || segment.startsWith('.'))) {
    throw httpError(403, 'Forbidden');
  }

  const relativePath = segments.length > 0 ? path.join(...segments) : 'index.html';
  const absoluteRoot = path.resolve(rootDir);
  const filePath = path.resolve(absoluteRoot, relativePath);
  const relativePathFromRoot = path.relative(absoluteRoot, filePath);

  if (
    relativePathFromRoot === '..' ||
    relativePathFromRoot.startsWith('..' + path.sep) ||
    path.isAbsolute(relativePathFromRoot)
  ) {
    throw httpError(403, 'Forbidden');
  }

  if (BLOCKED_FILES.has(path.basename(filePath).toLowerCase())) {
    throw httpError(404, 'Not Found');
  }

  return filePath;
}

function isPathInside(rootPath, targetPath) {
  const relativePath = path.relative(rootPath, targetPath);

  return (
    relativePath === '' ||
    (relativePath !== '..' &&
      !relativePath.startsWith('..' + path.sep) &&
      !path.isAbsolute(relativePath))
  );
}

function sendText(res, statusCode, message, method) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
  });
  res.end(method === 'HEAD' ? undefined : message);
}

function createServer(options = {}) {
  const rootDir = path.resolve(options.rootDir || PUBLIC_DIR);

  return http.createServer(async (req, res) => {
    const method = req.method || 'GET';

    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      sendText(res, 405, 'Method Not Allowed\n', method);
      return;
    }

    let filePath;
    try {
      filePath = resolvePublicFile(req.url, rootDir);
    } catch (error) {
      const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 400;
      sendText(res, statusCode, statusCode === 403 ? 'Forbidden\n' : 'Bad Request\n', method);
      return;
    }

    try {
      const realRoot = await fs.realpath(rootDir);
      const realFilePath = await fs.realpath(filePath);

      // Resolve symlinks before serving so a link inside the site cannot escape its root.
      if (!isPathInside(realRoot, realFilePath)) {
        sendText(res, 403, 'Forbidden\n', method);
        return;
      }

      const fileStats = await fs.stat(realFilePath);
      if (!fileStats.isFile()) {
        sendText(res, 404, 'Not Found\n', method);
        return;
      }

      const content = await fs.readFile(realFilePath);
      const extension = path.extname(realFilePath).toLowerCase();

      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
        'Content-Length': content.length,
      });
      res.end(method === 'HEAD' ? undefined : content);
    } catch (error) {
      const statusCode = error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR'
        ? 404
        : 500;
      sendText(
        res,
        statusCode,
        statusCode === 404 ? 'Not Found\n' : 'Internal Server Error\n',
        method,
      );
    }
  });
}

if (require.main === module) {
  const server = createServer();

  server.listen(PORT, HOST, () => {
    console.log('FormPulse local server: http://' + HOST + ':' + PORT + '/');
    console.log('Demo portal: http://' + HOST + ':' + PORT + '/?client=cli_101');
  });

  server.on('error', (error) => {
    console.error('Unable to start FormPulse server:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { createServer, resolvePublicFile };
