/*!
 * SmartRec — умные рекомендации для Lampa
 * Фильмы · Сериалы · Аниме · Умный поиск · «Похожее» в карточке
 * Версия 1.2.1
 *
 * Источник данных: TMDB (через встроенный в Lampa прокси/ключ).
 * Сигналы вкуса: «Нравится», «Смотрю», «Просмотрено», «Закладки», «Позже»,
 * «История», «Брошено» (отрицательный сигнал) + собственный лог открытых карточек.
 */
(function () {
    'use strict';

    if (window.__smartrec_loaded) return;
    window.__smartrec_loaded = true;

    var P = 'smartrec';
    var VERSION = '1.5.0';
    var FALLBACK_KEY = '4ef0d7355d9ffb5151e987764708ce96';
    var CACHE_TTL = 30 * 60 * 1000;
    var PAGE = 20;

    var ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8L12 2.5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
    var ICON_LINK = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 4h6v6M20 4l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="2"/><path d="M10 8l6 4-6 4V8z" fill="currentColor"/></svg>';
    var ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 10.5h5M10.5 8v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

    // ------------------------------------------------------------------
    // Справочники
    // ------------------------------------------------------------------

    var GENRES = [
        { id: 28, title: 'Боевик' }, { id: 12, title: 'Приключения' }, { id: 16, title: 'Анимация' },
        { id: 35, title: 'Комедия' }, { id: 80, title: 'Криминал' }, { id: 99, title: 'Документальный' },
        { id: 18, title: 'Драма' }, { id: 10751, title: 'Семейный' }, { id: 14, title: 'Фэнтези' },
        { id: 36, title: 'История' }, { id: 27, title: 'Ужасы' }, { id: 10402, title: 'Музыка' },
        { id: 9648, title: 'Детектив / мистика' }, { id: 10749, title: 'Мелодрама' }, { id: 878, title: 'Фантастика' },
        { id: 53, title: 'Триллер' }, { id: 10752, title: 'Военный' }, { id: 37, title: 'Вестерн' }
    ];

    // Жанры сериалов TMDB отличаются от жанров фильмов — приводим к общему пространству
    var TV2C = { 10759: [28, 12], 10765: [878, 14], 10768: [10752], 10762: [10751] };
    var C2TV = { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768 };
    var TV_GENRES = [10759, 16, 35, 80, 99, 18, 10751, 10762, 9648, 10763, 10764, 10765, 10766, 10767, 10768, 37];

    var FAV_WEIGHTS = { like: 3, look: 2.5, viewed: 2, book: 1.5, continued: 1.2, history: 1, wath: 1, scheduled: 1 };

    var KINDS = [
        { id: 'movie', title: 'Фильмы' },
        { id: 'tv', title: 'Сериалы' },
        { id: 'anime', title: 'Аниме-сериалы' },
        { id: 'anime_movie', title: 'Аниме-фильмы' },
        { id: 'cartoon', title: 'Мультфильмы' }
    ];

    var PERIODS = [
        { id: 'any', title: 'Любые' },
        { id: 'new', title: 'Новинки (за год)' },
        { id: '2020', title: '2020-е', from: '2020-01-01', to: '2029-12-31' },
        { id: '2010', title: '2010-е', from: '2010-01-01', to: '2019-12-31' },
        { id: '2000', title: '2000-е', from: '2000-01-01', to: '2009-12-31' },
        { id: '1990', title: '90-е', from: '1990-01-01', to: '1999-12-31' },
        { id: '1980', title: '80-е', from: '1980-01-01', to: '1989-12-31' },
        { id: 'old', title: 'Классика (до 1980)', to: '1979-12-31' }
    ];

    var RATINGS = [
        { id: 0, title: 'Любой' }, { id: 6, title: 'от 6' }, { id: 7, title: 'от 7' },
        { id: 7.5, title: 'от 7.5' }, { id: 8, title: 'от 8' }
    ];

    var SORTS = [
        { id: 'popularity', title: 'Популярные' },
        { id: 'rating', title: 'Высокий рейтинг' },
        { id: 'new', title: 'Сначала новые' },
        { id: 'votes', title: 'Самые обсуждаемые' },
        { id: 'random', title: 'Мне повезёт (случайно)' }
    ];

    var MOODS = [
        { title: 'Посмеяться', path: 'discover/movie', params: { with_genres: '35', 'vote_average.gte': 6.5, 'vote_count.gte': 300, sort_by: 'popularity.desc' } },
        { title: 'Пощекотать нервы', path: 'discover/movie', params: { with_genres: '27|53', 'vote_average.gte': 6.3, 'vote_count.gte': 300, sort_by: 'popularity.desc' } },
        { title: 'Мозголомы', path: 'discover/movie', params: { with_genres: '9648|878', 'vote_average.gte': 7.3, 'vote_count.gte': 1500, sort_by: 'vote_average.desc' } },
        { title: 'Романтика на вечер', path: 'discover/movie', params: { with_genres: '10749', 'vote_average.gte': 6.6, 'vote_count.gte': 300, sort_by: 'popularity.desc' } },
        { title: 'Эпичная фантастика', path: 'discover/movie', params: { with_genres: '878,12', 'vote_count.gte': 1000, sort_by: 'popularity.desc' } },
        { title: 'Для всей семьи', path: 'discover/movie', params: { with_genres: '10751', 'vote_average.gte': 6.5, 'vote_count.gte': 300, sort_by: 'popularity.desc' } },
        { title: 'Свежие хиты кино', path: 'discover/movie', dynamic: 'fresh', params: { 'vote_count.gte': 50, sort_by: 'popularity.desc' } },
        { title: 'Недооценённое кино', path: 'discover/movie', params: { 'vote_average.gte': 7.3, 'vote_count.gte': 150, 'vote_count.lte': 1500, sort_by: 'vote_average.desc' } },
        { title: 'Классика кино', path: 'discover/movie', params: { 'primary_release_date.lte': '1990-12-31', 'vote_count.gte': 1500, sort_by: 'vote_average.desc' } },
        { title: 'Криминальные сериалы', path: 'discover/tv', params: { with_genres: '80', 'vote_average.gte': 7.5, 'vote_count.gte': 200, sort_by: 'popularity.desc' } },
        { title: 'Фэнтези и фантастика (сериалы)', path: 'discover/tv', params: { with_genres: '10765', 'vote_average.gte': 7.4, 'vote_count.gte': 200, sort_by: 'popularity.desc' } },
        { title: 'Комедийные сериалы', path: 'discover/tv', params: { with_genres: '35', 'vote_average.gte': 7.3, 'vote_count.gte': 200, sort_by: 'popularity.desc' } },
        { title: 'Аниме-шедевры', path: 'discover/tv', params: { with_genres: '16', with_original_language: 'ja', 'vote_count.gte': 300, sort_by: 'vote_average.desc' } },
        { title: 'Аниме-экшен', path: 'discover/tv', params: { with_genres: '16,10759', with_original_language: 'ja', 'vote_count.gte': 100, sort_by: 'popularity.desc' } },
        { title: 'Аниме: фэнтези и исекай', path: 'discover/tv', params: { with_genres: '16,10765', with_original_language: 'ja', 'vote_count.gte': 80, sort_by: 'popularity.desc' } },
        { title: 'Аниме: комедия и повседневность', path: 'discover/tv', params: { with_genres: '16,35', with_original_language: 'ja', 'vote_count.gte': 80, sort_by: 'popularity.desc' } },
        { title: 'Аниме-фильмы', path: 'discover/movie', params: { with_genres: '16', with_original_language: 'ja', 'vote_count.gte': 200, sort_by: 'vote_average.desc' } }
    ];

    // ------------------------------------------------------------------
    // Утилиты
    // ------------------------------------------------------------------

    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
    function extend(a) { for (var i = 1; i < arguments.length; i++) { var o = arguments[i] || {}; for (var k in o) if (o.hasOwnProperty(k)) a[k] = o[k]; } return a; }
    function values(o) { var r = []; for (var k in o) if (o.hasOwnProperty(k)) r.push(o[k]); return r; }
    function isoDate(offsetDays) { return new Date(Date.now() + (offsetDays || 0) * 864e5).toISOString().slice(0, 10); }
    function labelOf(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].title; return ''; }
    function genreName(id) { return labelOf(GENRES, id) || String(id); }

    function sget(name, def) {
        var v = Lampa.Storage.get(P + '_' + name, def);
        return (v === undefined || v === null || v === '') ? def : v;
    }
    function sset(name, v) { Lampa.Storage.set(P + '_' + name, v); }
    function flag(name, def) { var v = sget(name, def); return v === true || v === 'true'; }
    function numSet(name, def) { var v = parseFloat(sget(name, def)); return isNaN(v) ? def : v; }
    function arrSet(name) { var v = sget(name, []); return Array.isArray(v) ? v : []; }

    function noty(text) { try { Lampa.Noty.show(text); } catch (e) { } }

    function lang() {
        var l = 'ru';
        try { l = Lampa.Storage.get('language', 'ru') || 'ru'; } catch (e) { }
        return l;
    }

    // ------------------------------------------------------------------
    // Сеть
    // ------------------------------------------------------------------

    var cache = {};

    function tmdbUrl(path, params) {
        var p = extend({}, params || {});
        p.api_key = (Lampa.TMDB && Lampa.TMDB.key) ? Lampa.TMDB.key() : FALLBACK_KEY;
        if (!p.language) p.language = lang();
        var q = [];
        for (var k in p) {
            if (p.hasOwnProperty(k) && p[k] !== undefined && p[k] !== null && p[k] !== '') q.push(k + '=' + encodeURIComponent(p[k]));
        }
        var u = path + '?' + q.join('&');
        if (Lampa.TMDB && Lampa.TMDB.api) return Lampa.TMDB.api(u);
        return 'https://api.themoviedb.org/3/' + u;
    }

    function rawRequest(url, ok, fail) {
        if (Lampa.Reguest) {
            var net = new Lampa.Reguest();
            if (net.timeout) net.timeout(15000);
            net.silent(url, ok, fail);
            return;
        }
        var x = new XMLHttpRequest();
        x.open('GET', url, true);
        x.timeout = 15000;
        x.onload = function () { try { ok(JSON.parse(x.responseText)); } catch (e) { fail(); } };
        x.onerror = x.ontimeout = function () { fail(); };
        x.send();
    }

    // Всегда вызывает ok (при ошибке — с пустым ответом), это упрощает агрегацию
    function tmdb(path, params, ok) {
        getJson(tmdbUrl(path, params), ok);
    }

    function getJson(url, ok) {
        if (cache[url]) {
            var hit = cache[url];
            setTimeout(function () { ok(hit); }, 0);
            return;
        }
        rawRequest(url, function (json) {
            if (typeof json === 'string') { try { json = JSON.parse(json); } catch (e) { json = null; } }
            json = json || { results: [] };
            cache[url] = json;
            ok(json);
        }, function () { ok({ results: [] }); });
    }

    // Выполнение задач с ограничением параллельности
    function runAll(tasks, limit, done) {
        var res = new Array(tasks.length), next = 0, active = 0, finished = 0;
        if (!tasks.length) return done(res);
        function launch() {
            while (active < limit && next < tasks.length) {
                (function (i) {
                    var called = false;
                    active++;
                    tasks[i](function (r) {
                        if (called) return;
                        called = true;
                        res[i] = r;
                        active--;
                        finished++;
                        if (finished === tasks.length) done(res);
                        else launch();
                    });
                })(next++);
            }
        }
        launch();
    }

    // ------------------------------------------------------------------
    // Модель карточки
    // ------------------------------------------------------------------

    function mediaType(c) {
        if (c.media_type === 'tv' || c.media_type === 'movie') return c.media_type;
        if (c.method === 'tv' || c.method === 'movie') return c.method;
        return (c.name || c.original_name || c.first_air_date || c.number_of_seasons) ? 'tv' : 'movie';
    }
    function keyOf(c) { return mediaType(c) + '_' + c.id; }
    function titleOf(c) { return c.title || c.name || c.original_title || c.original_name || ''; }
    function genreIds(c) {
        if (c.genre_ids && c.genre_ids.length) return c.genre_ids.slice();
        if (c.genres && c.genres.length) return c.genres.map(function (g) { return typeof g === 'object' ? g.id : g; });
        return [];
    }
    function canon(ids) {
        var out = [];
        ids.forEach(function (id) {
            (TV2C[id] || [id]).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
        });
        return out;
    }
    function toTv(id) {
        var t = C2TV[id] || id;
        return TV_GENRES.indexOf(t) >= 0 ? t : null;
    }
    function isAnime(c) {
        var g = genreIds(c);
        var jp = c.original_language === 'ja' || (c.origin_country || []).indexOf('JP') >= 0;
        return g.indexOf(16) >= 0 && jp;
    }
    function kindOf(c) { return isAnime(c) ? 'anime' : mediaType(c); }
    function decorate(c) { c.source = 'tmdb'; return c; }

    // ------------------------------------------------------------------
    // Лог просмотров карточек и чёрный список
    // ------------------------------------------------------------------

    function getLog() { return arrSet('log'); }
    function getBlock() { return arrSet('block'); }

    function logView(movie, type) {
        if (!movie || !movie.id) return;
        var k = type + '_' + movie.id;
        var log = getLog().filter(function (l) { return (l.type + '_' + l.id) !== k; });
        log.unshift({
            id: movie.id, type: type, title: titleOf(movie), g: genreIds(movie),
            l: movie.original_language || '', c: movie.origin_country || [], p: movie.poster_path || '', t: Date.now()
        });
        if (log.length > 150) log.length = 150;
        sset('log', log);
    }

    function logToCard(l) {
        var c = { id: l.id, poster_path: l.p, genre_ids: l.g || [], original_language: l.l, origin_country: l.c || [], media_type: l.type };
        if (l.type === 'tv') c.name = l.title; else c.title = l.title;
        return c;
    }

    function isBlocked(type, id) {
        var k = type + '_' + id;
        return getBlock().some(function (b) { return b.k === k; });
    }

    function toggleBlock(movie, type) {
        var k = type + '_' + movie.id;
        var list = getBlock();
        var was = list.some(function (b) { return b.k === k; });
        if (was) list = list.filter(function (b) { return b.k !== k; });
        else list.unshift({ k: k, g: canon(genreIds(movie)), t: titleOf(movie) });
        if (list.length > 300) list.length = 300;
        sset('block', list);
        resetCache();
        marks.dislike(k, titleOf(movie), !was);
        return !was;
    }

    // ------------------------------------------------------------------
    // Профиль вкуса
    // ------------------------------------------------------------------

    function favList(type) {
        try {
            var l = Lampa.Favorite.get({ type: type });
            return Array.isArray(l) ? l : [];
        } catch (e) { return []; }
    }

    function validCard(card) {
        if (!card || !card.id || isNaN(parseInt(card.id, 10))) return false;
        if (card.source && card.source !== 'tmdb' && card.source !== 'cub') return false;
        return true;
    }

    function collectSignals() {
        var items = {}, order = [];

        function touch(card, w, pos) {
            if (!validCard(card)) return;
            var k = keyOf(card);
            var it = items[k];
            if (!it) { it = items[k] = { key: k, card: card, w: 0, pos: pos }; order.push(it); }
            it.w += w;
            if (pos < it.pos) it.pos = pos;
            if (!genreIds(it.card).length && genreIds(card).length) it.card = card;
        }

        var all = {};
        Object.keys(FAV_WEIGHTS).forEach(function (t) {
            favList(t).forEach(function (c, i) {
                touch(c, FAV_WEIGHTS[t], i);
                if (validCard(c)) all[keyOf(c)] = 1;
            });
        });
        getLog().forEach(function (l, i) { touch(logToCard(l), 0.6, i); });

        var thrown = {};
        favList('thrown').forEach(function (c) { if (validCard(c)) thrown[keyOf(c)] = c; });

        var list = order.filter(function (it) { return !thrown[it.key]; });
        list.forEach(function (it) { it.ew = it.w / (1 + it.pos * 0.04); });

        var exclude = {};
        if (flag('hide_watched', true)) extend(exclude, all);
        Object.keys(thrown).forEach(function (k) { exclude[k] = 1; });
        getBlock().forEach(function (b) { exclude[b.k] = 1; });

        return { items: list, thrown: values(thrown), exclude: exclude };
    }

    function buildProfile(sig) {
        var g = {}, langs = {}, kinds = { movie: 0, tv: 0, anime: 0 }, total = 0, k;

        sig.items.forEach(function (it) {
            var ids = canon(genreIds(it.card));
            var share = it.ew / Math.sqrt(ids.length || 1);
            ids.forEach(function (id) { g[id] = (g[id] || 0) + share; });
            var l = it.card.original_language;
            if (l) langs[l] = (langs[l] || 0) + it.ew;
            kinds[kindOf(it.card)] += it.ew;
            total += it.ew;
        });

        sig.thrown.forEach(function (c) { canon(genreIds(c)).forEach(function (id) { g[id] = (g[id] || 0) - 0.7; }); });
        getBlock().forEach(function (b) { (b.g || []).forEach(function (id) { g[id] = (g[id] || 0) - 0.3; }); });

        var max = 0;
        for (k in g) if (g[k] > max) max = g[k];
        if (max > 0) for (k in g) g[k] = g[k] / max;

        var lmax = 0;
        for (k in langs) if (langs[k] > lmax) lmax = langs[k];
        if (lmax > 0) for (k in langs) langs[k] = langs[k] / lmax;

        var top = Object.keys(g).filter(function (id) { return g[id] > 0.15; })
            .sort(function (a, b) { return g[b] - g[a]; }).map(Number);

        return { genres: g, langs: langs, kinds: kinds, total: total, top: top, empty: total === 0 };
    }

    function affinity(card, profile) {
        if (profile.empty) return 0;
        var ids = canon(genreIds(card));
        if (!ids.length) return 0;
        var s = 0;
        ids.forEach(function (id) { s += (profile.genres[id] || 0); });
        var a = s / Math.sqrt(ids.length);
        var l = card.original_language;
        if (l && profile.langs[l]) a += 0.25 * profile.langs[l];
        return clamp(a, -1, 1.5);
    }

    // Байесовская оценка рейтинга: мало голосов — тянем к среднему
    function quality(c) {
        var va = +c.vote_average || 0, vc = +c.vote_count || 0;
        var m = 150, prior = 6.4;
        var b = (vc / (vc + m)) * va + (m / (vc + m)) * prior;
        return clamp((b - 6) / 2.5, -1, 1);
    }

    function passes(c, excl) {
        if (!c || !c.id || c.adult) return false;
        if (c.media_type === 'person') return false;
        if (!c.poster_path) return false;
        if (excl && excl[keyOf(c)]) return false;
        var min = numSet('min_rating', 6);
        if (min > 0 && (+c.vote_count || 0) >= 30 && (+c.vote_average || 0) < min) return false;
        return true;
    }

    function pickSeeds(sig) {
        var n = numSet('seeds', 10);
        var byEw = function (a, b) { return b.ew - a.ew; };
        var sorted = sig.items.filter(function (it) { return it.w >= 1; }).sort(byEw);
        if (sorted.length < 3) sorted = sig.items.slice().sort(byEw);

        var byKind = { movie: [], tv: [], anime: [] };
        sorted.forEach(function (it) { byKind[kindOf(it.card)].push(it); });

        var seeds = [], used = {};
        ['anime', 'tv', 'movie'].forEach(function (k) {
            byKind[k].slice(0, 3).forEach(function (it) { seeds.push(it); used[it.key] = 1; });
        });
        sorted.forEach(function (it) {
            if (seeds.length < n && !used[it.key]) { seeds.push(it); used[it.key] = 1; }
        });
        return seeds.sort(byEw).slice(0, n);
    }

    function seedTask(seed) {
        return function (cb) {
            var t = mediaType(seed.card), id = seed.card.id;
            runAll([
                function (c) { tmdb(t + '/' + id + '/recommendations', { page: 1 }, c); },
                function (c) { tmdb(t + '/' + id + '/similar', { page: 1 }, c); }
            ], 2, function (r) {
                cb({ seed: seed, recs: (r[0] && r[0].results) || [], similar: (r[1] && r[1].results) || [] });
            });
        };
    }

    function aggregate(seedResults, profile, excl) {
        var cand = {};
        seedResults.forEach(function (sr) {
            var w = sr.seed.ew;
            [[sr.recs, 1], [sr.similar, 0.45]].forEach(function (pair) {
                var list = pair[0], len = list.length;
                list.forEach(function (c, i) {
                    if (!passes(c, excl)) return;
                    var k = keyOf(c);
                    var e = cand[k] || (cand[k] = { card: c, base: 0, hits: 0, seeds: {} });
                    e.base += w * pair[1] * (1 - i / (len + 10));
                    if (!e.seeds[sr.seed.key]) { e.seeds[sr.seed.key] = 1; e.hits++; }
                });
            });
        });

        var arr = values(cand), maxB = 0;
        arr.forEach(function (e) { if (e.base > maxB) maxB = e.base; });
        arr.forEach(function (e) {
            e.score = (maxB ? e.base / maxB : 0)
                + affinity(e.card, profile) * 0.55
                + quality(e.card) * 0.45
                + Math.min(e.hits - 1, 4) * 0.12;
        });
        return arr;
    }

    // Жадное переранжирование для разнообразия (жанры и источники)
    function diversify(entries, limit) {
        var pool = entries.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, Math.max(limit * 3, 60));
        var out = [], gUse = {}, sUse = {};
        while (pool.length && out.length < limit) {
            var bi = 0, bs = -1e9;
            for (var i = 0; i < pool.length; i++) {
                var e = pool[i];
                var g = canon(genreIds(e.card))[0];
                var pen = (gUse[g] || 0) * 0.06;
                var sk = Object.keys(e.seeds || {});
                if (sk.length === 1) pen += (sUse[sk[0]] || 0) * 0.05;
                var s = e.score - pen;
                if (s > bs) { bs = s; bi = i; }
            }
            var pick = pool.splice(bi, 1)[0];
            out.push(pick);
            var pg = canon(genreIds(pick.card))[0];
            gUse[pg] = (gUse[pg] || 0) + 1;
            var ks = Object.keys(pick.seeds || {});
            if (ks.length === 1) sUse[ks[0]] = (sUse[ks[0]] || 0) + 1;
        }
        return out.map(function (e) { return decorate(e.card); });
    }

    function rerank(list, profile, excl, aw) {
        aw = aw === undefined ? 0.7 : aw;
        var seen = {};
        var src = (list || []).filter(function (c) {
            if (!passes(c, excl)) return false;
            var k = keyOf(c);
            if (seen[k]) return false;
            seen[k] = 1;
            return true;
        });
        var len = src.length;
        return src.map(function (c, i) {
            return { c: c, s: affinity(c, profile) * aw + quality(c) * 0.4 + (1 - i / (len + 5)) * 0.5 };
        }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return decorate(x.c); });
    }

    function mergeUnique(a, b) {
        var seen = {}, out = [];
        a.concat(b).forEach(function (c) { var k = keyOf(c); if (!seen[k]) { seen[k] = 1; out.push(c); } });
        return out;
    }

    function results(r) { return (r && r.results) || []; }

    // ------------------------------------------------------------------
    // Источники аниме: AniLibria (JSON API) и Jut.su (HTML-каталог)
    // Каждый тайтл сопоставляется с карточкой TMDB, чтобы он открывался в Lampa
    // как обычно и участвовал в подборе по вкусу.
    // ------------------------------------------------------------------

    var AL_DEFAULT = 'https://anilibria.top/api/v1';
    var JUT_HOST = 'https://jut.su';

    var AL_SORTS = [
        { id: 'FRESH_AT_DESC', title: 'Свежие серии' },
        { id: 'RATING_DESC', title: 'Лучшие по рейтингу' },
        { id: 'YEAR_DESC', title: 'Самые новые' }
    ];
    var AL_GENRES = [
        [14, 'Экшен'], [29, 'Фэнтези'], [34, 'Исекай'], [1, 'Комедия'], [11, 'Романтика'], [8, 'Драма'],
        [10, 'Повседневность'], [22, 'Фантастика'], [27, 'Приключения'], [25, 'Детектив'], [9, 'Мистика'],
        [28, 'Сверхъестественное'], [3, 'Психологическое'], [6, 'Триллер'], [13, 'Ужасы'], [12, 'Спорт'],
        [7, 'Школа'], [2, 'Меха'], [5, 'Сейнен'], [4, 'Сёнен'], [20, 'Сёдзе']
    ];
    var JUT_LISTS = [
        ['order-by-add', 'Новое на сайте'], ['ongoing', 'Онгоинги'],
        ['action', 'Экшен'], ['fantasy', 'Фэнтези'], ['romance', 'Романтика'], ['comedy', 'Комедия'],
        ['drama', 'Драма'], ['everyday', 'Повседневность'], ['adventure', 'Приключения'], ['mystic', 'Мистика'],
        ['detective', 'Детектив'], ['psychology', 'Психология'], ['school', 'Школа'], ['sport', 'Спорт'],
        ['horror', 'Ужасы'], ['thriller', 'Триллер'], ['mecha', 'Меха'], ['historical', 'Исторический'],
        ['magic', 'Магия'], ['shonen', 'Сёнен'], ['shojo', 'Сёдзё']
    ];

    function animeSource() { return String(sget('anime_source', 'all')); }
    function useAL() { var s = animeSource(); return s === 'all' || s === 'anilibria'; }
    function useJut() { var s = animeSource(); return s === 'all' || s === 'jutsu'; }
    function siteLabel() { var s = animeSource(); return s === 'anilibria' ? 'AniLibria' : (s === 'jutsu' ? 'Jut.su' : 'AniLibria + Jut.su'); }

    function isAndroid() {
        try { return !!(Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('android')); } catch (e) { return false; }
    }

    function xhrText(url, ok, fail) {
        try {
            var x = new XMLHttpRequest();
            x.open('GET', url, true);
            x.timeout = 15000;
            x.onload = function () { if (x.status >= 200 && x.status < 300) ok(x.responseText || ''); else fail(); };
            x.onerror = x.ontimeout = function () { fail(); };
            x.send();
        } catch (e) { fail(); }
    }

    var textCache = {};

    // Jut.su не отдаёт CORS-заголовки: на Android используем нативный запрос Lampa,
    // иначе — прямой запрос и затем CORS-прокси из настроек.
    function fetchText(url, check, ok) {
        if (textCache[url]) { var hit = textCache[url]; setTimeout(function () { ok(hit); }, 0); return; }

        var cors = String(sget('cors', '') || '').replace(/\s+/g, '');
        var tries = [];

        if (isAndroid() && Lampa.Reguest) {
            tries.push(function (cb) {
                try {
                    var n = new Lampa.Reguest();
                    if (!n.native) return cb('');
                    n.native(url, function (t) { cb(typeof t === 'string' ? t : ''); }, function () { cb(''); }, false, { dataType: 'text', timeout: 15000 });
                } catch (e) { cb(''); }
            });
        }
        tries.push(function (cb) { xhrText(url, cb, function () { cb(''); }); });
        if (cors) {
            var proxied = cors.indexOf('{url}') >= 0 ? cors.replace('{url}', encodeURIComponent(url)) : cors + url;
            tries.push(function (cb) { xhrText(proxied, cb, function () { cb(''); }); });
        }

        var i = 0;
        (function next() {
            if (i >= tries.length) return ok('');
            tries[i++](function (t) {
                if (t && t.indexOf(check) >= 0) { textCache[url] = t; ok(t); }
                else next();
            });
        })();
    }

    function decodeHtml(s) {
        return String(s || '')
            .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
            .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    }

    function parseJut(html) {
        var out = [], parts = String(html || '').split('<div class="all_anime_global');
        for (var i = 1; i < parts.length; i++) {
            var b = parts[i];
            var slug = (b.match(/<a href="\/([^"\/]+)\/"/) || [])[1];
            if (!slug) continue;
            var lines = ((b.match(/class="aailines">([\s\S]*?)<\/div>/) || [])[1]) || '';
            out.push({
                key: 'jut_' + slug,
                slug: slug,
                ru: decodeHtml((b.match(/class="aaname">([^<]*)</) || [])[1]),
                en: decodeHtml((b.match(/tooltip_title_in_anime">[^<]*<\/a><br\s*\/?>([^<]*)</) || [])[1]),
                year: parseInt((b.match(/anime_year_(\d{4})/) || [])[1], 10) || 0,
                movie: /фильм/i.test(lines) && !/сери/i.test(lines)
            });
        }
        return out;
    }

    function jutPage(list, page, ok) {
        var url = JUT_HOST + '/anime/' + list + '/' + (page > 1 ? 'page-' + page + '/' : '');
        fetchText(url, 'all_anime_global', function (html) { ok(html ? parseJut(html) : []); });
    }

    function alBase() { return String(sget('al_api', AL_DEFAULT) || AL_DEFAULT).replace(/\s+/g, '').replace(/\/+$/, ''); }

    function alItem(r) {
        if (!r || !r.id) return null;
        if (r.age_rating && r.age_rating.is_adult) return null;
        var n = r.name || {};
        return { key: 'al_' + r.id, alias: r.alias || '', ru: n.main || '', en: n.english || '', year: +r.year || 0, movie: !!(r.type && r.type.value === 'MOVIE') };
    }

    function alList(path, ok) {
        getJson(alBase() + '/' + path, function (json) {
            var arr = Array.isArray(json) ? json : ((json && json.data) || []);
            var pg = json && json.meta && json.meta.pagination;
            ok(arr.map(alItem).filter(Boolean), (pg && pg.total_pages) || 1);
        });
    }

    function alCatalog(sort, genre, page, ok) {
        var q = 'anime/catalog/releases?page=' + page + '&limit=30&' + encodeURIComponent('f[sorting]') + '=' + sort;
        if (genre) q += '&' + encodeURIComponent('f[genres]') + '=' + genre;
        alList(q, ok);
    }

    // --- Сопоставление с TMDB (с постоянным кэшем) ---

    var RESOLVE_LIMIT = 900;
    var resolved = null;
    var saveTimer = null;

    function resolvedMap() {
        if (!resolved) {
            var m = sget('resolve', {});
            resolved = (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
        }
        return resolved;
    }

    function saveResolved() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
            var m = resolvedMap(), keys = Object.keys(m);
            if (keys.length > RESOLVE_LIMIT) keys.slice(0, keys.length - RESOLVE_LIMIT).forEach(function (k) { delete m[k]; });
            sset('resolve', m);
        }, 1500);
    }

    function compact(c, type) {
        return {
            i: c.id, m: type, n: titleOf(c), o: c.original_title || c.original_name || '',
            p: c.poster_path || '', b: c.backdrop_path || '', g: genreIds(c),
            v: +c.vote_average || 0, c: +c.vote_count || 0, l: c.original_language || '',
            d: c.first_air_date || c.release_date || ''
        };
    }

    function expand(x) {
        var c = {
            id: x.i, media_type: x.m, poster_path: x.p, backdrop_path: x.b, genre_ids: x.g || [],
            vote_average: x.v, vote_count: x.c, original_language: x.l, source: 'tmdb'
        };
        if (x.m === 'tv') { c.name = x.n; c.original_name = x.o; c.first_air_date = x.d; }
        else { c.title = x.n; c.original_title = x.o; c.release_date = x.d; }
        return c;
    }

    var SEASON_RE = /(\b\d+(st|nd|rd|th)\s+season\b|\bseason\s*\d+\b|\bpart\s*\d+\b|\bcour\s*\d+\b|\bfinal season\b|\d+\s*сезон|сезон\s*\d+|финальный сезон|часть\s*\d+|\s(ii|iii|iv)$)/i;

    function hasSeason(s) {
        s = String(s || '').trim();
        return SEASON_RE.test(s) || /\s\d{1,2}$/.test(s);
    }

    function cleanTitle(s) {
        return String(s || '')
            .replace(/\(.*?\)/g, ' ')
            .replace(new RegExp(SEASON_RE.source, 'gi'), ' ')
            .replace(/\s+\d{1,2}\s*$/, '')
            .replace(/[\s:\-–—.,]+$/, '')
            .replace(/[\s:]+the$/i, '')
            .replace(/\s+/g, ' ').trim();
    }

    function pickMatch(list, item, seasonal) {
        var best = null, bs = -1e9;
        list.slice(0, 10).forEach(function (r, idx) {
            if (!r || !r.poster_path) return;
            var g = genreIds(r);
            var ja = r.original_language === 'ja' || (r.origin_country || []).indexOf('JP') >= 0;
            var an = g.indexOf(16) >= 0;
            if (!ja && !an) return;
            var s = (ja ? 1 : 0) + (an ? 1 : 0) - idx * 0.15;
            var y = parseInt(String(r.first_air_date || r.release_date || '').slice(0, 4), 10);
            if (item.year && y) {
                if (!seasonal) s -= Math.min(Math.abs(y - item.year), 5) * 0.2;
                else if (y > item.year + 1) s -= 1;
            }
            if (s > bs) { bs = s; best = r; }
        });
        return best;
    }

    function resolveItem(item, cb) {
        var m = resolvedMap(), hit = m[item.key];
        if (hit && hit.i) { remember(item, hit); return cb(expand(hit)); }
        if (hit && hit.f && Date.now() - hit.f < 7 * 864e5) return cb(null);

        var type = item.movie ? 'movie' : 'tv', other = item.movie ? 'tv' : 'movie';
        var seasonal = hasSeason(item.en) || hasSeason(item.ru);
        var q = [], seen = {};

        function add(t, s, y) {
            s = String(s || '').trim();
            if (s.length < 2) return;
            var k = t + '|' + s.toLowerCase() + '|' + (y || '');
            if (seen[k]) return;
            seen[k] = 1;
            q.push({ t: t, s: s, y: y });
        }

        add(type, item.en, seasonal ? 0 : item.year);
        add(type, cleanTitle(item.en));
        if (!seasonal) add(type, item.ru, item.year);
        add(type, cleanTitle(item.ru));
        add(other, cleanTitle(item.en) || cleanTitle(item.ru));

        var i = 0;
        (function next() {
            if (i >= q.length) { m[item.key] = { f: Date.now() }; saveResolved(); return cb(null); }
            var x = q[i++];
            var params = { query: x.s };
            if (x.y) params[x.t === 'tv' ? 'first_air_date_year' : 'year'] = x.y;
            tmdb('search/' + x.t, params, function (json) {
                var r = pickMatch(results(json), item, seasonal);
                if (r) {
                    var cc = compact(r, x.t);
                    m[item.key] = cc;
                    saveResolved();
                    remember(item, cc);
                    cb(expand(cc));
                }
                else next();
            });
        })();
    }

    function resolveAll(items, done) {
        runAll(items.map(function (it) { return function (cb) { resolveItem(it, cb); }; }), 5, function (res) {
            var seen = {}, out = [];
            res.forEach(function (c) {
                if (!c) return;
                var k = keyOf(c);
                if (seen[k]) return;
                seen[k] = 1;
                out.push(c);
            });
            done(out);
        });
    }

    // --- Ссылки «карточка TMDB → страница на сайте» ---

    var AL_SITE_DEFAULT = 'https://anilibria.fun';
    var LINKS_LIMIT = 1500;
    var links = null;
    var linksTimer = null;

    function linksMap() {
        if (!links) {
            var m = sget('links', {});
            links = (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
        }
        return links;
    }

    function remember(item, cc) {
        var m = linksMap(), k = cc.m + '_' + cc.i;
        var cur = m[k] || {};
        var changed = false;
        if (item.alias && cur.a !== item.alias) { cur.a = item.alias; changed = true; }
        if (item.slug && cur.j !== item.slug) { cur.j = item.slug; changed = true; }
        if (!changed) return;
        delete m[k];
        m[k] = cur;
        clearTimeout(linksTimer);
        linksTimer = setTimeout(function () {
            var keys = Object.keys(m);
            if (keys.length > LINKS_LIMIT) keys.slice(0, keys.length - LINKS_LIMIT).forEach(function (x) { delete m[x]; });
            sset('links', m);
        }, 1500);
    }

    function alSite() { return String(sget('al_site', AL_SITE_DEFAULT) || AL_SITE_DEFAULT).replace(/\s+/g, '').replace(/\/+$/, ''); }

    function siteLinks(movie, type) {
        var l = linksMap()[type + '_' + movie.id] || {};
        var out = [];
        var anime = l.a || isAnime(movie);
        var q = movie.original_name || movie.original_title || titleOf(movie);
        if (l.a) out.push({ title: 'Смотреть на AniLibria', subtitle: 'В плеере Lampa', run: function (ctrl) { alOpen(l.a, movie, ctrl); } });
        if (anime) out.push({ title: l.a ? 'Другие сезоны на AniLibria' : 'Смотреть на AniLibria', subtitle: l.a ? 'Поиск по названию' : 'В плеере Lampa', run: function (ctrl) { alFind(movie, type, ctrl); } });
        if (l.a) out.push({ title: 'Открыть сайт AniLibria', subtitle: 'Нужен браузер', url: alSite() + '/anime/' + l.a });
        else if (anime) out.push({ title: 'Открыть сайт AniLibria', subtitle: 'Нужен браузер', url: alSite() + '/catalog?search=' + encodeURIComponent(q) });
        if (l.j) out.push({ title: 'Открыть на Jut.su', subtitle: 'Нужен браузер', url: JUT_HOST + '/' + l.j + '/' });
        return out;
    }

    // --- Просмотр AniLibria в плеере Lampa (без браузера) ---

    // Мимо общего кэша: ссылки на видео могут устаревать, а ошибки нужно показывать
    function alFetch(path, ok) {
        var screen = Lampa.Activity.active();
        var fresh = function () { return Lampa.Activity.active() === screen; };
        rawRequest(alBase() + '/' + path, function (json) {
            if (typeof json === 'string') { try { json = JSON.parse(json); } catch (e) { json = null; } }
            if (fresh()) ok(json);
        }, function () { if (fresh()) noty('AniLibria не отвечает, попробуйте позже'); });
    }

    function alNorm(s) { return decodeHtml(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ''); }

    // AniLibria знает ромадзи и своё русское название, а в карточке обычно японское:
    // берём недостающие варианты из альтернативных названий TMDB
    function alNames(movie, type, ok) {
        tmdb(type + '/' + movie.id + '/alternative_titles', {}, function (json) {
            var alt = (json && (json.results || json.titles)) || [];
            var pick = function (country, re) {
                return alt.filter(function (x) { return x.iso_3166_1 === country && re.test(x.title || ''); })
                    .map(function (x) { return x.title; })
                    .sort(function (x, y) { return x.length - y.length; }).slice(0, 2);
            };
            var seen = {};
            ok([titleOf(movie), movie.original_name || movie.original_title]
                .concat(pick('JP', /^[\x20-\x7e]+$/), pick('RU', /[а-яё]/i))
                .filter(function (x) { var n = alNorm(x); if (n.length < 2 || seen[n]) return false; return (seen[n] = true); }));
        });
    }

    function alFind(movie, type, ctrl) {
        var screen = Lampa.Activity.active();
        alNames(movie, type, function (names) {
            if (Lampa.Activity.active() !== screen) return;
            if (!names.length) return noty('На AniLibria не найдено');
            var left = names.length, byId = {}, failed = 0;
            names.forEach(function (name) {
                rawRequest(alBase() + '/app/search/releases?query=' + encodeURIComponent(name), function (json) {
                    (Array.isArray(json) ? json : ((json && json.data) || [])).map(alItem).filter(Boolean).forEach(function (r) { byId[r.key] = r; });
                    done();
                }, function () { failed++; done(); });
            });
            function done() {
                if (--left || Lampa.Activity.active() !== screen) return;
                if (failed === names.length) return noty('AniLibria не отвечает, попробуйте позже');
                var keys = names.map(alNorm);
                // Поиск AniLibria нечёткий — оставляем только совпавшие по названию
                var found = values(byId).filter(function (r) {
                    var t = [alNorm(r.ru), alNorm(r.en)];
                    return keys.some(function (k) { return t.some(function (x) { return x === k || (k.length > 3 && x.indexOf(k) === 0); }); });
                });
                if (!found.length) return noty('На AniLibria не найдено');
                found.sort(function (a, b) { return a.year - b.year; });
                Lampa.Select.show({
                    title: 'AniLibria',
                    items: found.map(function (r) {
                        return { title: r.ru || r.en, subtitle: [r.year || '', r.movie ? 'Фильм' : '', r.en].filter(Boolean).join(' · '), id: r.key.slice(3) };
                    }),
                    onBack: function () { Lampa.Controller.toggle(ctrl); },
                    onSelect: function (a) { Lampa.Controller.toggle(ctrl); alOpen(a.id, movie, ctrl); }
                });
            }
        });
    }

    function alOpen(id, movie, ctrl, type) {
        alFetch('anime/releases/' + encodeURIComponent(id), function (rel) {
            var list = alPlaylist(rel, movie);
            if (!list.length) return noty('На AniLibria нет серий для просмотра');
            if (list.length === 1 && !type) return alPlay(list, 0, ctrl);
            var last = 0;
            list.forEach(function (e, i) { if (e.timeline && e.timeline.percent) last = e.timeline.percent > 90 ? Math.min(i + 1, list.length - 1) : i; });
            Lampa.Select.show({
                title: (rel.name && rel.name.main) || 'AniLibria',
                items: list.map(function (e, i) {
                    var p = e.timeline && Math.round(e.timeline.percent);
                    return { title: e.title, subtitle: p ? 'Просмотрено ' + p + '%' : '', index: i, selected: i === last };
                }).concat(type ? [{ title: 'Другие сезоны', subtitle: 'Поиск на AniLibria', find: true }] : []),
                onBack: function () { Lampa.Controller.toggle(ctrl); },
                onSelect: function (a) {
                    if (!a.find) return alPlay(list, a.index, ctrl);
                    Lampa.Controller.toggle(ctrl);
                    alFind(movie, type, ctrl);
                }
            });
        });
    }

    // Пункт AniLibria в штатном списке «Смотреть» → «Источник»:
    // Lampa собирает его из кнопок внутри скрытого .buttons--container
    function addSource(render, movie, type) {
        var box = render.find('.buttons--container');
        var alias = (linksMap()[type + '_' + movie.id] || {}).a;
        if (!box.length || box.find('.' + P + '-source').length || !(alias || isAnime(movie))) return;
        var btn = $('<div class="full-start__button selector view--online ' + P + '-source" data-subtitle="Серии в плеере, без браузера">' + ICON_PLAY + '<span>AniLibria</span></div>');
        btn.on('hover:enter', function () {
            Lampa.Controller.toggle('content');
            if (alias) alOpen(alias, movie, 'content', type);
            else alFind(movie, type, 'content');
        });
        box.prepend(btn);
    }

    function alPlaylist(rel, movie) {
        var want = parseInt(Lampa.Storage.field ? Lampa.Storage.field('video_quality_default') : 0, 10) || 1080;
        return ((rel && rel.episodes) || []).slice().sort(function (a, b) { return a.ordinal - b.ordinal; }).map(function (e) {
            var quality = {}, url = '', any = '';
            [1080, 720, 480].forEach(function (h) {
                var u = e['hls_' + h];
                if (!u) return;
                quality[h + 'p'] = u;
                any = u;
                if (!url && h <= want) url = u;
            });
            var item = { title: e.ordinal + ' серия' + (e.name ? ' — ' + e.name : ''), url: url || any, quality: quality, card: movie };
            if (Lampa.Timeline && Lampa.Utils && Lampa.Utils.hash) item.timeline = Lampa.Timeline.view(Lampa.Utils.hash(P + '_al_' + rel.id + '_' + e.ordinal));
            return item;
        }).filter(function (e) { return e.url; });
    }

    function alPlay(list, index, ctrl) {
        Lampa.Player.play(list[index]);
        Lampa.Player.playlist(list);
        Lampa.Player.callback(function () { Lampa.Controller.toggle(ctrl); });
    }

    function openUrl(url) {
        var opened = false;
        try {
            if (window.Lampa && Lampa.Android && typeof Lampa.Android.openBrowser === 'function') { Lampa.Android.openBrowser(url); opened = true; }
        } catch (e) { }
        if (!opened) {
            try {
                if (window.AndroidJS && typeof window.AndroidJS.openBrowser === 'function') { window.AndroidJS.openBrowser(url); opened = true; }
            } catch (e) { }
        }
        if (!opened) {
            try { var w = window.open(url, '_blank'); opened = !!w; } catch (e) { }
        }
        if (!opened) noty('Откройте в браузере: ' + url);
    }

    function siteMenu(items) {
        var ctrl = currentController();
        if (items.length === 1) return openUrl(items[0].url);
        Lampa.Select.show({
            title: 'AniLibria и Jut.su',
            items: items,
            onBack: function () { Lampa.Controller.toggle(ctrl); },
            onSelect: function (a) {
                if (a.run) { Lampa.Controller.toggle(ctrl); return a.run(ctrl); }
                openUrl(a.url);
                setTimeout(function () { Lampa.Controller.toggle(ctrl); }, 10);
            }
        });
    }

    function siteTask(fetcher) {
        return function (c) {
            fetcher(function (items) { resolveAll(items || [], function (cards) { c({ results: cards }); }); });
        };
    }

    // ------------------------------------------------------------------
    // Сборка главного экрана рекомендаций
    // ------------------------------------------------------------------

    var memory = { lists: {}, main: null, signature: '', time: 0 };

    function resetCache() {
        memory = { lists: {}, main: null, signature: '', time: 0 };
    }

    function buildMain(done, force) {
        var sig = collectSignals();
        var signature = sig.items.length + ':' + sig.items.slice(0, 15).map(function (i) { return i.key; }).join(',') + ':' + Object.keys(sig.exclude).length;

        if (!force && memory.main && memory.signature === signature && Date.now() - memory.time < CACHE_TTL) return done(memory.main);

        var profile = buildProfile(sig);
        var excl = sig.exclude;
        var seeds = profile.empty ? [] : pickSeeds(sig);
        var tasks = seeds.map(seedTask);
        var extraNames = [];
        var today = isoDate(0);
        var animeOn = flag('anime', true);

        function addExtra(name, fn) { extraNames.push(name); tasks.push(fn); }

        addExtra('trending', function (c) {
            runAll([
                function (cc) { tmdb('trending/all/week', { page: 1 }, cc); },
                function (cc) { tmdb('trending/all/week', { page: 2 }, cc); }
            ], 2, function (r) { c({ results: results(r[0]).concat(results(r[1])) }); });
        });

        var siteMode = animeOn && animeSource() !== 'tmdb';

        if (siteMode) {
            if (useAL()) {
                addExtra('al_latest', siteTask(function (cb) { alList('anime/releases/latest?limit=40', cb); }));
                addExtra('al_top', siteTask(function (cb) { alCatalog('RATING_DESC', 0, 1, cb); }));
            }
            if (useJut()) {
                addExtra('jut_new', siteTask(function (cb) { jutPage('order-by-add', 1, cb); }));
                addExtra('jut_ongoing', siteTask(function (cb) { jutPage('ongoing', 1, cb); }));
            }
        }

        if (animeOn && !siteMode) {
            addExtra('anime_season', function (c) {
                tmdb('discover/tv', {
                    with_genres: '16', with_original_language: 'ja',
                    'first_air_date.gte': isoDate(-150), 'first_air_date.lte': today,
                    'vote_count.gte': 5, sort_by: 'popularity.desc'
                }, c);
            });
            addExtra('anime_pop', function (c) {
                runAll([
                    function (cc) { tmdb('discover/tv', { with_genres: '16', with_original_language: 'ja', 'vote_count.gte': 150, sort_by: 'popularity.desc', page: 1 }, cc); },
                    function (cc) { tmdb('discover/tv', { with_genres: '16', with_original_language: 'ja', 'vote_count.gte': 150, sort_by: 'popularity.desc', page: 2 }, cc); }
                ], 2, function (r) { c({ results: results(r[0]).concat(results(r[1])) }); });
            });
        }

        if (!profile.empty && profile.top.length) {
            var movieTop = profile.top.filter(function (id) { return labelOf(GENRES, id); }).slice(0, 2);
            if (movieTop.length) {
                addExtra('gems', function (c) {
                    tmdb('discover/movie', {
                        with_genres: movieTop.join('|'), 'vote_average.gte': 7.2,
                        'vote_count.gte': 150, 'vote_count.lte': 2000, sort_by: 'vote_average.desc'
                    }, c);
                });
            }
            var tvTop = [];
            profile.top.forEach(function (id) { var t = toTv(id); if (t && t !== 16 && tvTop.indexOf(t) < 0) tvTop.push(t); });
            if (tvTop.length) {
                addExtra('tv_genre', function (c) {
                    tmdb('discover/tv', { with_genres: tvTop.slice(0, 2).join('|'), 'vote_average.gte': 7.3, 'vote_count.gte': 300, sort_by: 'popularity.desc' }, c);
                });
            }
        }

        if (profile.empty) {
            addExtra('top_movie', function (c) { tmdb('movie/top_rated', { page: 1 }, c); });
            addExtra('top_tv', function (c) { tmdb('tv/top_rated', { page: 1 }, c); });
            addExtra('pop_movie', function (c) { tmdb('discover/movie', { 'primary_release_date.gte': isoDate(-365), 'vote_count.gte': 200, sort_by: 'popularity.desc' }, c); });
        }

        runAll(tasks, 6, function (res) {
            var seedRes = res.slice(0, seeds.length);
            var extra = {};
            extraNames.forEach(function (n, i) { extra[n] = res[seeds.length + i]; });

            var lists = {}, lines = [];

            function line(id, title, cards, more) {
                if (!cards || cards.length < 3) return;
                lists[id] = cards;
                lines.push({
                    title: title,
                    results: cards.slice(0, PAGE),
                    url: P + '_' + id,
                    smartrec: more || { mode: 'list', id: id }
                });
            }

            // Пул аниме с сайтов: если он загрузился, аниме в подборках берётся только из него
            var sitePool = null;
            if (siteMode) {
                sitePool = {};
                ['al_latest', 'al_top', 'jut_new', 'jut_ongoing'].forEach(function (n) {
                    results(extra[n]).forEach(function (c) { sitePool[keyOf(c)] = c; });
                });
                if (!Object.keys(sitePool).length) sitePool = null;
            }
            function animeOk(c) {
                c = c.card || c;
                return !sitePool || kindOf(c) !== 'anime' || !!sitePool[keyOf(c)];
            }

            // Что недавно открывали: первым рядом
            var hist = getLog().slice(0, 40).map(function (l) { return decorate(logToCard(l)); });
            if (hist.length) {
                lists.history = hist;
                lines.push({ title: 'История: вы открывали', results: hist.slice(0, PAGE), url: P + '_history', smartrec: { mode: 'list', id: 'history' } });
            }

            if (!profile.empty) {
                var allRaw = aggregate(seedRes, profile, excl);
                var all = allRaw.filter(animeOk);

                line('for_you', 'Подобрано для вас', diversify(all, 60));
                line('movies', 'Фильмы для вас', diversify(all.filter(function (e) { return kindOf(e.card) === 'movie'; }), 100));
                line('series', 'Сериалы для вас', diversify(all.filter(function (e) { return kindOf(e.card) === 'tv'; }), 100));

                if (animeOn && sitePool) {
                    // Каталог сайтов, отсортированный под ваш вкус; бонус тем, что TMDB советует по вашей истории
                    var tmdbScore = {};
                    allRaw.forEach(function (e) { tmdbScore[keyOf(e.card)] = e.score; });
                    var scored = values(sitePool).filter(function (c) { return passes(c, excl); }).map(function (c) {
                        var ts = tmdbScore[keyOf(c)];
                        return { card: c, seeds: {}, score: affinity(c, profile) * 0.8 + quality(c) * 0.4 + (ts !== undefined ? 0.8 + ts * 0.5 : 0) };
                    });
                    line('anime', 'Аниме для вас (' + siteLabel() + ')', diversify(scored, 100));
                }
                else if (animeOn) {
                    var animeCards = diversify(all.filter(function (e) { return kindOf(e.card) === 'anime'; }), 100);
                    if (animeCards.length < 12) animeCards = mergeUnique(animeCards, rerank(results(extra.anime_pop), profile, excl));
                    line('anime', 'Аниме для вас', animeCards);
                }

                if (flag('because', true)) {
                    seedRes.filter(function (sr) { return sr.recs.length || sr.similar.length; }).slice(0, 3).forEach(function (sr) {
                        var cards = rerank(sr.recs.concat(sr.similar), profile, excl, 0.4).filter(animeOk);
                        line('because_' + sr.seed.key, 'Потому что вы смотрели «' + titleOf(sr.seed.card) + '»', cards);
                    });
                }

                if (extra.gems) line('gems', 'Скрытые жемчужины в ваших жанрах', rerank(results(extra.gems), profile, excl, 0.3));
                if (extra.tv_genre) line('tv_genre', 'Сильные сериалы в ваших жанрах', rerank(results(extra.tv_genre), profile, excl, 0.5));
            }
            else {
                line('pop_movie', 'Хиты года', rerank(results(extra.pop_movie), profile, excl));
                line('top_movie', 'Лучшие фильмы всех времён', rerank(results(extra.top_movie), profile, excl));
                line('top_tv', 'Лучшие сериалы', rerank(results(extra.top_tv), profile, excl));
                if (animeOn) line('anime_pop', 'Популярное аниме', rerank(results(extra.anime_pop), profile, excl));
            }

            if (siteMode) {
                var siteCards = function (n) {
                    return results(extra[n]).filter(function (c) { return passes(c, excl); }).map(decorate);
                };
                line('al_latest', 'AniLibria: свежие серии', siteCards('al_latest'), { mode: 'site', site: 'al', sort: 'FRESH_AT_DESC' });
                line('jut_new', 'Jut.su: новое на сайте', siteCards('jut_new'), { mode: 'site', site: 'jut', list: 'order-by-add' });
                line('jut_ongoing', 'Jut.su: онгоинги', siteCards('jut_ongoing'), { mode: 'site', site: 'jut', list: 'ongoing' });
                line('al_top', 'AniLibria: лучшее по рейтингу', siteCards('al_top'), { mode: 'site', site: 'al', sort: 'RATING_DESC' });
            }
            else if (animeOn) line('anime_season', 'Аниме: новинки сезона', rerank(results(extra.anime_season), profile, excl, 0.4));

            line('trending', profile.empty ? 'В тренде на этой неделе' : 'Тренды недели под ваш вкус', rerank(results(extra.trending), profile, excl, 0.8).filter(animeOk));

            memory.sitePool = sitePool;
            memory.lists = extend(memory.lists, lists);
            memory.main = lines;
            memory.signature = signature;
            memory.time = Date.now();
            memory.empty = profile.empty;

            done(lines);
        });
    }

    // ------------------------------------------------------------------
    // «Похожее» для конкретного тайтла
    // ------------------------------------------------------------------

    function buildSimilar(type, id, done) {
        var lid = 'sim_' + type + '_' + id;
        if (memory.lists[lid]) return done(memory.lists[lid]);

        tmdb(type + '/' + id, {}, function (src) {
            var srcG = canon(genreIds(src));
            var srcAnime = isAnime(src);
            runAll([
                function (c) { tmdb(type + '/' + id + '/recommendations', { page: 1 }, c); },
                function (c) { tmdb(type + '/' + id + '/recommendations', { page: 2 }, c); },
                function (c) { tmdb(type + '/' + id + '/similar', { page: 1 }, c); },
                function (c) { tmdb(type + '/' + id + '/similar', { page: 2 }, c); }
            ], 4, function (r) {
                var sig = collectSignals();
                var profile = buildProfile(sig);
                var excl = extend({}, sig.exclude);
                excl[type + '_' + id] = 1;

                var cand = {};
                [[results(r[0]).concat(results(r[1])), 1], [results(r[2]).concat(results(r[3])), 0.5]].forEach(function (pair) {
                    var list = pair[0], len = list.length;
                    list.forEach(function (c, i) {
                        if (!passes(c, excl)) return;
                        var k = keyOf(c);
                        var e = cand[k] || (cand[k] = { card: c, base: 0 });
                        e.base += pair[1] * (1 - i / (len + 10));
                    });
                });

                var arr = values(cand).map(function (e) {
                    var g = canon(genreIds(e.card));
                    var overlap = 0;
                    g.forEach(function (x) { if (srcG.indexOf(x) >= 0) overlap++; });
                    overlap = srcG.length ? overlap / srcG.length : 0;
                    var s = e.base + overlap * 0.6 + quality(e.card) * 0.4 + affinity(e.card, profile) * 0.2;
                    if (e.card.original_language && e.card.original_language === src.original_language) s += 0.1;
                    s += (isAnime(e.card) === srcAnime) ? 0.25 : -0.35;
                    if (memory.sitePool && memory.sitePool[keyOf(e.card)]) s += 0.3;
                    return { c: e.card, s: s };
                }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return decorate(x.c); });

                memory.lists[lid] = arr;
                done(arr);
            });
        });
    }

    // ------------------------------------------------------------------
    // Умный поиск (конструктор discover)
    // ------------------------------------------------------------------

    function defaultSearch() { return { kind: 'movie', genre: 0, period: 'any', rating: 0, sort: 'popularity' }; }
    var searchState = defaultSearch();

    function genresFor(kind) {
        if (kind === 'tv' || kind === 'anime') return GENRES.filter(function (g) { return g.id !== 16 && toTv(g.id); });
        if (kind === 'anime_movie' || kind === 'cartoon') return GENRES.filter(function (g) { return g.id !== 16; });
        return GENRES;
    }

    function buildDiscover(s) {
        var isTv = s.kind === 'tv' || s.kind === 'anime';
        var path = 'discover/' + (isTv ? 'tv' : 'movie');
        var dateKey = isTv ? 'first_air_date' : 'primary_release_date';
        var today = isoDate(0);
        var params = { include_adult: 'false' };
        var genres = [];
        var parts = [labelOf(KINDS, s.kind)];

        if (s.kind === 'anime' || s.kind === 'anime_movie') { genres.push(16); params.with_original_language = 'ja'; }
        if (s.kind === 'cartoon') genres.push(16, 10751);
        if (s.genre) {
            var g = isTv ? toTv(s.genre) : s.genre;
            if (g && genres.indexOf(g) < 0) genres.push(g);
            parts.push(genreName(s.genre));
        }
        if (genres.length) params.with_genres = genres.join(',');

        var per = null;
        PERIODS.forEach(function (p) { if (p.id === s.period) per = p; });
        var to = null;
        if (per && per.id === 'new') { params[dateKey + '.gte'] = isoDate(-365); to = today; }
        else if (per) {
            if (per.from) params[dateKey + '.gte'] = per.from;
            if (per.to) to = per.to;
        }
        if (per && per.id !== 'any') parts.push(per.title);

        if (s.rating) { params['vote_average.gte'] = s.rating; parts.push('★ ' + s.rating + '+'); }

        if (s.sort === 'rating') { params.sort_by = 'vote_average.desc'; params['vote_count.gte'] = isTv ? 150 : 300; }
        else if (s.sort === 'new') { params.sort_by = dateKey + '.desc'; params['vote_count.gte'] = 5; if (!to || to > today) to = today; }
        else if (s.sort === 'votes') { params.sort_by = 'vote_count.desc'; }
        else { params.sort_by = 'popularity.desc'; params['vote_count.gte'] = s.sort === 'random' ? 100 : 20; }

        if (s.rating && !params['vote_count.gte']) params['vote_count.gte'] = 50;
        if (to) params[dateKey + '.lte'] = to;

        return { mode: 'discover', path: path, params: params, random: s.sort === 'random', title: 'Поиск: ' + parts.join(' · ') };
    }

    function openSearch() {
        var prev = currentController();

        function back() { Lampa.Controller.toggle(prev); }
        function later(fn) { setTimeout(fn, 10); }

        function choose(title, list, current, set) {
            Lampa.Select.show({
                title: title,
                items: list.map(function (o) { return { title: o.title, selected: o.id === current, value: o.id }; }),
                onBack: function () { later(root); },
                onSelect: function (a) { set(a.value); later(root); }
            });
        }

        function moods() {
            Lampa.Select.show({
                title: 'Подборки по настроению',
                items: MOODS.map(function (m, i) { return { title: m.title, value: i }; }),
                onBack: function () { later(root); },
                onSelect: function (a) {
                    var m = MOODS[a.value];
                    var params = extend({ include_adult: 'false' }, m.params);
                    if (m.dynamic === 'fresh') { params['primary_release_date.gte'] = isoDate(-150); params['primary_release_date.lte'] = isoDate(0); }
                    openList(m.title, { mode: 'discover', path: m.path, params: params });
                }
            });
        }

        function alMenu() {
            var items = AL_SORTS.map(function (o) { return { title: o.title, sort: o.id, genre: 0 }; })
                .concat(AL_GENRES.map(function (g) { return { title: 'Жанр: ' + g[1], subtitle: 'по рейтингу', sort: 'RATING_DESC', genre: g[0] }; }));
            Lampa.Select.show({
                title: 'Каталог AniLibria',
                items: items,
                onBack: function () { later(root); },
                onSelect: function (a) {
                    openList('AniLibria: ' + a.title.replace('Жанр: ', ''), { mode: 'site', site: 'al', sort: a.sort, genre: a.genre });
                }
            });
        }

        function jutMenu() {
            Lampa.Select.show({
                title: 'Каталог Jut.su',
                items: JUT_LISTS.map(function (j, i) { return { title: (i > 1 ? 'Жанр: ' : '') + j[1], list: j[0], name: j[1] }; }),
                onBack: function () { later(root); },
                onSelect: function (a) { openList('Jut.su: ' + a.name, { mode: 'site', site: 'jut', list: a.list }); }
            });
        }

        function root() {
            var s = searchState;
            Lampa.Select.show({
                title: 'Умный поиск',
                items: [
                    { title: 'Подборки по настроению', subtitle: 'Готовые сценарии на вечер', act: 'mood' },
                    { title: 'Каталог AniLibria', subtitle: 'Свежие серии, рейтинг, жанры', act: 'al' },
                    { title: 'Каталог Jut.su', subtitle: 'Новое, онгоинги, жанры', act: 'jut' },
                    { title: 'Тип: ' + labelOf(KINDS, s.kind), act: 'kind' },
                    { title: 'Жанр: ' + (s.genre ? genreName(s.genre) : 'Любой'), act: 'genre' },
                    { title: 'Годы: ' + labelOf(PERIODS, s.period), act: 'period' },
                    { title: 'Рейтинг: ' + labelOf(RATINGS, s.rating), act: 'rating' },
                    { title: 'Сортировка: ' + labelOf(SORTS, s.sort), act: 'sort' },
                    { title: 'Показать результаты', subtitle: 'Открыть подборку по выбранным фильтрам', act: 'go' },
                    { title: 'Сбросить фильтры', act: 'reset' }
                ],
                onBack: back,
                onSelect: function (a) {
                    if (a.act === 'mood') later(moods);
                    else if (a.act === 'al') later(alMenu);
                    else if (a.act === 'jut') later(jutMenu);
                    else if (a.act === 'kind') later(function () {
                        choose('Тип', KINDS, s.kind, function (v) {
                            s.kind = v;
                            if (s.genre && !genresFor(v).some(function (g) { return g.id === s.genre; })) s.genre = 0;
                        });
                    });
                    else if (a.act === 'genre') later(function () {
                        choose('Жанр', [{ id: 0, title: 'Любой' }].concat(genresFor(s.kind)), s.genre, function (v) { s.genre = v; });
                    });
                    else if (a.act === 'period') later(function () { choose('Годы', PERIODS, s.period, function (v) { s.period = v; }); });
                    else if (a.act === 'rating') later(function () { choose('Рейтинг', RATINGS, s.rating, function (v) { s.rating = v; }); });
                    else if (a.act === 'sort') later(function () { choose('Сортировка', SORTS, s.sort, function (v) { s.sort = v; }); });
                    else if (a.act === 'reset') { searchState = defaultSearch(); later(root); }
                    else if (a.act === 'go') {
                        var d = buildDiscover(s);
                        openList(d.title, d);
                    }
                }
            });
        }

        root();
    }

    // ------------------------------------------------------------------
    // Загрузка страниц списков
    // ------------------------------------------------------------------

    function shuffle(a) {
        for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
        return a;
    }

    function loadList(object, page, ok, fail) {
        var p = object.smartrec || {};
        page = page || 1;

        function slice(arr) {
            arr = arr || [];
            var total = Math.max(1, Math.ceil(arr.length / PAGE));
            var res = arr.slice((page - 1) * PAGE, page * PAGE);
            if (!res.length) return fail();
            ok({ results: res, page: page, total_pages: total });
        }

        if (p.mode === 'list') {
            if (memory.lists[p.id]) return slice(memory.lists[p.id]);
            return buildMain(function () { slice(memory.lists[p.id]); }, true);
        }

        if (p.mode === 'similar') return buildSimilar(p.type, p.id, slice);

        if (p.mode === 'site') {
            var exclSite = collectSignals().exclude;
            var fetcher = p.site === 'al'
                ? function (cb) { alCatalog(p.sort || 'FRESH_AT_DESC', p.genre || 0, page, cb); }
                : function (cb) { jutPage(p.list || 'order-by-add', page, function (items) { cb(items, items.length >= 20 ? page + 1 : page); }); };
            return fetcher(function (items, totalPages) {
                if (!items.length) return fail();
                resolveAll(items, function (cards) {
                    var res = cards.filter(function (c) { return passes(c, exclSite); }).map(decorate);
                    if (!res.length && page === 1) return fail();
                    ok({ results: res, page: page, total_pages: Math.max(page, totalPages || page) });
                });
            });
        }

        if (p.mode === 'discover') {
            var excl = collectSignals().exclude;
            var fetchPage = function (realPage) {
                tmdb(p.path, extend({}, p.params, { page: realPage }), function (json) {
                    var res = results(json).filter(function (c) { return passes(c, excl); }).map(decorate);
                    if (p.random) shuffle(res);
                    if (!res.length && page === 1) return fail();
                    var totalPages = Math.min(json.total_pages || 1, 500) - (p.offset || 0);
                    ok({ results: res, page: page, total_pages: Math.max(1, totalPages) });
                });
            };

            if (p.random && p.offset === undefined) {
                return tmdb(p.path, extend({}, p.params, { page: 1 }), function (json) {
                    var tp = Math.min(json.total_pages || 1, 25);
                    p.offset = Math.floor(Math.random() * tp);
                    fetchPage(page + p.offset);
                });
            }
            return fetchPage(page + (p.offset || 0));
        }

        fail();
    }

    // ------------------------------------------------------------------
    // Компоненты Lampa
    // ------------------------------------------------------------------

    function currentController() {
        try { return Lampa.Controller.enabled().name || 'content'; } catch (e) { return 'content'; }
    }

    function openList(title, params) {
        Lampa.Activity.push({
            url: '',
            title: title,
            component: P + '_list',
            source: 'tmdb',
            page: 1,
            smartrec: params
        });
    }

    function openMain() {
        Lampa.Activity.push({
            url: '',
            title: 'Рекомендации для вас',
            component: P + '_main',
            source: 'tmdb',
            page: 1
        });
    }

    // ---------------------------------------------------------------------------
    // Пометки «Смотрели» и «Открывали» на карточках и сериях
    // ---------------------------------------------------------------------------
    function createMarks(pid) {
      var KEY = pid + '_marks';
      var LIMIT = 500;
      var cls = pid.replace(/_/g, '-');
      var all = null;
      var bound = {};
      var saveTimer = null;
      var drawTimer = null;

      function load() {
        if (!all) {
          all = Lampa.Storage.get(KEY, '{}');
          if (!all || typeof all !== 'object' || all instanceof Array) all = {};
        }
        return all;
      }

      function stamp(e) { return Math.max(e.o || 0, e.p || 0, e.w || 0); }

      function save() {
        clearTimeout(saveTimer);
        saveTimer = null;
        var map = load(), ids = [];
        for (var id in map) if (map.hasOwnProperty(id)) ids.push(id);
        if (ids.length > LIMIT) {
          // Скрытые карточки не удаляются при чистке старых пометок
          ids.sort(function (a, b) { return (map[b].x ? 1 : 0) - (map[a].x ? 1 : 0) || stamp(map[b]) - stamp(map[a]); });
          for (var i = LIMIT; i < ids.length; i++) delete map[ids[i]];
        }
        Lampa.Storage.set(KEY, map);
        redraw();
      }

      function entry(id) {
        var map = load();
        if (!map.hasOwnProperty(id)) map[id] = {};
        return map[id];
      }

      function percent(hash) {
        if (!hash || !Lampa.Timeline || typeof Lampa.Timeline.view !== 'function') return 0;
        var view = Lampa.Timeline.view(hash);
        return view && view.percent ? Math.min(100, Math.max(0, Math.round(view.percent))) : 0;
      }

      function safe(s) {
        return String(s === null || s === undefined ? '' : s).replace(/[<>"'\x26]/g, function (c) { return '\x26#' + c.charCodeAt(0) + ';'; });
      }

      function cardInner(id) {
        var map = load();
        var e = map.hasOwnProperty(id) ? map[id] : null;
        if (!e) return '';
        if (e.x) return '<b class="no">Не нравится</b>';
        if (e.w) return '<b class="on">Просмотрено</b>' + (e.l ? '<span>' + safe(e.l) + '</span>' : '');
        if (!e.h) return '<b>Открывали</b>';
        var p = percent(e.h);
        return '<b class="on">' + (p >= 90 ? 'Просмотрено' : p > 0 ? 'Смотрели ' + p + '%' : 'Начинали') + '</b>' +
          (e.l ? '<span>' + safe(e.l) + '</span>' : '') +
          (p > 0 ? '<i style="width:' + p + '%"></i>' : '');
      }

      function rowInner(id, hash) {
        var map = load();
        var e = map.hasOwnProperty(id) ? map[id] : {};
        var p = percent(hash);
        if (p >= 90) return 'Просмотрено';
        if (e.l && String(e.h) === String(hash)) return 'Вы остановились здесь' + (p > 0 ? ' — ' + p + '%' : '');
        if (p > 0) return 'Смотрели ' + p + '%';
        return e.e && e.e.indexOf(String(hash)) !== -1 ? 'Открывали' : '';
      }

      function draw() {
        drawTimer = null;
        // Неактивные экраны Lampa держит вне документа
        var layers = [document];
        if (Lampa.Activity && typeof Lampa.Activity.renderLayers === 'function') {
          layers = layers.concat(Lampa.Activity.renderLayers());
        }
        for (var i = 0; i < layers.length; i++) {
          $(layers[i]).find('.' + cls + '-mark').each(function () {
            var html = cardInner(this.getAttribute('data-mark'));
            if (this.__mark !== html) { this.__mark = html; this.innerHTML = html; }
          });
          $(layers[i]).find('.' + cls + '-rowmark').each(function () {
            var text = rowInner(this.getAttribute('data-mark'), this.getAttribute('data-hash'));
            if (this.textContent !== text) this.textContent = text;
          });
        }
      }

      function redraw() { if (!drawTimer) drawTimer = setTimeout(draw, 60); }

      function played(id, hash, label) {
        if (!id) return;
        var e = entry(id);
        hash = String(hash || '');
        e.p = new Date().getTime();
        e.h = hash || e.h || '0';
        e.l = label || '';
        delete e.i;
        if (hash) {
          if (!e.e) e.e = [];
          if (e.e.indexOf(hash) === -1) e.e.push(hash);
          if (e.e.length > 300) e.e.shift();
        }
        save();
      }

      function onPlayer(e) {
        var data = e && e.data ? e.data : e;
        var hash = data && data.timeline && data.timeline.hash;
        var b = hash && bound.hasOwnProperty(String(hash)) ? bound[String(hash)] : null;
        if (b) played(b.id, hash, b.label);
      }

      function listen() {
        $('head').append('<style>' +
          '.' + cls + '-mark{position:absolute;left:0;right:0;bottom:0;padding:.45em .55em .5em;background:rgba(0,0,0,.82);color:#fff;font-size:.85em;line-height:1.25;text-align:left;z-index:2;}' +
          '.' + cls + '-mark:empty,.' + cls + '-rowmark:empty{display:none;}' +
          '.' + cls + '-mark b{display:block;font-weight:600;opacity:.85;}' +
          '.' + cls + '-mark b.on{color:#ffa726;opacity:1;}' +
          '.' + cls + '-mark b.no{color:#ff6b6b;opacity:1;}' +
          '.' + cls + '-mark span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
          '.' + cls + '-mark i{position:absolute;left:0;bottom:0;height:.25em;background:#ffa726;}' +
          '.' + cls + '-rowmark{margin-top:.25em;font-size:.9em;font-weight:600;color:#ffa726;}' +
          '.focus .' + cls + '-rowmark{color:#b34700;}' +
          '</style>');
        if (Lampa.Player && Lampa.Player.listener) {
          Lampa.Player.listener.follow('create', onPlayer);
          Lampa.Player.listener.follow('start', onPlayer);
          Lampa.Player.listener.follow('external', onPlayer);
        }
        Lampa.Listener.follow('state:changed', function (e) { if (e && e.target === 'timeline') redraw(); });
        Lampa.Listener.follow('activity', redraw);
      }

      return {
        listen: listen,
        played: played,
        // Номер из адреса страницы: не зависит от зеркала сайта
        key: function (url) {
          var path = String(url || '').replace(/^(https?:)?\/\/[^\/]+/i, '').split(/[?#]/)[0];
          var num = path.match(/\/(\d+)-[^\/]*$/);
          return num ? num[1] : path;
        },
        opened: function (id) {
          if (!id) return;
          entry(id).o = new Date().getTime();
          save();
        },
        // Связывает серию с карточкой, чтобы узнать её при запуске плеера
        bind: function (id, hash, label) {
          if (!id || !hash) return;
          bound[String(hash)] = { id: id, label: label || '' };
          var e = load().hasOwnProperty(id) ? all[id] : null;
          if (percent(hash) > 0 && (!e || !e.h || e.i)) {
            // Просмотр начался до появления пометок
            e = entry(id);
            e.h = String(hash);
            e.l = label || '';
            e.i = 1;
            if (!e.p) e.p = new Date().getTime();
            if (!saveTimer) saveTimer = setTimeout(save, 50);
          }
        },
        // Отметка «Просмотрено» вручную
        isWatched: function (id) {
          var map = load();
          return !!(id && map.hasOwnProperty(id) && map[id].w);
        },
        setWatched: function (id, on) {
          if (!id) return;
          var e = entry(id);
          if (on) {
            e.w = new Date().getTime();
            if (!e.o) e.o = e.w;
          } else delete e.w;
          save();
        },
        // Данные карточки для истории, рекомендаций и проверки новых серий
        remember: function (id, card) {
          if (!id || !card) return;
          var e = entry(id), c = e.c || {};
          for (var k in card) if (card.hasOwnProperty(k) && card[k] !== undefined) c[k] = card[k];
          e.c = c;
          save();
        },
        card: function (id) {
          var map = load();
          return id && map.hasOwnProperty(id) && map[id].c ? map[id].c : null;
        },
        history: function () {
          var map = load(), list = [];
          for (var id in map) {
            if (!map.hasOwnProperty(id)) continue;
            var e = map[id];
            if (!e.c || e.x) continue;
            list.push({ id: id, card: e.c, time: stamp(e), watched: !!(e.w || e.h), entry: e });
          }
          list.sort(function (a, b) { return b.time - a.time; });
          return list;
        },
        clearHistory: function () {
          var map = load();
          for (var id in map) {
            if (!map.hasOwnProperty(id) || map[id].x) continue;
            delete map[id];
          }
          save();
        },
        disliked: function (id) {
          var map = load();
          return !!(id && map.hasOwnProperty(id) && map[id].x);
        },
        dislike: function (id, title, on) {
          if (!id) return;
          var e = entry(id);
          if (on) {
            e.x = new Date().getTime();
            if (title) e.t = String(title);
          } else delete e.x;
          save();
        },
        hidden: function () {
          var map = load(), list = [];
          for (var id in map) if (map.hasOwnProperty(id) && map[id].x) list.push({ id: id, title: map[id].t || '', time: map[id].x });
          list.sort(function (a, b) { return b.time - a.time; });
          return list;
        },
        // Меню по долгому нажатию на карточку
        menu: function (id, title, after, card) {
          var self = this, off = this.disliked(id), seen = this.isWatched(id);
          Lampa.Select.show({
            title: title || 'Карточка',
            items: [
              { title: seen ? 'Снять отметку «Просмотрено»' : 'Отметить просмотренным', act: 'watched' },
              { title: off ? 'Вернуть в каталог' : 'Не нравится', subtitle: off ? 'Снова показывать в каталоге' : 'Больше не показывать в каталоге', act: 'dislike' }
            ],
            onSelect: function (it) {
              Lampa.Controller.toggle('content');
              if (it.act === 'watched') {
                if (card) self.remember(id, card);
                self.setWatched(id, !seen);
                Lampa.Noty.show(seen ? 'Отметка снята' : 'Отмечено как просмотренное');
                if (after) after(false);
                return;
              }
              self.dislike(id, title, !off);
              Lampa.Noty.show(off ? 'Возвращено в каталог' : 'Скрыто из каталога. Вернуть можно кнопкой «Скрытые»');
              if (after) after(!off);
            },
            onBack: function () { Lampa.Controller.toggle('content'); }
          });
        },
        hiddenMenu: function (after) {
          var self = this, list = this.hidden(), items = [];
          if (!list.length) return Lampa.Noty.show('Скрытых карточек нет');
          for (var i = 0; i < list.length; i++) items.push({ title: list[i].title || 'Без названия', subtitle: 'Вернуть в каталог', id: list[i].id });
          Lampa.Select.show({
            title: 'Скрытые («Не нравится»)',
            items: items,
            onSelect: function (it) {
              self.dislike(it.id, '', false);
              Lampa.Controller.toggle('content');
              Lampa.Noty.show('Возвращено в каталог');
              if (after) after();
            },
            onBack: function () { Lampa.Controller.toggle('content'); }
          });
        },
        cardHtml: function (id) { return id ? '<div class="' + cls + '-mark" data-mark="' + safe(id) + '">' + cardInner(id) + '</div>' : ''; },
        rowHtml: function (id, hash) {
          return id ? '<div class="' + cls + '-rowmark" data-mark="' + safe(id) + '" data-hash="' + safe(hash) + '">' + safe(rowInner(id, hash)) + '</div>' : '';
        }
      };
    }

    var marks = createMarks(P);

    // «Просмотрено»: пометка на карточке и список Lampa «Просмотрено» (учитывается в рекомендациях)
    function toggleWatched(card) {
        if (!card || !card.id) return false;
        var key = keyOf(card), on = !marks.isWatched(key);
        marks.setWatched(key, on);
        try {
            if (Lampa.Favorite) {
                if (on) Lampa.Favorite.add('viewed', card);
                else Lampa.Favorite.remove('viewed', card);
            }
        } catch (e) { }
        resetCache();
        noty(on ? '«' + titleOf(card) + '» отмечено как просмотренное' : 'Отметка «Просмотрено» снята');
        return on;
    }

    // Уведомление о новой серии или сезоне: всплывает и остаётся в колокольчике Lampa
    function smartrecNotify(key, title, text, poster, extra) {
      try { Lampa.Noty.show(title + ': ' + text); } catch (e) {}
      if (!Lampa.Notice || typeof Lampa.Notice.pushNotice !== 'function') return;
      var n = { id: 'smartrec_' + key, from: 'lampa', title: title, text: text, time: new Date().getTime() };
      if (poster) n.poster = poster;
      if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) n[k] = extra[k];
      try { Lampa.Notice.pushNotice('lampa', n, function () {}, function () {}); } catch (e2) {}
    }

    // Проверка новинок не чаще раза в 4 часа
    function smartrecCheckDue(key) {
      var last = parseInt(Lampa.Storage.get(key, '0'), 10) || 0;
      var now = new Date().getTime();
      if (now - last < 4 * 3600 * 1000) return false;
      Lampa.Storage.set(key, String(now));
      return true;
    }

    // Новые сезоны и серии у сериалов, которые смотрели или добавили в закладки
    function checkUpdates() {
        if (!smartrecCheckDue('smartrec_updates_check')) return;
        var seen = {}, list = [];
        function add(card) {
            if (!card || !card.id || mediaType(card) !== 'tv' || seen[card.id] || list.length >= 20) return;
            seen[card.id] = 1;
            list.push(card);
        }
        marks.history().forEach(function (h) {
            var m = String(h.id).match(/^tv_(\d+)$/);
            if (m && h.watched) add({ id: parseInt(m[1], 10), name: (h.card && h.card.name) || '', media_type: 'tv' });
        });
        ['look', 'continued', 'book', 'like', 'history'].forEach(function (t) { favList(t).slice(0, 30).forEach(add); });
        getLog().forEach(function (l) { if (l.type === 'tv') add(logToCard(l)); });

        var state = sget('seasons', {});
        if (!state || typeof state !== 'object' || Array.isArray(state)) state = {};
        var i = 0;
        function next() {
            if (i >= list.length) { sset('seasons', state); return; }
            var c = list[i++];
            tmdb('tv/' + c.id, {}, function (tv) {
                if (tv && tv.id) {
                    var ns = parseInt(tv.number_of_seasons, 10) || 0;
                    var last = tv.last_episode_to_air || null;
                    var le = last ? last.season_number + '-' + last.episode_number : '';
                    var old = state[tv.id];
                    var card = { id: tv.id, name: tv.name, original_name: tv.original_name, poster_path: tv.poster_path,
                        first_air_date: tv.first_air_date, number_of_seasons: ns, source: 'tmdb' };
                    var poster = tv.poster_path ? Lampa.TMDB.image('t/p/w300' + tv.poster_path) : '';
                    if (old && old.ns && ns > old.ns) {
                        smartrecNotify(tv.id + '_s' + ns, tv.name, 'Вышел ' + ns + ' сезон', poster, { card: card, method: 'tv' });
                    } else if (old && old.le && le && le !== old.le) {
                        smartrecNotify(tv.id + '_e' + le, tv.name, 'Вышла новая серия: ' + last.season_number + ' сезон, ' + last.episode_number + ' серия', poster, { card: card, method: 'tv' });
                    }
                    state[tv.id] = { ns: ns, le: le };
                }
                setTimeout(next, 300);
            });
        }
        next();
    }


    function markCards(comp) {
        var box = comp.render();
        var root = box && box.jquery ? box[0] : box;
        var timer = null;
        function run() {
            timer = null;
            $(root).find('.card').each(function () {
                var c = this.card_data;
                var view = $(this).find('.card__view');
                if (!c || !c.id || !view.length || view.find('.' + P + '-mark').length) return;
                view.append(marks.cardHtml(keyOf(c)));
            });
        }
        if (!root || !window.MutationObserver) return;
        // Lampa добавляет карточки постепенно, по мере прокрутки
        var watch = new MutationObserver(function () { if (!timer) timer = setTimeout(run, 80); });
        watch.observe(root, { childList: true, subtree: true });
        var destroy = comp.destroy;
        comp.destroy = function () { watch.disconnect(); clearTimeout(timer); return destroy.apply(this, arguments); };
        run();
    }

    // Запуск видео из карточки фильма любым источником
    function markPlayed(e) {
        var data = e && e.data ? e.data : e;
        var act = Lampa.Activity.active() || {};
        var movie = (data && data.card) || act.movie || act.card;
        if (!movie || !movie.id) return;
        var src = act.source || movie.source;
        if (src && src !== 'tmdb' && src !== 'cub') return;
        marks.played(keyOf(movie), data && data.timeline && data.timeline.hash, '');
    }

    // Пункт «Не нравится» в меню карточки Lampa (долгое нажатие ОК)
    function addDislikeMenu() {
        var item = {
            type: 'video',
            version: VERSION,
            name: 'Не нравится',
            subtitle: 'Убрать из рекомендаций. Повторно — вернуть',
            onContextMenu: function () { return { name: 'Не нравится', description: '' }; },
            onContextLauch: function (card) {
                if (!card || !card.id) return;
                var type = mediaType(card);
                var now = toggleBlock(card, type);
                noty(now ? '«' + titleOf(card) + '» больше не будет в рекомендациях' : '«' + titleOf(card) + '» снова в рекомендациях');
            }
        };
        if (!Lampa.Manifest) return;
        if (Array.isArray(Lampa.Manifest.plugins)) Lampa.Manifest.plugins.push(item);
        else if (Lampa.Manifest.plugins && typeof Lampa.Manifest.plugins === 'object') Lampa.Manifest.plugins = [Lampa.Manifest.plugins, item];
        else Lampa.Manifest.plugins = item;
    }

    // Пункт «Просмотрено» в меню карточки Lampa
    function addWatchedMenu() {
        var item = {
            type: 'video',
            version: VERSION,
            name: 'Просмотрено (SmartRec)',
            subtitle: 'Отметить просмотренным. Повторно — снять отметку',
            onContextMenu: function () { return { name: 'Просмотрено (SmartRec)', description: '' }; },
            onContextLauch: function (card) { toggleWatched(card); }
        };
        if (!Lampa.Manifest) return;
        if (Array.isArray(Lampa.Manifest.plugins)) Lampa.Manifest.plugins.push(item);
    }

    function MainComponent(object) {
        var comp = new Lampa.InteractionMain(object);

        comp.create = function () {
            var self = this;
            this.activity.loader(true);
            markCards(comp);
            buildMain(function (lines) {
                if (lines.length) {
                    self.build(lines);
                    if (memory.empty && !object.__hinted) {
                        object.__hinted = true;
                        noty('Отмечайте «Нравится» и добавляйте в закладки — рекомендации станут точнее');
                    }
                }
                else self.empty();
            });
            return this.render();
        };

        comp.onMore = function (data) {
            if (data && data.smartrec) openList(data.title, data.smartrec);
        };

        return comp;
    }

    function ListComponent(object) {
        var comp = new Lampa.InteractionCategory(object);

        comp.create = function () {
            this.activity.loader(true);
            markCards(comp);
            loadList(object, 1, this.build.bind(this), this.empty.bind(this));
            return this.render();
        };

        comp.nextPageReuest = function (obj, resolve, reject) {
            loadList(obj, obj.page, resolve.bind(comp), reject.bind(comp));
        };

        return comp;
    }

    // ------------------------------------------------------------------
    // Кнопка в карточке фильма / сериала
    // ------------------------------------------------------------------

    function fullMenu(movie, type) {
        var anime = isAnime(movie);
        var blocked = isBlocked(type, movie.id);
        var ctrl = currentController();

        Lampa.Select.show({
            title: titleOf(movie),
            items: [
                { title: 'Похожие тайтлы', subtitle: 'Рекомендации TMDB + совпадение жанров + ваш вкус', act: 'similar' },
                { title: anime ? 'Лучшее аниме этих жанров' : 'Лучшее в этих жанрах', act: 'genre' },
                { title: marks.isWatched(type + '_' + movie.id) ? 'Снять отметку «Просмотрено»' : 'Отметить просмотренным', act: 'watched' },
                { title: blocked ? 'Вернуть в рекомендации' : 'Не нравится', subtitle: blocked ? '' : 'Больше не показывать в рекомендациях', act: 'block' },
                { title: 'Все мои рекомендации', act: 'main' }
            ],
            onBack: function () { Lampa.Controller.toggle(ctrl); },
            onSelect: function (a) {
                if (a.act === 'similar') {
                    openList('Похожее на «' + titleOf(movie) + '»', { mode: 'similar', type: type, id: movie.id });
                }
                else if (a.act === 'genre') {
                    var g = genreIds(movie);
                    var pick = anime ? [16].concat(g.filter(function (x) { return x !== 16; }).slice(0, 1)) : g.slice(0, 2);
                    var params = {
                        include_adult: 'false',
                        sort_by: 'vote_average.desc',
                        'vote_count.gte': type === 'movie' ? 500 : 200
                    };
                    if (pick.length) params.with_genres = pick.join(',');
                    if (anime) params.with_original_language = 'ja';
                    var names = (movie.genres || []).filter(function (x) { return pick.indexOf(x.id) >= 0; }).map(function (x) { return x.name; });
                    openList('Лучшее: ' + (names.join(', ') || 'жанр'), { mode: 'discover', path: 'discover/' + type, params: params });
                }
                else if (a.act === 'watched') {
                    var wc = extend({}, movie);
                    if (type === 'tv' && !wc.name) wc.name = titleOf(movie);
                    wc.media_type = type;
                    toggleWatched(wc);
                    setTimeout(function () { Lampa.Controller.toggle(ctrl); }, 10);
                }
                else if (a.act === 'block') {
                    var now = toggleBlock(movie, type);
                    noty(now ? 'Больше не будет в рекомендациях' : 'Возвращено в рекомендации');
                    setTimeout(function () { Lampa.Controller.toggle(ctrl); }, 10);
                }
                else if (a.act === 'main') openMain();
            }
        });
    }

    function listenFull() {
        Lampa.Listener.follow('full', function (e) {
            if (e.type !== 'complite') return;
            var movie = e.data && e.data.movie;
            if (!movie || !movie.id) return;
            var type = (e.object && (e.object.method === 'tv' || e.object.method === 'movie')) ? e.object.method : mediaType(movie);

            var src = e.object && e.object.source;
            if (!src || src === 'tmdb' || src === 'cub') {
                logView(movie, type);
                marks.opened(type + '_' + movie.id);
                marks.remember(type + '_' + movie.id, { id: movie.id, name: type === 'tv' ? titleOf(movie) : undefined, title: type === 'movie' ? titleOf(movie) : undefined, poster_path: movie.poster_path });
            }

            try {
                var render = e.object.activity.render();
                var box = render.find('.full-start-new__buttons');
                if (!box.length) box = render.find('.full-start__buttons');
                if (!box.length || box.find('.' + P + '-btn').length) return;

                if (flag('site_button', true)) addSource(render, movie, type);

                if (flag('full_button', true)) {
                    var btn = $('<div class="full-start__button selector ' + P + '-btn">' + ICON + '<span>Похожее</span></div>');
                    btn.on('hover:enter', function () { fullMenu(movie, type); });
                    box.append(btn);
                }

                var site = flag('site_button', true) ? siteLinks(movie, type) : [];
                if (site.length) {
                    var sbtn = $('<div class="full-start__button selector ' + P + '-btn ' + P + '-site">' + ICON_LINK + '<span>' + (site[0].run ? 'AniLibria' : 'На сайте') + '</span></div>');
                    sbtn.on('hover:enter', function () { siteMenu(siteLinks(movie, type)); });
                    box.append(sbtn);
                }
            } catch (err) {
                console.log('SmartRec', 'full button error', err);
            }
        });
    }

    // ------------------------------------------------------------------
    // Меню, настройки, стили
    // ------------------------------------------------------------------

    function addMenu() {
        var list = $('.menu .menu__list').eq(0);
        if (!list.length || list.find('[data-action="' + P + '"]').length) return;

        var rec = $('<li class="menu__item selector" data-action="' + P + '"><div class="menu__ico">' + ICON + '</div><div class="menu__text">Рекомендации</div></li>');
        var search = $('<li class="menu__item selector" data-action="' + P + '_search"><div class="menu__ico">' + ICON_SEARCH + '</div><div class="menu__text">Умный поиск</div></li>');

        rec.on('hover:enter', openMain);
        search.on('hover:enter', openSearch);

        var anchor = list.find('[data-action="main"]');
        if (anchor.length) { anchor.after(search); anchor.after(rec); }
        else { list.append(rec); list.append(search); }
    }

    function addSettings() {
        if (!Lampa.SettingsApi) return;

        Lampa.SettingsApi.addComponent({ component: P, name: 'Умные рекомендации', icon: ICON });

        function trig(name, def, title, descr) {
            Lampa.SettingsApi.addParam({
                component: P,
                param: { name: P + '_' + name, type: 'trigger', 'default': def },
                field: { name: title, description: descr },
                onChange: resetCache
            });
        }
        function sel(name, vals, def, title, descr) {
            Lampa.SettingsApi.addParam({
                component: P,
                param: { name: P + '_' + name, type: 'select', values: vals, 'default': def },
                field: { name: title, description: descr },
                onChange: resetCache
            });
        }
        function btn(name, title, descr, fn) {
            Lampa.SettingsApi.addParam({
                component: P,
                param: { name: P + '_' + name, type: 'button' },
                field: { name: title, description: descr },
                onChange: fn
            });
        }

        trig('menu', true, 'Пункты в меню', '«Рекомендации» и «Умный поиск» в боковом меню (нужен перезапуск)');
        trig('full_button', true, 'Кнопка «Похожее» в карточке', 'Умный подбор похожих тайтлов и «не рекомендовать»');
        trig('site_button', true, 'Кнопка «AniLibria / На сайте» в карточке аниме', 'Серии AniLibria в плеере Lampa, страница Jut.su в браузере');
        trig('hide_watched', true, 'Скрывать уже известное', 'Не показывать то, что есть в истории, закладках и просмотренном');
        trig('anime', true, 'Разделы аниме', 'Отдельные подборки аниме и новинок сезона');
        sel('anime_source', { all: 'AniLibria + Jut.su', anilibria: 'AniLibria', jutsu: 'Jut.su', tmdb: 'TMDB' }, 'all', 'Источник аниме', 'Откуда брать аниме для подборок');
        Lampa.SettingsApi.addParam({
            component: P,
            param: { name: P + '_al_api', type: 'input', values: '', placeholder: AL_DEFAULT, 'default': AL_DEFAULT },
            field: { name: 'API AniLibria', description: 'Адрес API зеркала (по умолчанию ' + AL_DEFAULT + ')' },
            onChange: resetCache
        });
        Lampa.SettingsApi.addParam({
            component: P,
            param: { name: P + '_al_site', type: 'input', values: '', placeholder: AL_SITE_DEFAULT, 'default': AL_SITE_DEFAULT },
            field: { name: 'Сайт AniLibria', description: 'Зеркало для открытия сайта в браузере (по умолчанию ' + AL_SITE_DEFAULT + ')' },
            onChange: function () { }
        });
        Lampa.SettingsApi.addParam({
            component: P,
            param: { name: P + '_cors', type: 'input', values: '', placeholder: 'https://proxy/?url={url}', 'default': '' },
            field: { name: 'CORS-прокси для Jut.su', description: 'Нужен не на Android (webOS, Tizen, браузер). Адрес-префикс или шаблон с {url}' },
            onChange: resetCache
        });
        trig('because', true, '«Потому что вы смотрели…»', 'Подборки по конкретным тайтлам из вашей истории');
        sel('min_rating', { '0': 'Любой', '5': '5+', '6': '6+', '6.5': '6.5+', '7': '7+' }, '6', 'Минимальный рейтинг', 'Отсекать слабые тайтлы (если голосов достаточно)');
        sel('seeds', { '6': '6 (быстрее)', '10': '10', '15': '15', '20': '20 (точнее)' }, '10', 'Глубина анализа', 'Сколько тайтлов из вашей истории учитывать');
        btn('refresh', 'Обновить рекомендации', 'Пересчитать подборки заново', function () { resetCache(); cache = {}; textCache = {}; noty('Рекомендации будут пересчитаны'); });
        btn('clear_block', 'Очистить «Не нравится»', 'Вернуть все скрытые тайтлы', function () { getBlock().forEach(function (b) { marks.dislike(b.k, '', false); }); sset('block', []); resetCache(); noty('Список очищен'); });
        btn('clear_resolve', 'Очистить кэш аниме', 'Заново сопоставить тайтлы AniLibria / Jut.su с TMDB', function () { resolved = {}; sset('resolve', {}); textCache = {}; resetCache(); noty('Кэш аниме очищен'); });
        btn('clear_log', 'Очистить историю плагина', 'Сбросить лог открытых карточек', function () { sset('log', []); resetCache(); noty('История плагина очищена'); });
    }

    function addStyle() {
        var css = '.' + P + '-btn svg{width:1.6em;height:1.6em;}';
        $('head').append('<style id="' + P + '-style">' + css + '</style>');
    }

    function start() {
        if (window.__smartrec_started) return;
        window.__smartrec_started = true;

        if (!Lampa.InteractionMain || !Lampa.InteractionCategory) {
            console.log('SmartRec', 'Эта версия Lampa слишком старая (нет InteractionMain/InteractionCategory)');
            noty('SmartRec: обновите Lampa до свежей версии');
            return;
        }

        Lampa.Component.add(P + '_main', MainComponent);
        Lampa.Component.add(P + '_list', ListComponent);

        addStyle();
        marks.listen();
        // Рейтинг карточки остаётся поверх пометки
        $('head').append('<style>.' + P + '-mark ~ .card__vote,.card__view .card__vote{z-index:3;}.' + P + '-mark{padding-right:3.4em;}</style>');
        if (Lampa.Player && Lampa.Player.listener) Lampa.Player.listener.follow('create', markPlayed);
        addSettings();
        if (flag('menu', true)) addMenu();
        listenFull();
        addDislikeMenu();
        addWatchedMenu();
        setTimeout(checkUpdates, 25000);

        console.log('SmartRec', 'loaded', VERSION);
    }

    // Экспорт для отладки из консоли
    window.SmartRec = {
        version: VERSION,
        open: openMain,
        search: openSearch,
        reset: resetCache,
        _buildMain: buildMain,
        _buildSimilar: buildSimilar,
        _buildDiscover: buildDiscover,
        _loadList: loadList,
        _parseJut: parseJut,
        _cleanTitle: cleanTitle,
        _hasSeason: hasSeason
    };

    if (window.appready) start();
    else if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') start(); });
    }
})();
