// Обрано Vue 3: глобальна CDN-збірка працює без Babel і збірки, шаблони пишуться звичайним HTML, а стан змінюється простим присвоюванням
console.log('script.js підключено');
const API_URL = '/api/books';
const REQUEST_TIMEOUT_MS = 5000;

const STORAGE_KEY = 'books';
const MIGRATION_FLAG = 'booksMigrated';
const DB_NAME = 'BookTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'books';

const STATUS_LABELS = {
    reading: 'Читаю',
    finished: 'Прочитано',
    planned: 'В планах'
};

const NEXT_STATUS = {
    planned: 'reading',
    reading: 'finished',
    finished: 'planned'
};

const PROGRESS_STEP = 25;

const DEFAULT_BOOKS = [
    { id: 1, title: "C# in Depth", author: "Джон Скіт", pages: 528, currentPage: 528, status: "finished", rating: 5 },
    { id: 2, title: "Python Crash Course", author: "Ерік Матез", pages: 544, currentPage: 210, status: "reading", rating: 0 },
    { id: 3, title: "Dune", author: "Френк Герберт", pages: 896, currentPage: 350, status: "reading", rating: 0 },
    { id: 4, title: "The Martian", author: "Енді Вір", pages: 369, currentPage: 369, status: "finished", rating: 4 },
    { id: 5, title: "1984", author: "Джордж Орвелл", pages: 328, currentPage: 0, status: "planned", rating: 0 },
    { id: 6, title: "A Game of Thrones", author: "Джордж Р. Р. Мартін", pages: 835, currentPage: 835, status: "finished", rating: 5 },
    { id: 7, title: "American Gods", author: "Ніл Ґейман", pages: 632, currentPage: 0, status: "planned", rating: 0 },
    { id: 8, title: "The Shining", author: "Стівен Кінг", pages: 659, currentPage: 120, status: "reading", rating: 0 },
    { id: 9, title: "Atomic Habits", author: "Джеймс Клір", pages: 320, currentPage: 320, status: "finished", rating: 4 },
    { id: 10, title: "Educated", author: "Тара Вестовер", pages: 352, currentPage: 352, status: "finished", rating: 3 }
];

// Доповнює записи з попередніх практикумів полем currentPage: прочитані - усі сторінки, інші - 0
function normalizeBook(book) {
    if (typeof book.currentPage === 'number') {
        return book;
    }
    return { ...book, currentPage: book.status === 'finished' ? book.pages : 0 };
}

// Повертає копію книги з новим статусом і узгодженим прогресом: прочитана - усі сторінки, у планах - 0
function applyStatus(book, status) {
    let currentPage = book.currentPage;
    if (status === 'finished') {
        currentPage = book.pages;
    } else if (status === 'planned') {
        currentPage = 0;
    }
    return { ...book, status, currentPage };
}

// Визначає статус за прогресом: остання сторінка - прочитано, хоча б одна сторінка - читаю
function getStatusByProgress(book, currentPage) {
    if (currentPage === book.pages) {
        return 'finished';
    }
    if (currentPage > 0 || book.status === 'finished') {
        return 'reading';
    }
    return book.status;
}

// Записує масив книг у localStorage у вигляді JSON-рядка
function saveToLocalStorage(items) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

// Читає книги з localStorage; якщо запису ще немає - повертає стартовий набір, якщо JSON пошкоджений - порожній масив
function loadFromLocalStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : DEFAULT_BOOKS.map(book => ({ ...book }));
    } catch (error) {
        console.error('Пошкоджені дані в localStorage:', error);
        return [];
    }
}

let dbPromise = null;

// Відкриває базу BookTrackerDB; сховище books з ключем id створюється лише під час onupgradeneeded
function openDB() {
    if (!dbPromise) {
        dbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                }
            };

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
    return dbPromise;
}

// Виконує одну операцію над сховищем books у транзакції й повертає її результат після завершення транзакції
async function runTransaction(mode, operation) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const request = operation(tx.objectStore(STORE_NAME));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

// Додає нову книгу (put створює запис, якщо такого id ще немає)
function addItem(item) {
    return runTransaction('readwrite', store => store.put(item));
}

