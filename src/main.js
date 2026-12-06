const fetch = window.__TAURI__?.http?.fetch || window.fetch;
const API_URL = "https://vyazan-city.serveousercontent.com/";

// Элементы интерфейса
const statusEl = document.getElementById("server-status");
const updatedEl = document.getElementById("last-updated");
const navItems = document.querySelectorAll(".nav-item");
const tabSections = document.querySelectorAll(".tab-section");
const refreshBtn = document.getElementById("refresh-btn");
const logoHome = document.getElementById("logo-home");

// Элементы игры и новостей
const gameBanner = document.getElementById("future-game-banner");
const gameDateText = document.getElementById("game-date-text");
const gameTimeText = document.getElementById("game-time-text");
const newsEmptyMsg = document.getElementById("news-empty-msg");
const newsMsgTitle = document.getElementById("news-msg-title");
const newsMsgText = document.getElementById("news-msg-text");
const newsContainer = document.getElementById("news-list-container");
const cardTemplate = document.getElementById("news-card-template");

// Дополнительная клиентская очистка HTML (включая расширенный Markdown) перед рендером
function sanitizeNewsHtml(rawHtml) {
  if (!rawHtml) return "";

  const temp = document.createElement("div");
  temp.innerHTML = rawHtml;

  // Удаляем потенциально опасные теги
  temp
    .querySelectorAll("script, iframe, object, embed, form, style")
    .forEach((el) => el.remove());

  // Проверяем все элементы и атрибуты
  temp.querySelectorAll("*").forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      if (attr.name.toLowerCase().startsWith("on")) {
        el.removeAttribute(attr.name);
      }
    });

    if (el.tagName === "A") {
      const href = el.getAttribute("href") || "";
      if (!/^(https?:\/\/|mailto:|\/)/i.test(href)) {
        el.removeAttribute("href");
      } else {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
    }

    if (el.tagName === "IMG") {
      const src = el.getAttribute("src") || "";
      if (!/^https?:\/\//i.test(src)) {
        el.remove();
      } else {
        el.setAttribute("loading", "lazy");
      }
    }

    if (el.tagName === "INPUT") {
      if (el.getAttribute("type") !== "checkbox") {
        el.remove();
      } else {
        el.setAttribute("disabled", "true");
      }
    }
  });

  return temp.innerHTML;
}

// Переключение вкладок через display: none / block
function switchTab(tabName) {
  navItems.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });

  tabSections.forEach((section) => {
    section.style.display = section.id === `tab-${tabName}` ? "block" : "none";
  });
}

// Загрузка данных с сервера
async function loadServerData() {
  statusEl.textContent = "Синхронизация с сервером...";

  try {
    const response = await fetch(API_URL + "/api/data", {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "CITY-App/1.0",
        "ngrok-skip-browser-warning": "true",
        "Bypass-Tunnel-Reminder": "true",
      },
    });

    const rawText = await response.text();
    if (rawText.trim().startsWith("<")) {
      throw new Error("Вернулся HTML: " + rawText.slice(0, 150));
    }

    const data = JSON.parse(rawText);

    // Обновляем статус сверху
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    statusEl.innerHTML = '<span class="online-dot"></span>Сервер CITY онлайн';
    updatedEl.textContent = `Обновлено в ${now}`;

    // 1. Управляем баннером игры (display: flex или display: none)
    if (data["future-game"] === true) {
      gameDateText.textContent = `${data["game-date"] || "Дата уточняется"}`;
      gameTimeText.textContent = `${data["game-time"] || "Время уточняется"}`;
      gameBanner.style.display = "flex";
    } else {
      gameBanner.style.display = "none";
    }

    // 2. Управляем списком новостей
    newsContainer.innerHTML = "";
    const newsList = data["news-list"];

    if (data.news === false) {
      newsMsgTitle.textContent = "Лента новостей отключена";
      newsMsgText.textContent =
        "Администрация временно скрыла публикацию новостей.";
      newsEmptyMsg.style.display = "block";
    } else if (!Array.isArray(newsList) || newsList.length === 0) {
      newsMsgTitle.textContent = "Новостей пока нет";
      newsMsgText.textContent =
        "Следите за обновлениями — скоро здесь появятся свежие события.";
      newsEmptyMsg.style.display = "block";
    } else {
      newsEmptyMsg.style.display = "none";

      newsList.forEach((item) => {
        const clone = cardTemplate.content.cloneNode(true);
        clone.querySelector(".tpl-title").textContent =
          item.title || "Новость города";

        // Вставляем отформатированный HTML со ссылками и Markdown-элементами
        const textEl = clone.querySelector(".tpl-text");
        textEl.innerHTML = sanitizeNewsHtml(item.text || "");

        // Отображаем прикреплённую картинку как плавно движущуюся мини-ленту
        const imageBox = clone.querySelector(".tpl-image-box");
        const tickerTrack = clone.querySelector(".tpl-ticker-track");

        if (item.image && imageBox && tickerTrack) {
          const images = Array.isArray(item.image) ? item.image : [item.image];
          const fullUrls = images.map((src) =>
            src.startsWith("http")
              ? src
              : `${API_URL}${src.startsWith("/") ? "" : "/"}${src}`,
          );

          // Дублируем набор фото, чтобы лента заполняла ширину и крутилась бесшовно
          const repeatCount = fullUrls.length === 1 ? 6 : 2;
          const trackItems = [];
          for (let i = 0; i < repeatCount; i++) {
            trackItems.push(...fullUrls);
          }

          trackItems.forEach((url) => {
            const img = document.createElement("img");
            img.src = url;
            img.alt = item.title || "Фото новости";
            img.loading = "lazy";
            img.onerror = () => {
              imageBox.style.display = "none";
            };
            tickerTrack.appendChild(img);
          });

          imageBox.style.display = "block";
        }

        const dateEl = clone.querySelector(".tpl-date");
        if (item.date) {
          dateEl.textContent = `${item.date}`;
        } else {
          dateEl.style.display = "none";
        }

        const idEl = clone.querySelector(".tpl-id");
        if (item.id !== undefined) {
          idEl.textContent = `#${item.id}`;
        } else {
          idEl.style.display = "none";
        }

        newsContainer.appendChild(clone);
      });
    }
  } catch (error) {
    statusEl.textContent = "Ошибка получения данных";
    gameBanner.style.display = "none";
    newsContainer.innerHTML = "";
    newsMsgTitle.textContent = "Ошибка подключения";
    newsMsgText.textContent = error.message;
    newsEmptyMsg.style.display = "block";
  }
}

// Открытие внешних ссылок в системном браузере для Tauri
document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link) return;

  const href = link.getAttribute("href");
  if (
    href &&
    (href.startsWith("http://") ||
      href.startsWith("https://") ||
      href.startsWith("mailto:"))
  ) {
    const openExternal =
      window.__TAURI__?.shell?.open || window.__TAURI__?.opener?.openUrl;
    if (openExternal) {
      event.preventDefault();
      openExternal(href);
    }
  }
});

// События кнопок
navItems.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

logoHome.addEventListener("click", () => switchTab("news"));
refreshBtn.addEventListener("click", loadServerData);
window.addEventListener("DOMContentLoaded", loadServerData);
setInterval(loadServerData, 30000);
