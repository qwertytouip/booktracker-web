// Найпростіший сервер трекера книг на вбудованому модулі http (без залежностей):
// роздає лише файли клієнтської частини (білий список) і JSON-ендпоінти GET /api/books та GET /api/books/:id
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const ROOT = path.resolve(__dirname, '..');
const books = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'books.json'), 'utf8'));

// Білий список клієнтської частини: окремі файли в корені проєкту та теки, весь вміст яких можна віддавати
const PUBLIC_FILES = ['index.html'];
const PUBLIC_DIRS = ['css', 'js'];

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

// Заголовки безпеки для кожної відповіді:
// nosniff забороняє браузеру вгадувати тип вмісту, CSP дозволяє скрипти лише з власного origin і unpkg.
// 'unsafe-eval' потрібен, бо Vue компілює шаблони в браузері через new Function
const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': [
        "default-src 'self'",
        "script-src 'self' https://unpkg.com 'unsafe-eval'",
        "style-src 'self'",
        "img-src 'self' data:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'"
    ].join('; ')
};

// Надсилає дані у форматі JSON з указаним статус-кодом і правильним Content-Type
function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

// Надсилає коротке текстове повідомлення (для помилок роздачі файлів)
function sendText(res, statusCode, text) {
    res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(text);
}

// Обробляє запити до API: GET /api/books (з необов'язковим пошуком ?q=) і GET /api/books/:id
function handleApi(req, res, url) {
    if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Метод не підтримується' });
        return;
    }

    const parts = url.pathname.split('/').filter(Boolean);

    if (parts.length === 2 && parts[1] === 'books') {
        const query = (url.searchParams.get('q') || '').trim().toLowerCase();
        const result = query
            ? books.filter(book => book.title.toLowerCase().includes(query) || book.author.toLowerCase().includes(query))
            : books;
        sendJson(res, 200, result);
        return;
    }

    if (parts.length === 3 && parts[1] === 'books') {
        const book = books.find(item => String(item.id) === parts[2]);
        if (!book) {
            sendJson(res, 404, { error: `Книгу з id ${parts[2]} не знайдено` });
            return;
        }
        sendJson(res, 200, book);
        return;
    }

    sendJson(res, 404, { error: 'Ендпоінт не знайдено' });
}

// Перетворює шлях запиту на шлях до файлу клієнта; null - файл не входить до білого списку.
// Межа перевіряється через path.relative по сегментах, а не через startsWith;
// сегменти з крапкою на початку (.., .git, .idea) відхиляються
function resolvePublicFile(pathname) {
    let decoded;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        return null;
    }

    const requested = path.join(ROOT, decoded === '/' ? 'index.html' : decoded);
    const relativePath = path.relative(ROOT, requested);
    const segments = relativePath.split(path.sep);

    if (path.isAbsolute(relativePath) || segments.some(part => part === '' || part.startsWith('.'))) {
        return null;
    }

    const isPublicFile = segments.length === 1 && PUBLIC_FILES.includes(segments[0]);
    const isInPublicDir = segments.length > 1 && PUBLIC_DIRS.includes(segments[0]);
    return isPublicFile || isInPublicDir ? requested : null;
}

// Роздає лише файли клієнтської частини з білого списку; на все інше відповідає 404
function serveStatic(req, res, url) {
    const filePath = resolvePublicFile(url.pathname);
    if (!filePath) {
        sendText(res, 404, 'Файл не знайдено');
        return;
    }

    fs.readFile(filePath, (error, content) => {
        if (error) {
            sendText(res, 404, 'Файл не знайдено');
            return;
        }
        const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
    });
}

const server = http.createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        res.setHeader(name, value);
    }

    // Фіксована база замість заголовка Host: некоректний Host від клієнта не зламає розбір адреси
    const url = new URL(req.url, 'http://localhost');
    console.log(`${req.method} ${url.pathname}${url.search}`);

    if (url.pathname.startsWith('/api/')) {
        handleApi(req, res, url);
    } else {
        serveStatic(req, res, url);
    }
});

server.listen(PORT, () => {
    console.log(`Сервер запущено на http://localhost:${PORT}`);
});
