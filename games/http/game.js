const $ = s => document.getElementById(s), codes = [[200, 'ページあり'], [404, 'ページなし'], [403, '閲覧禁止'], [301, '移転済み'], [503, '一時停止']], names = ['公開中', '閲覧禁止', '移転済み', '一時停止'], classes = ['', 'restricted', 'moved', 'down'];
let introUntil = 0, introTimer = 0;
let endlessUnlocked = false;
try {
    endlessUnlocked = localStorage.getItem('http-panic-endless-unlocked') === '1';
}
catch {
}
let mode = "normal", fever = 0, eventEnd = 0, eventType = "", eventIndex = 0, maxCombo = 0, sound = false, ac = null, heat = 0, cooling = false, miss = 0;
let files = {}, q = [], score = 0, hp = 5, combo = 0, level = 0, elapsed = 0, last = 0, next = 0, running = false, paused = false, raf, correct = 0, best = 0, noticeUntil = 0;
try {
    best = +localStorage.getItem('http-panic-v3') || 0;
}
catch {
}
;
const pick = a => a[Math.floor(Math.random() * a.length)];

// 効果音
function tone(ok) {
    if (!sound)
        return;
    try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        ac.resume();
        let o = ac.createOscillator(), g = ac.createGain();
        o.connect(g);
        g.connect(ac.destination);
        o.frequency.setValueAtTime(ok ? 550 + Math.min(combo, 12) * 45 : 150, ac.currentTime);
        g.gain.setValueAtTime(.045, ac.currentTime);
        g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .13);
        o.start();
        o.stop(ac.currentTime + .14);
    }
    catch {
    }
}
function burst(n) {
    let r = $('score').getBoundingClientRect(), d = document.createElement('div');
    d.className = 'burst';
    d.style.left = r.left + 'px';
    d.style.top = r.top + 'px';
    d.textContent = '+' + n;
    document.body.append(d);
    setTimeout(() => d.remove(), 700);
}
let verdictTimer = 0;

// 正解・不正解の演出
function verdict(ok, chosen, ans, extra = '') {
    let main = document.querySelector('main'), flash = $('judgeFlash'), badge = $('judgeBadge');
    main.classList.remove('hitGood', 'hitBad');
    flash.className = 'judgeFlash';
    badge.className = 'judgeBadge';
    void badge.offsetWidth;
    $('judgeCode').textContent = chosen;
    $('judgeText').textContent = ok ? 'CORRECT' : 'WRONG';
    $('judgeSub').textContent = ok ? extra : ('正解は ' + ans);
    flash.className = 'judgeFlash show ' + (ok ? 'good' : 'bad');
    badge.className = 'judgeBadge show ' + (ok ? 'good' : 'bad');
    main.classList.add(ok ? 'hitGood' : 'hitBad');
    clearTimeout(verdictTimer);
    verdictTimer = setTimeout(() => {
        flash.className = 'judgeFlash';
        badge.className = 'judgeBadge';
        main.classList.remove('hitGood', 'hitBad');
    }, 420);
}

// イベントのカットイン
function impact(type) {
    let data = { rush: ['WARNING / TRAFFIC SURGE', '大量アクセス！', '通信が高速で到着！ タイムアウトに注意！', '#ff829d'], change: ['SYSTEM UPDATE', '設定変更！', 'ページ一覧を確認せよ！', '#8acbff'], heat: ['EMERGENCY / OVERHEAT', 'サーバー過熱！', '中央のファンを長押し！ 50°C以下で復旧', '#ff829d'], fever: ['BONUS MODE', 'FEVER ×2', '6秒間、正解の得点が2倍！', '#ffd178'] }[type];
    let el = $('eventIntro');
    el.style.setProperty('--accent', data[3]);
    $('eventKicker').textContent = data[0];
    $('eventHeadline').textContent = data[1];
    $('eventDetail').textContent = type === 'change' && pageChange ? pageChange + ' ページ一覧を確認せよ！' : data[2];
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(introTimer);
    introUntil = performance.now() + 1400;
    introTimer = setTimeout(() => el.classList.remove('show'), 1400);
    if (sound) {
        try {
            ac = ac || new (window.AudioContext || window.webkitAudioContext)();
            ac.resume();
            [0, .12, .24].forEach((t, i) => {
                let o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t;
                o.type = type === 'fever' ? 'sine' : 'triangle';
                o.frequency.value = type === 'fever' ? [520, 660, 880][i] : [440, 330, 440][i];
                o.connect(g);
                g.connect(ac.destination);
                g.gain.setValueAtTime(.055, a);
                g.gain.exponentialRampToValueAtTime(.001, a + .16);
                o.start(a);
                o.stop(a + .17);
            });
        }
        catch {
        }
    }
}

