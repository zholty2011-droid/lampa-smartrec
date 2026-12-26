/*
 * FilmLord for Lampa
 * Каталог FilmLord: фильмы, сериалы, мультфильмы, аниме, поиск и карточки.
 * Нативное воспроизведение запускается только при обнаружении прямого MP4/M3U8.
 * Версия 0.1.0
 */
(function () {
    'use strict';

    if (window.filmlord_lampa_plugin_ready) return;
    window.filmlord_lampa_plugin_ready = true;

    var BASE = 'https://filmlord.tv';
    var NAME = 'filmlord_lampa';
    var CSS = '.fl-card{width:calc(16.66% - 1.2em);margin:.6em;vertical-align:top;display:inline-block;cursor:pointer}.fl-card__img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;border-radius:.3em;background:#222}.fl-card__title{font-size:1.05em;line-height:1.25;margin-top:.4em;max-height:2.5em;overflow:hidden}.fl-card__meta{opacity:.65;font-size:.85em;margin-top:.2em}.fl-grid{padding:1em;display:flex;flex-wrap:wrap;align-content:flex-start}.fl-toolbar{padding:1em;display:flex;gap:.7em;flex-wrap:wrap}.fl-toolbar input{min-width:16em;max-width:34em;flex:1;background:rgba(127,127,127,.15);border:1px solid rgba(127,127,127,.3);border-radius:.3em;padding:.8em;color:inherit;font-size:1em}.fl-toolbar .selector{padding:.8em 1em}.fl-detail{padding:1.5em;display:flex;gap:1.5em;align-items:flex-start}.fl-detail__poster{width:22%;max-width:18em;border-radius:.4em}.fl-detail__body{flex:1;min-width:0}.fl-detail__desc{line-height:1.5;white-space:normal}.fl-detail__actions{display:flex;gap:.7em;flex-wrap:wrap;margin-top:1.2em}.fl-error{padding:2em;opacity:.8}@media(max-width:900px){.fl-card{width:calc(25% - 1.2em)}}@media(max-width:600px){.fl-card{width:calc(33.33% - 1.2em)}.fl-detail{display:block}.fl-detail__poster{width:42%;float:left;margin:0 1em 1em 0}}';

    function esc(s) { return String(s || '').replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
    function abs(url) { if (!url) return ''; if (/^https?:\/\//i.test(url)) return url; if (url.indexOf('//') === 0) return 'https:' + url; return BASE + (url.charAt(0) === '/' ? '' : '/') + url; }
    function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
    function parse(html) { return new DOMParser().parseFromString(html, 'text/html'); }
    function get(url, ok, fail) {
        var req = new Lampa.Reguest();
        req.timeout(20000);
        req.get(url, function (data) { ok(typeof data === 'string' ? data : (data && data.responseText) || ''); }, function (e) { if (fail) fail(e); });
        return req;
    }
    function requestUrl(object) {
        if (object.search) return BASE + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(object.search) + (object.page > 1 ? '&search_start=' + object.page : '');
        var path = object.path || '/';
        if (object.page && object.page > 1) path = path.replace(/\/$/, '') + '/page/' + object.page + '/';
        return abs(path);
    }
    function extractCards(doc) {
        var found = [], seen = {}, links = doc.querySelectorAll('a[href]');
        for (var i = 0; i < links.length; i++) {
            var a = links[i], href = abs(a.getAttribute('href'));
            if (!/filmlord\.tv\//i.test(href) || !/\.html(?:$|[?#])/i.test(href)) continue;
            var img = a.querySelector('img') || (a.parentNode && a.parentNode.querySelector ? a.parentNode.querySelector('img') : null);
            if (!img) continue;
            var title = clean(a.getAttribute('title') || img.getAttribute('alt') || a.textContent);
            if (!title || seen[href]) continue;
            var poster = abs(img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('src'));
            if (!poster) continue;
            seen[href] = true;
            var context = clean((a.parentNode && a.parentNode.parentNode ? a.parentNode.parentNode.textContent : a.parentNode.textContent));
            var year = (context.match(/\b(19|20)\d{2}\b/) || [])[0] || '';
            found.push({ title: title, url: href, poster: poster, year: year });
        }
        return found;
    }
    function textByLabel(doc, label) {
        var all = doc.querySelectorAll('li, p, .short-info, .film-info, .full-text, .description');
        for (var i = 0; i < all.length; i++) {
            var t = clean(all[i].textContent);
            if (t.toLowerCase().indexOf(label.toLowerCase()) === 0) return t;
        }
        return '';
    }
    function directSources(html, doc) {
        var urls = [], re = /(?:https?:)?\/\/[^\s"'<>\\]+?\.(?:mp4|m3u8)(?:\?[^\s"'<>\\]*)?/ig, m;
        while ((m = re.exec(html)) !== null) {
            var u = abs(m[0].replace(/&amp;/g, '&'));
            if (urls.indexOf(u) < 0) urls.push(u);
        }
        var nodes = doc.querySelectorAll('video source[src], video[src], a[href]');
        for (var i = 0; i < nodes.length; i++) {
            var u2 = abs(nodes[i].getAttribute('src') || nodes[i].getAttribute('href'));
            if (/\.(mp4|m3u8)(\?|$)/i.test(u2) && urls.indexOf(u2) < 0) urls.push(u2);
        }
        return urls;
    }

    function ListScreen(object) {
        var self = this, scroll, req, alive = true, page = object.page || 1, cards = [];
        var root = $('<div class="fl-screen"><div class="fl-toolbar"><input class="fl-search" type="text" placeholder="Поиск фильмов и сериалов"><div class="selector fl-do-search">Найти</div><div class="selector fl-movies">Фильмы</div><div class="selector fl-series">Сериалы</div><div class="selector fl-cartoons">Мультфильмы</div><div class="selector fl-anime">Аниме</div><div class="selector fl-latest">Главная</div><div class="selector fl-more">Следующая страница</div></div><div class="fl-grid"></div></div>');
        var grid = root.find('.fl-grid');
        function openCard(card) { Lampa.Activity.push({url: card.url, title: card.title, component: NAME + '_detail', item: card, page: 1}); }
        function draw(items, append) {
            if (!append) grid.empty();
            if (!items.length && !append) grid.html('<div class="fl-error">Не удалось найти карточки. Возможно, сайт изменил разметку или заблокировал запрос.</div>');
            items.forEach(function (item) {
                var el = $('<div class="fl-card selector"><img class="fl-card__img" loading="lazy"><div class="fl-card__title"></div><div class="fl-card__meta"></div></div>');
                el.find('img').attr('src', item.poster).attr('alt', item.title);
                el.find('.fl-card__title').text(item.title);
                el.find('.fl-card__meta').text(item.year || 'FilmLord');
                el.on('hover:enter', function () { openCard(item); });
                grid.append(el);
            });
        }
        function load(append) {
            if (req && req.clear) req.clear();
            self.activity.loader(true);
            req = get(requestUrl({search: object.search, path: object.path || '/', page: page}), function (html) {
                if (!alive) return;
                self.activity.loader(false);
                var items = extractCards(parse(html));
                cards = append ? cards.concat(items) : items;
                draw(items, append);
            }, function () { if (alive) { self.activity.loader(false); self.activity.empty(); } });
        }
        this.create = function () {
            scroll = new Lampa.Scroll({mask: true, over: true});
            scroll.append(root);
            root.find('.fl-do-search').on('hover:enter', function () { var q = clean(root.find('.fl-search').val()); if (q) Lampa.Activity.push({url: '', title: 'Поиск: ' + q, component: NAME + '_list', search: q, page: 1}); });
            root.find('.fl-search').on('keydown', function (e) { if (e.key === 'Enter') root.find('.fl-do-search').trigger('hover:enter'); });
            root.find('.fl-movies').on('hover:enter', function () { Lampa.Activity.push({url: BASE + '/movie/', title: 'FilmLord — фильмы', component: NAME + '_list', path: '/movie/', page: 1}); });
            root.find('.fl-series').on('hover:enter', function () { Lampa.Activity.push({url: BASE + '/tv-series/', title: 'FilmLord — сериалы', component: NAME + '_list', path: '/tv-series/', page: 1}); });
            root.find('.fl-cartoons').on('hover:enter', function () { Lampa.Activity.push({url: BASE + '/cartoon/', title: 'FilmLord — мультфильмы', component: NAME + '_list', path: '/cartoon/', page: 1}); });
            root.find('.fl-anime').on('hover:enter', function () { Lampa.Activity.push({url: BASE + '/anime/', title: 'FilmLord — аниме', component: NAME + '_list', path: '/anime/', page: 1}); });
            root.find('.fl-latest').on('hover:enter', function () { Lampa.Activity.push({url: BASE, title: 'FilmLord — главная', component: NAME + '_list', path: '/', page: 1}); });
            root.find('.fl-more').on('hover:enter', function () { page++; load(true); });
            load(false);
            return this.render();
        };
        this.start = function () { alive = true; };
        this.stop = function () {};
        this.render = function () { return scroll.render(); };
        this.destroy = function () { alive = false; if (req && req.clear) req.clear(); if (scroll) scroll.destroy(); root.remove(); };
    }

    function DetailScreen(object) {
        var self = this, req, alive = true, root = $('<div class="fl-detail-screen"></div>'), scroll;
        var item = object.item || {};
        function renderDetail(html) {
            var doc = parse(html), title = clean((doc.querySelector('h1') || {}).textContent) || item.title;
            var descNode = doc.querySelector('.full-text, .film-description, .description, .shortstory, article');
            var desc = descNode ? clean(descNode.textContent) : '';
            var posterNode = doc.querySelector('.full-poster img, .poster img, .film-poster img, article img');
            var poster = posterNode ? abs(posterNode.getAttribute('src') || posterNode.getAttribute('data-src')) : item.poster;
            var info = [textByLabel(doc, 'Год:'), textByLabel(doc, 'Жанр:'), textByLabel(doc, 'Страна:'), textByLabel(doc, 'Качество:'), textByLabel(doc, 'Режиссер:'), textByLabel(doc, 'Актёры:')].filter(Boolean).join('\n');
            var sources = directSources(html, doc);
            root.empty();
            var block = $('<div class="fl-detail"><img class="fl-detail__poster"><div class="fl-detail__body"><h2 class="fl-detail__title"></h2><div class="fl-detail__meta"></div><p class="fl-detail__desc"></p><div class="fl-detail__actions"><div class="selector fl-play">Смотреть в Lampa</div><div class="selector fl-site">Открыть на FilmLord</div></div><div class="fl-play-note"></div></div></div>');
            block.find('.fl-detail__poster').attr('src', poster || '');
            block.find('.fl-detail__title').text(title);
            block.find('.fl-detail__meta').text(info);
            block.find('.fl-detail__desc').text(desc);
            if (!sources.length) block.find('.fl-play-note').text('Прямой MP4/M3U8-поток в HTML страницы не обнаружен. Встроенный iframe не является прямой ссылкой для нативного плеера Lampa.');
            block.find('.fl-play').on('hover:enter', function () {
                if (!sources.length) { Lampa.Noty.show('FilmLord не предоставил прямой MP4/M3U8-поток для нативного плеера.'); return; }
                var playlist = sources.map(function (url, i) { return {url: url, title: title + (sources.length > 1 ? ' (' + (i + 1) + ')' : ''), quality: 'HD'}; });
                if (Lampa.Player && typeof Lampa.Player.playlist === 'function') Lampa.Player.playlist(playlist);
                else Lampa.Noty.show('В этой версии Lampa API нативного плейлиста недоступен.');
            });
            block.find('.fl-site').on('hover:enter', function () { window.open(item.url, '_blank'); });
            root.append(block);
        }
        this.create = function () {
            scroll = new Lampa.Scroll({mask: true, over: true}); scroll.append(root);
            self.activity.loader(true);
            req = get(item.url, function (html) { if (!alive) return; self.activity.loader(false); renderDetail(html); }, function () { if (!alive) return; self.activity.loader(false); root.html('<div class="fl-error">Не удалось загрузить страницу фильма.</div>'); });
            return this.render();
        };
        this.start = function () { alive = true; };
        this.stop = function () {};
        this.render = function () { return scroll.render(); };
        this.destroy = function () { alive = false; if (req && req.clear) req.clear(); if (scroll) scroll.destroy(); root.remove(); };
    }

    function init() {
        if (!window.Lampa || !Lampa.Component || !Lampa.Activity) return;
        if (!document.getElementById(NAME + '_style')) {
            var style = document.createElement('style'); style.id = NAME + '_style'; style.textContent = CSS; document.head.appendChild(style);
        }
        if (!Lampa.Component.get(NAME + '_list')) Lampa.Component.add(NAME + '_list', ListScreen);
        if (!Lampa.Component.get(NAME + '_detail')) Lampa.Component.add(NAME + '_detail', DetailScreen);
        var menu = $('<li class="menu__item selector"><div class="menu__ico"><img src="https://filmlord.tv/favicon.ico" style="width:1.6em;height:1.6em"></div><div class="menu__text">FilmLord</div></li>');
        menu.on('hover:enter', function () { Lampa.Activity.push({url: BASE, title: 'FilmLord', component: NAME + '_list', path: '/', page: 1}); });
        var list = $('.menu .menu__list').eq(0);
        if (list.length && !list.find('.fl-menu-item').length) { menu.addClass('fl-menu-item'); list.append(menu); }
        if (Lampa.Lang && Lampa.Lang.add) Lampa.Lang.add({filmlord: {ru: 'FilmLord', en: 'FilmLord'}});
    }

    if (window.appready) init();
    else if (Lampa && Lampa.Listener) Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
}());
