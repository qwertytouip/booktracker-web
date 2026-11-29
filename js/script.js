// Обрано Vue 3: глобальна CDN-збірка працює без Babel і збірки, шаблони пишуться звичайним HTML, а стан змінюється простим присвоюванням
console.log('script.js підключено');
const API_URL = 'https://openlibrary.org/search.json';

// Компонент однієї книги: отримує дані через props і повідомляє батьківському компоненту про клік по статусу
const BookRow = {
    props: {
        id: Number,
        title: String,
        author: String,
        pages: Number,
        status: String
    },
    emits: ['toggle-status'],
    computed: {
        statusLabel() {
            return this.status === 'finished' ? 'Прочитано' : 'Читаю';
        }
    },
    template: `
        <article :class="{ unread: status === 'reading' }" :data-pages="pages">
            <h3>{{ title }}</h3>
            <p>автор: {{ author }}</p>
            <p>сторінок: {{ pages }}</p>
            <button type="button" class="status-badge" :class="status" title="Змінити статус"
                    @click="$emit('toggle-status', id)">
                {{ statusLabel }}
            </button>
        </article>`
};

// Vue-застосунок списку «Мої книги»: реактивний масив книг і статистика через computed
const booksApp = Vue.createApp({
    components: { BookRow },
    data() {
        return {
            books: [
                { id: 1, title: "C# in Depth", author: "Джон Скіт", pages: 528, status: "finished" },
                { id: 2, title: "Python Crash Course", author: "Ерік Матез", pages: 544, status: "reading" },
                { id: 3, title: "Dune", author: "Френк Герберт", pages: 896, status: "reading" },
                { id: 4, title: "The Martian", author: "Енді Вір", pages: 369, status: "finished" },
                { id: 5, title: "1984", author: "Джордж Орвелл", pages: 328, status: "reading" },
                { id: 6, title: "A Game of Thrones", author: "Джордж Р. Р. Мартін", pages: 835, status: "finished" },
                { id: 7, title: "American Gods", author: "Ніл Ґейман", pages: 632, status: "reading" },
                { id: 8, title: "The Shining", author: "Стівен Кінг", pages: 659, status: "reading" },
                { id: 9, title: "Atomic Habits", author: "Джеймс Клір", pages: 320, status: "finished" },
                { id: 10, title: "Educated", author: "Тара Вестовер", pages: 352, status: "finished" }
            ]
        };
    },
    computed: {
        readCount() {
            return this.books.filter(book => book.status === 'finished').length;
        },
        readingCount() {
            return this.books.length - this.readCount;
        }
    },
    methods: {
        toggleStatus(id) {
            const book = this.books.find(item => item.id === id);
            book.status = book.status === 'finished' ? 'reading' : 'finished';
        },
        addBook(newBook) {
            this.books.push({ id: Date.now(), ...newBook });
        }
    },
    template: `
        <BookRow
            v-for="book in books"
            :key="book.id"
            :id="book.id"
            :title="book.title"
            :author="book.author"
            :pages="book.pages"
            :status="book.status"
            @toggle-status="toggleStatus"
        />
        <Teleport to="#reading-stats">
            <p>Всього книг: {{ books.length }}</p>
            <p>Прочитано: {{ readCount }}</p>
            <p>Читаю: {{ readingCount }}</p>
        </Teleport>`
}).mount('#books-list');

// Список «Мої книги» тепер рендерить Vue-компонент BookRow, функція лишилась лише для результатів пошуку Open Library
function renderBooks(booksArray, container) {
    container.innerHTML = '';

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

calculateReadPages(booksApp.books);

// Перебирає масив книг та виводить статус прочитання для кожної, позначаючи непрочитані
function classifyBooks(booksArray) {
    console.log("--- Статус прочитання книг ---");

    for (const book of booksArray) {
        const statusLabel = book.status === 'reading' ? 'Ще не прочитано' : 'Прочитано';

        console.log(`Книга "${book.title}" — ${statusLabel}`);
    }
}

classifyBooks(booksApp.books);

// Розраховує необхідну кількість сторінок для читання на день, округлюючи до цілого
const pagesPerDay = (pages, days) => Math.round(pages / days);

const targetDays = 14;
const result = pagesPerDay(booksApp.books[0].pages, targetDays);

console.log(`--- Розрахунок темпу читання ---`);
console.log(`Щоб прочитати "${booksApp.books[0].title}" за ${targetDays} днів, треба читати ${result} сторінок на день.`);

const form = document.querySelector('#book-form');

const titleInput = document.querySelector('#book-title');
const authorInput = document.querySelector('#book-author');
const pagesInput = document.querySelector('#book-pages');
const statusInput = document.querySelector('#book-status');
const authorError = document.querySelector('#author-error');

// Обробник надсилання форми: передає нову книгу в реактивний стан Vue, список і статистика оновлюються самі
form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    const author = authorInput.value.trim();
    const pages = Number(pagesInput.value);
    const status = statusInput.value;

    const newBook = { title, author, pages, status };
    booksApp.addBook(newBook);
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
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-query');
const searchButton = document.querySelector('#search-button');
const reloadButton = document.querySelector('#reload-button');

// Запит до Open Library Search API (https://openlibrary.org/dev/docs/api/search) і виведення знайдених книг
async function loadData(query) {
    const url = `${API_URL}?q=${encodeURIComponent(query)}&fields=title,author_name,first_publish_year,number_of_pages_median&limit=10`;
    loadingElement.hidden = false;
    searchError.textContent = '';
    searchButton.disabled = true;
    reloadButton.disabled = true;

    try {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Сервер відповів кодом ${response.status}`);
        }

        const data = await response.json();
        console.log(data);

        if (data.docs.length === 0) {
            searchResults.innerHTML = '';
            searchError.textContent = 'За запитом нічого не знайдено';
            return;
        }

        const foundBooks = data.docs.map(doc => ({
            title: doc.title,
            author: doc.author_name ? doc.author_name.join(', ') : 'невідомий',
            year: doc.first_publish_year,
            pages: doc.number_of_pages_median
        }));

        renderBooks(foundBooks, searchResults);

    } catch (error) {
        searchResults.innerHTML = '';
        searchError.textContent = 'Не вдалося завантажити книги з Open Library. Перевірте з’єднання та спробуйте ще раз.';
        console.error('Помилка запиту до Open Library:', error);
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