// イベント表示・冷却状態の更新
function updateEvent() {
    let e = $('event');
    e.hidden = !eventType && fever <= elapsed;
    e.textContent = (fever > elapsed ? '⚡ FEVER ×2  ' + Math.ceil(fever - elapsed) + '秒' : '') + (eventType ? '  ' + (eventType === 'rush' ? '大量アクセス！' : eventType === 'change' ? (pageChange || 'ページ設定変更！') : 'サーバー過熱！ 長押しで冷却') : '');
    document.querySelector('main').classList.toggle('fever', fever > elapsed);
    $('repair').hidden = eventType !== 'heat';
    $('controlsPanel').classList.toggle('heatActive', eventType === 'heat');
    if (eventType === 'heat') {
        $('temp').textContent = Math.ceil(heat) + '°C';
        $('tempbar').style.width = Math.min(100, heat) + '%';
        $('heatleft').textContent = Math.max(0, eventEnd - elapsed).toFixed(1) + '秒';
    }
    else {
        cooling = false;
    }
    $('repair').classList.toggle('cooling', cooling);
    enable();
    for (let t of ['rush', 'change', 'heat'])
        document.querySelector('main').classList.toggle(t, eventType === t);
}
const extraPages = ['/blog', '/help', '/about', '/faq', '/login', '/event', '/photo', '/info', '/mail', '/game', '/map', '/docs'];
let removedPages = [], pageChange = '', pageAction = 0;
function resetPages() {
    removedPages = [];
    pageChange = '';
    pageAction = 0;
}

// エンドレス限定のページ追加・削除
function changeEndlessPages() {
    let paths = Object.keys(files), available = extraPages.filter(p => !Object.hasOwn(files, p)), action = pageAction++ % 4;
    if (paths.length < 7 && available.length && (action === 0 || action === 2 || paths.length <= 3)) {
        let p = pick(available);
        files[p] = pick([0, 1, 2, 3].slice(0, level + 1));
        removedPages = removedPages.filter(x => x !== p);
        pageChange = p + ' を追加！';
    }
    else if (paths.length > 3 && (action === 1 || paths.length >= 7 && action === 0)) {
        let p = pick(paths.filter(p => p !== '/home'));
        delete files[p];
        removedPages.push(p);
        pageChange = p + ' を削除！';
    }
    else {
        let p = pick(paths.filter(p => p !== '/home'));
        let choices = [0, 1, 2, 3].slice(0, level + 1).filter(x => x !== files[p]);
        if (choices.length) {
            files[p] = pick(choices);
            pageChange = p + ' の状態を変更！';
        }
        else {
            let a = available[0];
            if (a && paths.length < 7) {
                files[a] = 0;
                pageChange = a + ' を追加！';
            }
        }
    }
}
let settled = 0;
function eventTarget() {
    return [4, 9, 14][eventIndex] ?? (14 + (eventIndex - 2) * 5);
}

// 判定の区切りでイベントや新ルールを開始
function boundary() {
    if (!running || paused || performance.now() < introUntil)
        return false;
    let l = Math.min(3, Math.floor(elapsed / 10));
    if (l > level && !eventType) {
        unlock(level + 1);
        return true;
    }
    if (!eventType && settled >= eventTarget()) {
        trigger();
        return true;
    }
    return false;
}

// イベントの発生処理
function trigger() {
    eventType = ['rush', 'change', 'heat'][eventIndex % 3];
    eventIndex++;
    eventEnd = elapsed + (eventType === 'heat' ? 9 : 6);
    if (eventType === 'change') {
        pageChange = '';
        if (mode === 'endless' && level === 3) {
            changeEndlessPages();
        }
        else {
            let p = pick(Object.keys(files).filter(p => p !== '/home'));
            let choices = [0, 1, 2, 3].slice(0, level + 1).filter(x => x !== files[p]);
            if (choices.length)
                files[p] = pick(choices);
        }
        drawFiles();
    }
    if (eventType === 'heat') {
        heat = 96;
        cooling = false;
    }
    updateEvent();
    impact(eventType);
}