// Оновлює наявну книгу: put з тим самим id перезаписує запис без створення дубліката
function updateItem(item) {
    return runTransaction('readwrite', store => store.put(item));
}

// Повертає всі книги зі сховища
function getAllItems() {
    return runTransaction('readonly', store => store.getAll());
}

// Видаляє книгу за id
function deleteItem(id) {
    return runTransaction('readwrite', store => store.delete(id));
}

// Одноразово переносить книги з localStorage в порожнє сховище IndexedDB і ставить прапорець міграції
async function migrateFromLocalStorage() {
    if (localStorage.getItem(MIGRATION_FLAG) === 'true') {
        return;
    }

    const storedBooks = await getAllItems();
    if (storedBooks.length === 0) {
        const savedBooks = loadFromLocalStorage();
        for (const book of savedBooks) {
            await addItem(book);
        }
        console.log(`Міграція: перенесено книг з localStorage в IndexedDB - ${savedBooks.length}`);
    }

    localStorage.setItem(MIGRATION_FLAG, 'true');
}

// Основне сховище застосунку - IndexedDB
const idbStorage = {
    getAll: getAllItems,
    add: addItem,
    update: updateItem,
    remove: deleteItem
};

// Резервне сховище на localStorage: використовується, якщо IndexedDB недоступна
const localStore = {
    async getAll() {
        return loadFromLocalStorage();
    },
    async add(item) {
        saveToLocalStorage([...loadFromLocalStorage(), item]);
    },
    async update(item) {
        saveToLocalStorage(loadFromLocalStorage().map(book => (book.id === item.id ? item : book)));
    },
    async remove(id) {
        saveToLocalStorage(loadFromLocalStorage().filter(book => book.id !== id));
    }
};

let storage = idbStorage;

// Компонент однієї книги: отримує дані через props, показує прогрес читання і передає батьківському компоненту дії користувача
const BookRow = {
    props: {
        id: Number,
        title: String,
        author: String,
        pages: Number,
        currentPage: Number,
        status: String,
        rating: Number
    },
    emits: ['toggle-status', 'delete-book', 'update-progress'],
    computed: {
        statusLabel() {
            return STATUS_LABELS[this.status];
        },
        ratingStars() {
            return this.rating > 0 ? '★'.repeat(this.rating) + '☆'.repeat(5 - this.rating) : 'без оцінки';
        },
        progressPercent() {
            return this.pages > 0 ? Math.round((this.currentPage / this.pages) * 100) : 0;
        },
        progressStep() {
            return PROGRESS_STEP;
        }
    },
    template: `
        <article :class="{ unread: status !== 'finished' }" :data-pages="pages">
            <h3><a class="book-link" :href="'#/books/' + id" data-link>{{ title }}</a></h3>
            <p>автор: {{ author }}</p>
            <div class="reading-progress">
                <p class="progress-label">сторінка {{ currentPage }} із {{ pages }} ({{ progressPercent }}%)</p>
                <div class="progress-bar" role="progressbar" aria-valuemin="0" :aria-valuemax="pages"
                     :aria-valuenow="currentPage" :aria-label="'Прогрес читання: ' + title">
                    <div class="progress-bar__fill" :class="{ 'progress-bar__fill--active': status === 'reading' }"
                         :style="{ width: progressPercent + '%' }"></div>
                </div>
                <div class="progress-controls">
                    <button type="button" class="progress-button" :disabled="currentPage === 0"
                            :aria-label="'Мінус ' + progressStep + ' сторінок'"
                            @click="$emit('update-progress', id, -progressStep)">−{{ progressStep }}</button>
                    <button type="button" class="progress-button" :disabled="currentPage === pages"
                            :aria-label="'Плюс ' + progressStep + ' сторінок'"
                            @click="$emit('update-progress', id, progressStep)">+{{ progressStep }}</button>
                </div>
            </div>
            <p class="rating" :aria-label="'Оцінка: ' + rating + ' з 5'">{{ ratingStars }}</p>
            <div class="card-actions">
                <button type="button" class="status-badge" :class="status" title="Змінити статус"
                        @click="$emit('toggle-status', id)">
                    {{ statusLabel }}
                </button>
                <button type="button" class="delete-button" @click="$emit('delete-book', id)">
                    Видалити
                </button>
            </div>
        </article>`
};

