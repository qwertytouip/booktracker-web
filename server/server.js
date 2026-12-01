// Найпростіший сервер трекера книг на вбудованому модулі http (без залежностей):
// роздає статичні файли застосунку і JSON-ендпоінти GET /api/books та GET /api/books/:id
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const ROOT = path.join(__dirname, '..');
const books = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'books.json'), 'utf8'));

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

// Надсилає дані у форматі JSON з указаним статус-кодом і правильним Content-Type
function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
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

// Роздає файли клієнтської частини (index.html, css, js) з кореня проєкту
function serveStatic(req, res, url) {
    let relativePath;
    try {
        relativePath = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname);
    } catch {
        relativePath = '';
    }

    const filePath = path.join(ROOT, relativePath);
    if (!filePath.startsWith(ROOT + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Доступ заборонено');
        return;
    }

    fs.readFile(filePath, (error, content) => {
        if (error) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Файл не знайдено');
            return;
        }
        const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
    });
}

const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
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