// ページ一覧の描画
function drawFiles() {
    $('files').classList.toggle('manyPages', Object.keys(files).length >= 6);
    $('files').innerHTML = Object.entries(files).map(([p, s]) => `<div class="file">${p}<span class="${classes[s]}">${names[s]}</span></div>`).join('');
}

// 返信ボタンの描画
function drawKeys() {
    $('keys').innerHTML = codes.map(([c, n], i) => `<button class="key ${i >= level + 2 ? 'locked' : ''}" data-code="${c}"><b>${c}</b>${n}<small style="display:block;color:inherit">${i + 1}</small></button>`).join('');
    enable();
}
function enable() {
    for (let b of $('keys').children)
        b.disabled = b.classList.contains('locked') || !running || paused || !q.length;
}
function draw() {
    let r = q[0];
    $('request').innerHTML = r ? `<div style="font-size:11px">GET / HTTP</div><b>${r.p}</b>` : '<b>通信待機中</b>';
    $('queueTitle').textContent = `待機中 ${Math.max(0, q.length - 1)}件 · 待機中も時間経過`;
    $('queue').innerHTML = q.slice(1).map(x => `<div class="chip"><b>${x.p}</b><div class="meter"><i></i></div><small></small></div>`).join('') || '<div class="queueEmpty">待機中の通信なし</div>';
    updateDeadlines();
    enable();
}

// 受信・返信パケットのアニメーション
function packet(code = null, ok = true, request = null) {
    let d = document.createElement('i'), incoming = code === null;
    d.className = 'dot ' + (incoming ? 'incoming' : 'outgoing' + (ok ? '' : ' wrong'));
    if (!incoming)
        d.textContent = code;
    d.setAttribute('aria-hidden', 'true');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = incoming ? (eventType === 'rush' ? 450 : 1000) : 850;
    // Keep the travel duration fixed even if an event changes mid-flight.
    d.style.animationDuration = duration + 'ms';
    if (incoming && request)
        request.inFlight = true;
    $('network').append(d);
    let done = false, timer;
    function arrive() {
        if (done)
            return;
        done = true;
        clearTimeout(timer);
        const active = d.isConnected;
        d.remove();
        if (incoming && request) {
            request.inFlight = false;
            if (active && request.pendingReply) {
                const [c, valid] = request.pendingReply;
                request.pendingReply = null;
                packet(c, valid);
            }
        }
    }
    d.addEventListener('animationend', arrive, { once: true });
    timer = setTimeout(arrive, reduced ? 0 : duration + 50);
}

// 受信完了後に返信を送る
function replyPacket(request, code, ok) {
    if (request.inFlight)
        request.pendingReply = [code, ok];
    else
        packet(code, ok);
}
function endlessDifficulty(t = elapsed) {
    return mode === 'endless' && level === 3 ? Math.min(3, Math.max(0, Math.floor((t - 30) / 30))) : 0;
}

// リクエストの判定時間
function requestTTL() {
    return Math.max(5, 8 - 0.5 * level - 0.5 * endlessDifficulty());
}

// 通信到着間隔（経過時間に応じた一次関数）
function arrivalInterval(t = elapsed) {
    if (eventType === 'rush')
        return 0.8;
    const duration = mode === 'endless' ? 120 : 60;
    const minimum = mode === 'endless' ? 1.5 : 1.65;
    const progress = Math.max(0, Math.min(1, t / duration));
    return Math.max(minimum, 3.6 - (3.6 - minimum) * progress);
}

// 新しいリクエストを生成
function spawn() {
    let p = Math.random() < .27 ? pick(mode === 'endless' && removedPages.length ? ['/nwes', '/helo', '/missing', '/sh0p', ...removedPages.filter(p => !Object.hasOwn(files, p))] : ['/nwes', '/helo', '/missing', '/sh0p']) : pick(Object.keys(files));
    let request = { p, at: elapsed, ttl: requestTTL(), inFlight: false, pendingReply: null };
    q.push(request);
    packet(null, true, request);
    draw();
}
function notice(s, bad = false) {
    $('notice').textContent = s;
    $('notice').className = 'notice feedback' + (bad ? ' bad' : '');
    noticeUntil = elapsed + 0.65;
}

// URLとページ状態から正解コードを取得
function expected(p) {
    return Object.hasOwn(files, p) ? [200, 403, 301, 503][files[p]] : 404;
}