// Vue-застосунок «Мої книги»: дані читаються з IndexedDB, а сторінку, яку треба показати, задає роутер через showView()
const booksApp = Vue.createApp({
    components: { BookRow },
    data() {
        return {
            books: [],
            view: { name: '', params: {} },
            statusLabels: STATUS_LABELS,
            isLoading: true,
            storageError: '',
            animationsPaused: false
        };
    },
    computed: {
        visibleBooks() {
            if (this.view.name !== 'status') {
                return this.books;
            }
            return this.books.filter(book => book.status === this.view.params.status);
        },
        currentBook() {
            if (this.view.name !== 'book') {
                return null;
            }
            return this.books.find(book => book.id === this.view.params.id) || null;
        },
        isNotFound() {
            return this.view.name === 'not-found' || (this.view.name === 'book' && !this.isLoading && !this.currentBook);
        },
        pageTitle() {
            return this.view.name === 'status' ? `Мої книги: ${STATUS_LABELS[this.view.params.status]}` : 'Мої книги';
        },
        readCount() {
            return this.books.filter(book => book.status === 'finished').length;
        },
        readingCount() {
            return this.books.filter(book => book.status === 'reading').length;
        },
        plannedCount() {
            return this.books.filter(book => book.status === 'planned').length;
        }
    },
    async mounted() {
        try {
            await openDB();
            await migrateFromLocalStorage();
        } catch (error) {
            console.error('IndexedDB недоступна:', error);
            this.storageError = 'Не вдалося відкрити базу даних IndexedDB (наприклад, у режимі приватного перегляду). Зміни зберігатимуться лише в localStorage цього браузера.';
            storage = localStore;
        }

        await this.refresh();
        this.isLoading = false;

        calculateReadPages(this.books);
        classifyBooks(this.books);
        logReadingPace(this.books);
    },
    methods: {
        async refresh() {
            const storedBooks = await storage.getAll();
            this.books = storedBooks.map(normalizeBook);
        },
        async persist(operation) {
            try {
                await operation();
                await this.refresh();
            } catch (error) {
                console.error('Помилка роботи зі сховищем:', error);
                this.storageError = 'Не вдалося зберегти зміни. Спробуйте ще раз.';
            }
        },
        addBook(newBook) {
            const book = applyStatus({ id: Date.now(), ...newBook, currentPage: 0 }, newBook.status);
            return this.persist(() => storage.add(book));
        },
        toggleStatus(id) {
            const book = this.books.find(item => item.id === id);
            const updatedBook = applyStatus(book, NEXT_STATUS[book.status]);
            return this.persist(() => storage.update(updatedBook));
        },
        updateProgress(id, delta) {
            const book = this.books.find(item => item.id === id);
            const currentPage = Math.min(book.pages, Math.max(0, book.currentPage + delta));
            const updatedBook = { ...book, currentPage, status: getStatusByProgress(book, currentPage) };
            return this.persist(() => storage.update(updatedBook));
        },
        async removeBook(id) {
            await this.persist(() => storage.remove(id));
            if (this.view.name === 'book') {
                navigate('/');
            }
        },
        showView(name, params = {}) {
            this.view = { name, params };
        }
    },
    template: `
        <p class="error-message" v-if="storageError" role="alert">{{ storageError }}</p>
        <p class="loading" v-if="isLoading">Завантаження книг…</p>

        <section v-if="isNotFound" class="not-found">
            <h2>Сторінку не знайдено</h2>
            <p>За адресою «{{ view.params.path || '/books/' + view.params.id }}» у застосунку нічого немає.</p>
            <a href="#/" data-link>Повернутися на головну</a>
        </section>

        <template v-else-if="view.name === 'book'">
            <h2>Картка книги</h2>
            <p><a class="back-link" href="#/" data-link>← До списку книг</a></p>
            <div class="book-detail" v-if="currentBook">
                <BookRow
                    :id="currentBook.id"
                    :title="currentBook.title"
                    :author="currentBook.author"
                    :pages="currentBook.pages"
                    :current-page="currentBook.currentPage"
                    :status="currentBook.status"
                    :rating="currentBook.rating"
                    @toggle-status="toggleStatus"
                    @delete-book="removeBook"
                    @update-progress="updateProgress"
                />
            </div>
        </template>

        <template v-else-if="view.name === 'home' || view.name === 'status'">
            <h2>{{ pageTitle }}</h2>
            <div class="books-toolbar">
                <nav class="status-tabs" aria-label="Фільтр за статусом">
                    <a href="#/" data-link :class="{ active: view.name === 'home' }"
                       :aria-current="view.name === 'home' ? 'page' : null">Усі книги</a>
                    <a v-for="(label, status) in statusLabels" :key="status" :href="'#/status/' + status" data-link
                       :class="{ active: view.params.status === status }"
                       :aria-current="view.params.status === status ? 'page' : null">{{ label }}</a>
                </nav>
                <button type="button" class="animation-toggle" :aria-pressed="animationsPaused"
                        @click="animationsPaused = !animationsPaused">
                    {{ animationsPaused ? 'Запустити анімацію' : 'Зупинити анімацію' }}
                </button>
            </div>
            <div class="cards" id="books-list" :class="{ 'animations-paused': animationsPaused }">
                <BookRow
                    v-for="book in visibleBooks"
                    :key="book.id"
                    :id="book.id"
                    :title="book.title"
                    :author="book.author"
                    :pages="book.pages"
                    :current-page="book.currentPage"
                    :status="book.status"
                    :rating="book.rating"
                    @toggle-status="toggleStatus"
                    @delete-book="removeBook"
                    @update-progress="updateProgress"
                />
            </div>
            <p class="empty-message" v-if="!isLoading && visibleBooks.length === 0">Книг із таким статусом немає</p>
        </template>
        <Teleport to="#reading-stats">
            <p>Всього книг: {{ books.length }}</p>
            <p>Прочитано: {{ readCount }}</p>
            <p>Читаю: {{ readingCount }}</p>
            <p>В планах: {{ plannedCount }}</p>
        </Teleport>`
}).mount('#app');

