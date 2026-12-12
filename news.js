
/* ========================================
   更新情報データ

   新しい更新情報はここに追加する
======================================== */

const newsData = [

    {
        date: "2026.12.05",
        category: "GAME",
        title: "ゲーム”HTTP PANIC!”の修正を行いました。",
        link: "#works"
    },

    {
        date: "2026.12.04",
        category: "SITE",
        title: "NEWS欄を追加しました。",
        link: "#news"
    },

    {
        date: "2026.12.04",
        category: "GAME",
        title: "ゲーム”HTTP PANIC!”を公開しました。",
        link: "#works"
    },

    {
        date: "2026.12.03",
        category: "PHOTO",
        title: "鉄道写真を追加しました。",
        link: "#railway"
    },

    {
        date: "2026.12.03",
        category: "OSHI",
        title: "推し紹介ページを更新しました。",
        link: "favorites/oshi.html"
    },

    {
        date: "2026.12.03",
        category: "SITE",
        title: "個人Webサイトを公開しました。",
        link: "#home"
    }

];


/* ========================================
   NEWSの表示処理
======================================== */

(() => {

    const newsList =
        document.getElementById("news-list");

    const moreButton =
        document.getElementById("news-more");

    if (!newsList || !moreButton) {
        return;
    }

    const defaultCount = 5;

    let expanded = false;


    /* 日付の新しい順に並べる */

    const sortedNews = [...newsData].sort((a, b) => {

        return b.date.localeCompare(a.date);

    });


    /* 更新情報を描画 */

    function renderNews() {

        const visibleNews = expanded
            ? sortedNews
            : sortedNews.slice(0, defaultCount);

        newsList.replaceChildren();

        visibleNews.forEach(news => {

            const item = document.createElement("a");

            item.className = "news-item";
            item.href = news.link;


            const date = document.createElement("span");

            date.className = "news-date";
            date.textContent = news.date;


            const category = document.createElement("span");

            category.className =
             "news-category news-" +
            news.category.toLowerCase();

            category.textContent = news.category;


            const title = document.createElement("span");

            title.className = "news-title";
            title.textContent = news.title;


            const arrow = document.createElement("span");

            arrow.className = "news-arrow";
            arrow.textContent = "↗";


            item.append(
                date,
                category,
                title,
                arrow
            );

            newsList.appendChild(item);

        });


        moreButton.hidden =
            sortedNews.length <= defaultCount;

        moreButton.textContent = expanded
            ? "SHOW LESS ↑"
            : "VIEW ALL UPDATES →";

        moreButton.setAttribute(
            "aria-expanded",
            String(expanded)
        );

    }


    /* 表示件数の切り替え */

    moreButton.addEventListener("click", () => {

        expanded = !expanded;

        renderNews();

    });


    renderNews();

})();