// 返信の正誤判定と得点計算
function respond(c) {
    if (!running || paused || performance.now() < introUntil || !q.length)
        return;
    let r = q.shift(), ans = expected(r.p);
    settled++;
    replyPacket(r, c, c === ans);
    if (c === ans) {
        combo++;
        correct++;
        maxCombo = Math.max(maxCombo, combo);
        if (combo % 5 === 0) {
            fever = elapsed + 6;
            if (!eventType)
                impact('fever');
        }
        let n = (100 + Math.min(combo - 1, 10) * 15) * (fever > elapsed ? 2 : 1);
        score += n;
        tone(true);
        burst(n);
        verdict(true, c, ans, '+' + n);
        updateEvent();
        notice('✓ +' + n + (combo > 1 ? '  ／  ' + combo + ' COMBO!' : ''));
    }
    else {
        hp--;
        miss++;
        combo = 0;
        tone(false);
        verdict(false, c, ans);
        notice('× 正しい返信は ' + ans, true);
    }
    draw();
    stats();
    if (!hp)
        end();
    else
        boundary();
}

// 各リクエストの残り時間を更新
function updateDeadlines() {
    function paint(r, bar, label) {
        let left = r ? Math.max(0, r.ttl - (elapsed - r.at)) : 0, ratio = r ? left / r.ttl : 0;
        bar.style.width = (ratio * 100) + '%';
        bar.style.background = ratio <= .25 ? '#ff829d' : ratio <= .55 ? '#ffd178' : '#baff65';
        label.textContent = r ? '残り ' + left.toFixed(1) + '秒' : '—';
    }
    paint(q[0], $('deadline'), $('deadlineText'));
    Array.from($('queue').querySelectorAll('.chip')).forEach((el, i) => paint(q[i + 1], el.querySelector('i'), el.querySelector('small')));
}
let previousHP = 5, damageTimer = 0;

// 耐久値に応じた演出
function healthVisual() {
    let state = hp === 0 ? 'down' : hp <= 2 ? 'critical' : hp <= 3 ? 'warning' : 'normal';
    document.querySelector('main').dataset.health = state;
    $('healthStatus').textContent = { normal: '正常稼働', warning: '軽度障害', critical: '重大障害', down: '停止' }[state];
    if (hp < previousHP) {
        for (let id of ['hp', 'damageFX', 'damageText']) {
            let el = $(id);
            el.classList.remove('hit');
            void el.offsetWidth;
            el.classList.add('hit');
        }
        $('damageText').textContent = '−' + (previousHP - hp) + ' HP';
        clearTimeout(damageTimer);
        damageTimer = setTimeout(() => {
            for (let id of ['hp', 'damageFX', 'damageText'])
                $(id).classList.remove('hit');
        }, 800);
    }
    previousHP = hp;
}
function stats() {
    healthVisual();
    $('score').textContent = score.toLocaleString();
    $('time').textContent = Math.ceil(mode === 'normal' ? Math.max(0, 60 - elapsed) : elapsed);
    $('clock').style.width = (mode === 'normal' ? Math.max(0, 100 - elapsed / 60 * 100) : 100) + '%';
    $('hp').textContent = '♥'.repeat(hp) + '♡'.repeat(5 - hp);
    $('stage').textContent = 'STAGE 0' + (level + 1);
    updateDeadlines();
}
function unlock(l) {
    level = l;
    let p = ['', '/admin', '/old', '/shop'][l];
    files[p] = l;
    drawFiles();
    drawKeys();
    paused = true;
    enable();
    $('overlay').hidden = false;
    let [c, n] = codes[l + 1];
    const detail = {403:'ページは存在しますが、閲覧が禁止されています。404ではなく403を返します。',301:'ページは別の場所に移転しています。移転済みの表示には301を返します。',503:'ページは存在しますが、一時的に利用できません。一時停止の表示には503を返します。'};
    const colors = {403:'#ffd178',301:'#8acbff',503:'#c6a5ff'};
    $('modal').innerHTML = `<h2>NEW! ${c}</h2><div class="guideContent"><p>${detail[c]}</p><div class="guideExample">例：<b>${p}</b>　<span style="color:${colors[c]}">${n}</span><br>返信 → <span class="guideCode" style="background:${colors[c]}">${c}</span></div><p>今後はページ一覧の状態と同じ色のボタンを選びましょう。説明中は時間が止まっています。</p></div><button class="action" id="resume">了解！</button>`;
    $('resume').onclick = () => {
        paused = false;
        last = performance.now();
        $('overlay').hidden = true;
        enable();
        notice('新しい返信が解放された！');
    };
}