// Таблиця маршрутів SPA (hash-роутинг): шлях після # у адресі → view-функція, що показує «сторінку» в контейнері #app
const routes = [
    { path: '/', view: renderHome },
    { path: '/books/:id', view: renderBookDetail },
    { path: '/status/:status', view: renderStatusPage }
];

// Зіставляє шлях з патернами маршрутів по сегментах і витягує параметри на кшталт :id; null - маршрут не знайдено
function matchRoute(path) {
    const pathParts = path.split('/').filter(Boolean);

    for (const route of routes) {
        const routeParts = route.path.split('/').filter(Boolean);
        if (routeParts.length !== pathParts.length) {
            continue;
        }

        const params = {};
        const isMatch = routeParts.every((part, i) => {
            if (part.startsWith(':')) {
                params[part.slice(1)] = decodeURIComponent(pathParts[i]);
                return true;
            }
            return part === pathParts[i];
        });

        if (isMatch) {
            return { view: route.view, params };
        }
    }
    return null;
}

// «/» - повний список книг
function renderHome() {
    booksApp.showView('home');
}

// «/books/:id» - картка однієї книги; параметр :id - ключ запису в IndexedDB
function renderBookDetail(params) {
    booksApp.showView('book', { id: Number(params.id) });
}

// «/status/:status» - книги з одним статусом; невідомий статус веде на сторінку «Не знайдено»
function renderStatusPage(params, path) {
    if (!STATUS_LABELS[params.status]) {
        renderNotFound(params, path);
        return;
    }
    booksApp.showView('status', { status: params.status });
}

// Сторінка «Не знайдено» для шляху, якому не відповідає жоден маршрут
function renderNotFound(params, path) {
    booksApp.showView('not-found', { path });
}

