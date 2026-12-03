/* Theme switching */
const root = document.documentElement;
const themeButton = document.querySelector('.theme-toggle');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function applyTheme(theme) {
    root.dataset.theme = theme;
    const light = theme === 'light';
    themeButton.setAttribute('aria-pressed', String(light));
    themeButton.setAttribute('aria-label', light ? 'ダークモードに切り替える' : 'ライトモードに切り替える');
    try {
        localStorage.setItem('my-universe-theme', theme);
    } catch (error) {
        // Storage may be unavailable in some browser settings.
    }
}

let savedTheme = null;
try {
    savedTheme = localStorage.getItem('my-universe-theme');
} catch (error) {
    // Use the default if storage is unavailable.
}
applyTheme(savedTheme === 'light' ? 'light' : 'dark');

let switchingTheme = false;
themeButton.addEventListener('click', async () => {
    if (switchingTheme) return;
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';

    // Older browsers use the CSS color transitions instead.
    if (!document.startViewTransition || reducedMotion.matches) {
        applyTheme(next);
        return;
    }

    switchingTheme = true;
    const rect = themeButton.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => applyTheme(next));

    try {
        await transition.ready;
        root.animate({
            clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${radius}px at ${x}px ${y}px)`
            ]
        }, {
            duration: 650,
            easing: 'cubic-bezier(.2,.7,.2,1)',
            pseudoElement: '::view-transition-new(root)'
        });
        await transition.finished;
    } catch (error) {
        applyTheme(next);
    } finally {
        switchingTheme = false;
    }
});

/* Independent carousels: add cards in HTML, no JS changes needed. */
function setupCarousel(carousel) {
    const track = carousel.querySelector('.carousel-track');
    const cards = Array.from(track.children);
    const previous = carousel.querySelector('.carousel-prev');
    const next = carousel.querySelector('.carousel-next');
    const count = carousel.querySelector('.carousel-count');
    if (!cards.length) {
        previous.disabled = true;
        next.disabled = true;
        return;
    }

    let active = 0;
    let target = null;
    let scrollTimer;

    function mark(index) {
        active = index;
        cards.forEach((card, i) => {
            card.classList.toggle('is-active', i === index);
            if (i === index) card.setAttribute('aria-current', 'true');
            else card.removeAttribute('aria-current');
        });
        count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
        previous.disabled = cards.length < 2 || index === 0;
        next.disabled = cards.length < 2 || index === cards.length - 1;
    }

    function center(index, smooth = true) {
        index = Math.max(0, Math.min(cards.length - 1, index));
        target = index;
        mark(index);
        const trackRect = track.getBoundingClientRect();
        const cardRect = cards[index].getBoundingClientRect();
        const delta = cardRect.left + cardRect.width / 2 - trackRect.left - track.clientWidth / 2;
        track.scrollTo({
            left: track.scrollLeft + delta,
            behavior: smooth && !reducedMotion.matches ? 'smooth' : 'instant'
        });
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(sync, 250);
    }

    function sync() {
        target = null;
        const middle = track.getBoundingClientRect().left + track.clientWidth / 2;
        let closest = 0;
        let distance = Infinity;
        cards.forEach((card, i) => {
            const rect = card.getBoundingClientRect();
            const d = Math.abs(rect.left + rect.width / 2 - middle);
            if (d < distance) {
                closest = i;
                distance = d;
            }
        });
        mark(closest);
    }

    previous.addEventListener('click', () => center(active - 1));
    next.addEventListener('click', () => center(active + 1));
    track.addEventListener('scroll', () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(sync, 150);
    }, { passive: true });
    track.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        center(active + (event.key === 'ArrowRight' ? 1 : -1));
    });
    cards.forEach((card, i) => {
        card.addEventListener('click', event => {
            if (i !== active) {
                event.preventDefault();
                center(i);
            }
        });
    });
    new ResizeObserver(() => center(active, false)).observe(track);
    mark(0);
    center(0, false);
}

document.querySelectorAll('.carousel').forEach(setupCarousel);