// ゲームループ（時間・イベント・通信の更新）
function tick(now) {
    if (!running)
        return;
    let dt = Math.min(.15, (now - last) / 1000);
    last = now;
    if (!paused && now >= introUntil) {
        elapsed += dt;
        if (mode === 'normal' && elapsed >= 60) {
            end();
            return;
        }
        if (eventType === 'heat') {
            heat = Math.min(100, Math.max(0, heat + dt * (cooling ? -25 : 4)));
            if (heat <= 50) {
                eventType = '';
                cooling = false;
                score += 200;
                burst(200);
                tone(true);
                notice('冷却成功！ +200');
            }
        }
        if (eventType && elapsed >= eventEnd) {
            if (eventType === 'heat') {
                hp--;
                miss++;
                combo = 0;
                tone(false);
                notice('冷却失敗！', true);
                if (!hp) {
                    end();
                    return;
                }
            }
            eventType = '';
            cooling = false;
        }
        updateEvent();
        let activeExpired = false;
        while (q.some(r => elapsed - r.at >= r.ttl)) {
            let i = q.findIndex(r => elapsed - r.at >= r.ttl);
            if (i === 0) {
                activeExpired = true;
                settled++;
            }
            q.splice(i, 1);
            hp--;
            miss++;
            combo = 0;
            tone(false);
            notice('TIMEOUT！', true);
            draw();
            if (!hp) {
                end();
                return;
            }
        }
        let interrupted = activeExpired && boundary();
        if (!interrupted && elapsed >= next) {
            if (!q.length && boundary()) {
                interrupted = true;
            }
            else {
                if (q.length < 5)
                    spawn();
                next = elapsed + arrivalInterval();
            }
        }
        if (!interrupted && elapsed > noticeUntil) {
            $('notice').textContent = q.length ? 'URLをページ一覧と照合！' : '次の通信を待っています…';
            $('notice').className = 'notice';
        }
        stats();
    }
    raf = requestAnimationFrame(tick);
}
let countdownTimer = 0, resultTimer = 0, resultReady = 0;

// ゲーム開始・初期化
function start() {
    clearTimeout(countdownTimer);
    clearTimeout(resultTimer);
    if (mode === 'endless' && !endlessUnlocked)
        mode = 'normal';
    cancelAnimationFrame(raf);
    $('network').querySelectorAll('.dot').forEach(d => d.remove());
    files = { '/home': 0, '/news': 0, '/shop': 0 };
    resetPages();
    q = [];
    score = correct = combo = elapsed = level = 0;
    hp = 5;
    previousHP = 5;
    clearTimeout(damageTimer);
    for (let id of ['hp', 'damageFX', 'damageText'])
        $(id).classList.remove('hit');
    fever = eventEnd = eventIndex = maxCombo = heat = miss = settled = 0;
    eventType = '';
    cooling = false;
    introUntil = 0;
    clearTimeout(introTimer);
    $('eventIntro').classList.remove('show');
    clearTimeout(verdictTimer);
    $('judgeFlash').className = 'judgeFlash';
    $('judgeBadge').className = 'judgeBadge';
    document.querySelector('main').classList.remove('hitGood', 'hitBad');
    try {
        best = +localStorage.getItem((mode === 'normal' ? 'http-panic-v16-normal' : 'http-panic-v8-endless')) || 0;
    }
    catch {
        best = 0;
    }
    updateEvent();
    $('timeLabel').textContent = mode === 'normal' ? 'TIME' : '経過秒';
    next = arrivalInterval(0);
    noticeUntil = 0;
    running = false;
    paused = true;
    drawFiles();
    drawKeys();
    draw();
    stats();
    $('overlay').hidden = false;
    let began = performance.now();
    function count() {
        let t = performance.now() - began;
        if (t >= 3500) {
            running = true;
            paused = false;
            last = performance.now();
            $('overlay').hidden = true;
            spawn();
            stats();
            notice('ページがあれば200、なければ404');
            raf = requestAnimationFrame(tick);
            return;
        }
        let label = t < 3000 ? String(3 - Math.floor(t / 1000)) : 'GO!';
        $('modal').innerHTML = '<small>READY?</small><div class="countdownNumber">' + label + '</div><p>通信処理を開始します</p>';
        countdownTimer = setTimeout(count, t < 3000 ? 1000 - t % 1000 : 3500 - t);
    }
    count();
}