let hasRendered = false;

// Визначає поточний шлях з location.hash, знаходить маршрут і викликає його view-функцію
function render() {
    const isRoute = location.hash === '' || location.hash.startsWith('#/');
    if (!isRoute && hasRendered) {
        return;
    }

    const path = isRoute ? location.hash.slice(1) || '/' : '/';
    const match = matchRoute(path);

    if (match) {
        match.view(match.params, path);
    } else {
        renderNotFound({}, path);
    }

    if (hasRendered) {
        document.querySelector('#myBooks').scrollIntoView();
    }
    hasRendered = true;
}

// Клієнтська навігація: зміна хеша додає запис в історію браузера і викликає подію hashchange
function navigate(path) {
    location.hash = path;
}

window.addEventListener('hashchange', render);
window.addEventListener('DOMContentLoaded', render);

// Перехоплення кліків по внутрішніх посиланнях з атрибутом data-link замість звичайного переходу
document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-link]');
    if (!link) {
        return;
    }
    event.preventDefault();
    navigate(link.getAttribute('href').slice(1));
});

// Список «Мої книги» тепер рендерить Vue-компонент BookRow, функція лишилась для каталогу книг з локального сервера
function renderBooks(booksArray, container) {
    container.replaceChildren();

    booksArray.forEach(book => {
        const articleElement = document.createElement('article');

        const titleElement = document.createElement('h3');
        titleElement.textContent = book.title;

        const authorElement = document.createElement('p');
        authorElement.textContent = `автор: ${book.author}`;

        articleElement.append(titleElement, authorElement);

        if (book.year) {
            const yearElement = document.createElement('p');
            yearElement.textContent = `рік видання: ${book.year}`;
            articleElement.append(yearElement);
        }

        if (book.pages) {
            const pagesElement = document.createElement('p');
            pagesElement.textContent = `сторінок: ${book.pages}`;
            articleElement.dataset.pages = book.pages;
            articleElement.append(pagesElement);
        }

        if (book.status) {
            const statusElement = document.createElement('p');
            statusElement.textContent = `статус: ${STATUS_LABELS[book.status]}`;
            articleElement.append(statusElement);
        }

        container.append(articleElement);
    });
}

// Підраховує загальну суму сторінок лише для тих книг, які вже прочитані (status === 'finished')
function calculateReadPages(booksArray) {
    let totalReadPages = 0;

    for (let i = 0; i < booksArray.length; i++) {
        if (booksArray[i].status === 'finished') {
            totalReadPages += booksArray[i].pages;
        }
    }
    console.log(`Всього прочитано сторінок: ${totalReadPages}`);
}

// Перебирає масив книг та виводить статус прочитання для кожної, позначаючи непрочитані
function classifyBooks(booksArray) {
    console.log("--- Статус прочитання книг ---");

    for (const book of booksArray) {
        const statusLabel = book.status === 'finished' ? 'Прочитано' : 'Ще не прочитано';

        console.log(`Книга "${book.title}" — ${statusLabel}`);
    }
}

// Розраховує необхідну кількість сторінок для читання на день, округлюючи до цілого
function pagesPerDay(pages, days) {
    return Math.round(pages / days);
}

// Виводить темп читання для першої книги списку
function logReadingPace(booksArray) {
    if (booksArray.length === 0) {
        return;
    }

    const targetDays = 14;
    const result = pagesPerDay(booksArray[0].pages, targetDays);

    console.log(`--- Розрахунок темпу читання ---`);
    console.log(`Щоб прочитати "${booksArray[0].title}" за ${targetDays} днів, треба читати ${result} сторінок на день.`);
}

const form = document.querySelector('#book-form');

const titleInput = document.querySelector('#book-title');
const authorInput = document.querySelector('#book-author');
const pagesInput = document.querySelector('#book-pages');
const statusInput = document.querySelector('#book-status');
const ratingInput = document.querySelector('#book-rating');
const authorError = document.querySelector('#author-error');