// モード別のランク基準
function rankThresholds() {
    return mode === 'normal' ? [[0, 'D'], [2000, 'C'], [4000, 'B'], [6000, 'A'], [9000, 'S'], [12000, 'SS']] : [[0, 'D'], [6000, 'C'], [15000, 'B'], [30000, 'A'], [50000, 'S'], [80000, 'SS']];
}
function rankFor(n) {
    return rankThresholds().filter(([v]) => n >= v).at(-1)[1];
}
function rankNext(n) {
    let next = rankThresholds().find(([v]) => v > n);
    return next ? '次の ' + next[1] + ' ランクまで ' + (next[0] - n).toLocaleString() + ' 点' : '最高ランク達成！';
}

// リザルト共有：端末の共有機能、クリップボード、手動コピーの順に対応。
function makeResultText(cleared) {
    return [
        'HTTP PANIC! | ' + (mode === 'normal' ? '60秒モード' : 'エンドレスモード'),
        'SCORE: ' + score.toLocaleString() + ' / RANK: ' + rankFor(score),
        '正常返信: ' + correct + '件 / ミス: ' + miss + '件',
        '最大コンボ: ' + maxCombo + ' / 経過時間: ' + Math.min(mode === 'normal' ? 60 : Infinity, Math.floor(elapsed)) + '秒',
        cleared ? '60秒クリア！' : 'SERVER DOWN',
        '#HTTPPANIC'
    ].join('\n');
}
async function shareResult(text) {
    const status = $('shareStatus'), field = $('shareText');
    if (!status || !field) return;
    function message(msg) { status.hidden = false; status.textContent = msg; }
    if (navigator.share) {
        try { await navigator.share({title:'HTTP PANIC!', text}); return; }
        catch (err) { if (err.name === 'AbortError') return; }
    }
    try {
        if (!navigator.clipboard) throw new Error('clipboard unavailable');
        await navigator.clipboard.writeText(text);
        message('リザルトをコピーしました！');
    } catch {
        if (!field.isConnected) return;
        field.value = text;
        field.hidden = false;
        field.select();
        try {
            if (document.execCommand('copy')) { field.hidden = true; message('リザルトをコピーしました！'); return; }
        } catch {}
        message('下のテキストをコピーして共有してください。');
    }
}

// ゲーム終了・リザルト
function end() {
    stats();
    running = false;
    cancelAnimationFrame(raf);
    cooling = false;
    eventType = '';
    fever = 0;
    updateEvent();
    clearTimeout(introTimer);
    introUntil = 0;
    $('eventIntro').classList.remove('show');
    let cleared = mode === 'normal' && hp > 0 && elapsed >= 60, newUnlock = cleared && !endlessUnlocked;
    if (newUnlock) {
        endlessUnlocked = true;
        try {
            localStorage.setItem('http-panic-endless-unlocked', '1');
        }
        catch {
        }
    }
    best = Math.max(score, best);
    try {
        localStorage.setItem((mode === 'normal' ? 'http-panic-v16-normal' : 'http-panic-v8-endless'), best);
    }
    catch {
    }
    enable();
    $('overlay').hidden = false;
    $('modal').innerHTML = `<h2>${cleared ? '60秒クリア！' : hp ? 'TIME UP!' : 'SERVER DOWN'}</h2>${newUnlock ? '<p class="unlockNote">★ エンドレスモード解放！</p>' : ''}<p>FINAL SCORE</p><h2>${score.toLocaleString()}</h2><div class="rank">${rankFor(score)}</div><p class="rankNext">${rankNext(score)}</p><p>正常返信 ${correct} 件 ／ ミス ${miss} 件<br>最大 ${maxCombo} COMBO<br>BEST ${best.toLocaleString()}</p><button class="action" id="retry">もう一度</button><button class="action" style="margin-top:8px;background:#34415f;color:white" id="title">タイトルへ</button><button class="action shareAction" id="shareResult">リザルトを共有</button><p class="shareStatus" id="shareStatus" role="status" hidden></p><textarea class="shareText" id="shareText" readonly rows="4" hidden aria-label="共有用リザルト"></textarea>`;
    let retry = $('retry'), title = $('title'), share = $('shareResult');
    const resultText = makeResultText(cleared);
    share.onclick = () => { if (performance.now() >= resultReady) shareResult(resultText); };
    retry.disabled = title.disabled = share.disabled = true;
    resultReady = performance.now() + 500;
    retry.onclick = () => {
        if (performance.now() >= resultReady)
            start();
    };
    title.onclick = () => {
        if (performance.now() >= resultReady)
            showTitle();
    };
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
        retry.disabled = title.disabled = share.disabled = false;
    }, 500);
}

// タイトルへ戻る
function showTitle() {
    clearTimeout(countdownTimer);
    clearTimeout(resultTimer);
    running = false;
    paused = false;
    cancelAnimationFrame(raf);
    clearTimeout(introTimer);
    introUntil = 0;
    $('eventIntro').classList.remove('show');
    mode = 'normal';
    eventType = '';
    cooling = false;
    fever = 0;
    settled = 0;
    eventIndex = 0;
    elapsed = 0;
    score = 0;
    hp = 5;
    previousHP = 5;
    level = 0;
    q = [];
    files = { '/home': 0, '/news': 0, '/shop': 0 };
    resetPages();
    $('network').querySelectorAll('.dot').forEach(d => d.remove());
    clearTimeout(damageTimer);
    for (let id of ['hp', 'damageFX', 'damageText'])
        $(id).classList.remove('hit');
    $('timeLabel').textContent = 'TIME';
    drawFiles();
    drawKeys();
    draw();
    updateEvent();
    stats();
    $('notice').textContent = 'ページ一覧とURLを見比べよう';
    $('overlay').hidden = false;
    $('modal').innerHTML = `<h2>HTTP PANIC!</h2><p>あなたはWebサーバー！<br>届いたURLをページ一覧と照合し、<br>正しいコードを返してスコアを稼ごう。</p><div class="mode"><button id="normal" class="active">60秒</button><button id="endless" ${endlessUnlocked ? '' : 'disabled'}>${endlessUnlocked ? 'エンドレス' : '🔒 エンドレス'}</button></div><p class="modeNote" id="modeNote">${endlessUnlocked ? 'モードを選択してプレイ' : '60秒モードをクリアするとエンドレス解放'}</p><button class="action" id="start">プレイ開始</button><button class="action helpAction" id="help">遊び方・ルール</button>`;
    $('start').onclick = start;
    $('help').onclick = () => showGuide(0);
    $('normal').onclick = () => {
        mode = 'normal';
        $('normal').classList.add('active');
        $('endless').classList.remove('active');
    };
    $('endless').onclick = () => {
        if (!endlessUnlocked)
            return;
        mode = 'endless';
        $('endless').classList.add('active');
        $('normal').classList.remove('active');
    };
}
// タイトルから読める、ページ切り替え式の操作ガイド
const guidePages = [
    ['基本の遊び方', `<p><strong>① 受信した通信</strong>のURLを読む。</p><p><strong>② ページ一覧</strong>から同じURLを探す。</p><p><strong>③ 返信する</strong>で該当するコードを押す。</p><div class="guideExample">GET /news → 一覧に公開中の /news がある<br>返信：<span class="guideCode" style="background:#baff65">200</span></div><div class="guideExample">GET /nwes → 一覧にない（綴りに注意！）<br>返信：<span class="guideCode" style="background:#ff829d">404</span></div><p>最初は200と404だけ。新しいコードはプレイ中に説明します。</p>`],
    ['返信コード一覧', `<p><span class="guideCode" style="background:#baff65">200</span> 公開中：ページがある</p><p><span class="guideCode" style="background:#ff829d">404</span> ページなし：一覧にない</p><p><span class="guideCode" style="background:#ffd178">403</span> 閲覧禁止：アクセスできない</p><p><span class="guideCode" style="background:#8acbff">301</span> 移転済み：別の場所へ移転</p><p><span class="guideCode" style="background:#c6a5ff">503</span> 一時停止：一時的に利用不可</p><p>一覧の文字色と返信ボタンの色も対応しています。</p>`],
    ['時間・耐久値・得点', `<p><strong>TIME</strong>：60秒モードの残り時間。</p><p><strong>リクエストのゲージ</strong>：返信までの期限。待機中の通信も時間が減り、先頭から順に処理します。</p><p><strong>SERVER ♥</strong>：耐久値は5。誤答・タイムアウト・冷却失敗で1減り、0で終了。</p><p><strong>COMBO</strong>：連続正解で得点が増加。5コンボごとに6秒間のFEVER（得点2倍）が発生します。ミスでコンボは途切れます。</p>`],
    ['イベントと冷却', `<p><strong>大量アクセス</strong>：通信が次々到着。期限切れに注意。</p><p><strong>設定変更</strong>：ページの状態が変化。毎回一覧を確認しましょう。</p><p><strong>サーバー過熱</strong>：中央のファン付きボタンを長押しし、9秒以内に50°C以下へ。押していない間は温度が上がります。冷却中も返信可能ですが、パネルが一覧の一部を隠します。</p><p>成功で200点、失敗で耐久値−1。PCはSpace長押しでも冷却できます。</p>`],
    ['モードと操作', `<p><strong>60秒モード</strong>：60秒を耐久値が残った状態で完走するとクリア。</p><p><strong>エンドレス</strong>：60秒クリア後に解放。耐久値が尽きるまで続き、120秒まで難易度が上がります。ページの追加・削除も発生します。</p><p>スマホ：返信ボタンをタップ。PC：1〜5キーで返信、Spaceで冷却。</p><p>リザルトの共有ボタンでスコアやランクを共有できます。</p>`]
];
function showGuide(i) {
    const [title, body] = guidePages[i];
    $('modal').innerHTML = `<small class="guideCount">HOW TO PLAY　${i+1} / ${guidePages.length}</small><h2>${title}</h2><div class="guideContent">${body}</div><div class="guideNav"><button class="action helpAction" id="guidePrev" ${i===0?'disabled':''}>前へ</button><button class="action" id="guideNext">${i===guidePages.length-1?'完了':'次へ'}</button></div><button class="action helpAction" id="guideClose">タイトルへ戻る</button>`;
    $('guidePrev').onclick = () => showGuide(i-1);
    $('guideNext').onclick = () => i===guidePages.length-1 ? showTitle() : showGuide(i+1);
    $('guideClose').onclick = showTitle;
}
$('keys').onclick = e => {
    let b = e.target.closest('button');
    if (b)
        respond(+b.dataset.code);
};
document.addEventListener('keydown', e => {
    let i = Number(e.key) - 1;
    if (!e.repeat && i >= 0 && i < level + 2)
        respond(codes[i][0]);
});
$('sound').onclick = () => {
    sound = !sound;
    $('sound').textContent = sound ? '音 ON' : '音 OFF';
    if (sound)
        tone(true);
};