// Обробник надсилання форми: передає нову книгу у Vue-застосунок, який зберігає її в IndexedDB
form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    const author = authorInput.value.trim();
    const pages = Number(pagesInput.value);
    const status = statusInput.value;
    const rating = Number(ratingInput.value);

    const newBook = { title, author, pages, status, rating };
    await booksApp.addBook(newBook);
    console.log('Додано книгу:', newBook);
    form.reset();
    authorError.textContent = '';
});

// Додаткова валідація поля «Автор»: забороняє цифри та показує власне повідомлення
authorInput.addEventListener('input', () => {
    const message = authorInput.validity.patternMismatch
        ? 'Ім’я автора не повинно містити цифр'
        : '';

    authorInput.setCustomValidity(message);
    authorError.textContent = message;
});

const searchResults = document.querySelector('#search-results');
const loadingElement = document.querySelector('#loading');
const searchError = document.querySelector('#search-error');
const searchSummary = document.querySelector('#search-summary');
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-query');
const searchButton = document.querySelector('#search-button');
const reloadButton = document.querySelector('#reload-button');

// Виводить підсумок пошуку з виділеним запитом; запит користувача вставляється лише як текст через textContent (захист від XSS)
function showSearchSummary(query, count) {
    const queryElement = document.createElement('strong');
    queryElement.textContent = `«${query}»`;
    searchSummary.replaceChildren(`Знайдено книг: ${count} за запитом `, queryElement);
}
// Помилка HTTP-відповіді з кодом статусу: відрізняє відповідь сервера з помилкою від збою мережі й таймауту
class HttpError extends Error {
    constructor(status) {
        super(`Сервер відповів кодом ${status}`);
        this.name = 'HttpError';
        this.status = status;
    }
}

// GET-запит з таймаутом: через REQUEST_TIMEOUT_MS AbortController скасовує fetch (і читання тіла відповіді)
async function fetchJson(url) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
            throw new HttpError(response.status);
        }
        return await response.json();
    } finally {
        clearTimeout(timeoutId);
    }
}

// Повертає повідомлення для користувача за типом помилки: таймаут, помилка сервера, відсутність мережі
function getErrorMessage(error) {
    if (error.name === 'AbortError') {
        return `Сервер не відповів за ${REQUEST_TIMEOUT_MS / 1000} с. Спробуйте ще раз пізніше.`;
    }
    if (error instanceof HttpError) {
        return `Помилка на сервері (код ${error.status}). Спробуйте ще раз пізніше.`;
    }
    if (error instanceof TypeError) {
        return 'Немає з’єднання з сервером. Перевірте підключення до мережі та чи запущено сервер.';
    }
    return 'Сервер повернув некоректні дані. Спробуйте ще раз пізніше.';
}

// Запит до власного сервера (GET /api/books?q=...) і виведення знайдених книг; обробка помилок та сама, що в практикумі 9
// Запит до власного сервера (GET /api/books?q=...) з таймаутом і виведення знайдених книг;
// повідомлення про помилку залежить від її типу
async function loadData(query) {
    const url = `${API_URL}?q=${encodeURIComponent(query)}`;
    loadingElement.hidden = false;
    searchError.textContent = '';
    searchSummary.textContent = '';
    searchButton.disabled = true;
    reloadButton.disabled = true;

    try {
        const data = await fetchJson(url);
        console.log(data);

        showSearchSummary(query, data.length);

        if (data.length === 0) {
            searchResults.replaceChildren();
            searchError.textContent = 'За запитом нічого не знайдено';
            return;
        }

        renderBooks(data, searchResults);
    } catch (error) {
        searchResults.replaceChildren();
        searchError.textContent = getErrorMessage(error);
        console.error('Помилка запиту до сервера:', error);
    } finally {
        loadingElement.hidden = true;
        searchButton.disabled = false;
        reloadButton.disabled = false;
    }
}


let lastQuery = searchInput.value.trim();

// Пошук за новою назвою з форми
searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    lastQuery = searchInput.value.trim();
    loadData(lastQuery);
});

// Повторний запит з останньою назвою, наприклад після помилки мережі
reloadButton.addEventListener('click', () => {
    loadData(lastQuery);
});

loadData(lastQuery);