// 冷却操作
function beginCool() {
    if (!running || paused || eventType !== 'heat')
        return;
    cooling = true;
    updateEvent();
}
function stopCool() {
    cooling = false;
    updateEvent();
}
$('repair').addEventListener('pointerdown', e => {
    if (e.button !== 0)
        return;
    e.preventDefault();
    try {
        $('repair').setPointerCapture(e.pointerId);
    }
    catch {
    }
    beginCool();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    $('repair').addEventListener(type, stopCool);
document.addEventListener('keydown', e => {
    if (e.code === 'Space' && running && eventType === 'heat') {
        e.preventDefault();
        if (!e.repeat)
            beginCool();
    }
});
document.addEventListener('keyup', e => {
    if (e.code === 'Space' && cooling)
        stopCool();
});
window.addEventListener('blur', () => {
    if (cooling)
        stopCool();
});
showTitle();
// Fit the full playfield to the actual visible viewport, including mobile browser chrome.
const playfield = document.querySelector('main'), modalFitElement = $('modal');

// 画面サイズに合わせてレイアウトを調整
function fitScreen() {
    const vv = window.visualViewport, w = Math.min(document.documentElement.clientWidth, vv ? vv.width : window.innerWidth), h = Math.min(window.innerHeight, vv ? vv.height : window.innerHeight);
    playfield.style.width = Math.min(760, w) + 'px';
    playfield.style.setProperty('--fit', Math.min(1, h / Math.max(1, playfield.offsetHeight)));
    const mh = modalFitElement.offsetHeight;
    modalFitElement.style.setProperty('--modalFit', mh ? Math.min(1, Math.max(1, h - 40) / mh) : 1);
}
window.addEventListener('resize', fitScreen);
window.visualViewport?.addEventListener('resize', fitScreen);
if (window.ResizeObserver) {
    const ro = new ResizeObserver(fitScreen);
    ro.observe(playfield);
    ro.observe(modalFitElement);
}
fitScreen();
