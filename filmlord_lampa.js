/*
 * FilmLord for Lampa
 * Version: 0.3.1
 * Catalog parser + FilmLord manifest + native playback for direct MP4/M3U8 only.
 */
(function () {
    'use strict';

    var KEY = 'filmlord_lampa_plugin_ready';
    if (window[KEY]) return;
    window[KEY] = true;

    var BASE = 'https://filmlord.tv';
    var LIST = 'filmlord_lampa_list';
    var DETAIL = 'filmlord_lampa_detail';

    var CSS = [
        '.fl-toolbar{display:flex;flex-wrap:wrap;gap:.6em;padding:1em}',
        '.fl-toolbar .selector{padding:.75em 1em}',
        '.fl-version{font-size:.82em;opacity:.65;padding:0 1em .4em}',
        '.fl-page-status{font-size:.9em;opacity:.7;padding:0 1em .4em}',
        '.fl-search{min-width:15em;max-width:30em;flex:1;padding:.8em;border:1px solid rgba(127,127,127,.35);border-radius:.3em;background:rgba(127,127,127,.15);color:inherit;font-size:1em}',
        '.fl-grid{display:flex;flex-wrap:wrap;align-content:flex-start;padding:.5em}',
        '.fl-card{display:block;width:calc(16.66% - 1em);margin:.5em;cursor:pointer}',
        '.fl-card__img{display:block;width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:.35em;background:#222}',
        '.fl-card__title{font-size:1em;line-height:1.25;margin-top:.4em;max-height:2.5em;overflow:hidden}',
        '.fl-card__meta{font-size:.85em;opacity:.65;margin-top:.2em}',
        '.fl-message{padding:2em;line-height:1.5;opacity:.85}',
        '.fl-detail{display:flex;gap:1.5em;padding:1.5em;align-items:flex-start}',
        '.fl-detail__poster{width:22%;max-width:18em;border-radius:.4em}',
        '.fl-detail__body{flex:1;min-width:0}',
        '.fl-detail__meta{white-space:pre-line;opacity:.8;line-height:1.5}',
        '.fl-detail__desc{line-height:1.5;white-space:normal}',
        '.fl-detail__actions{display:flex;flex-wrap:wrap;gap:.7em;margin-top:1.2em}',
        '.fl-detail__actions .selector{padding:.8em 1em}',
        '@media(max-width:900px){.fl-card{width:calc(25% - 1em)}}',
        '@media(max-width:600px){.fl-card{width:calc(33.33% - 1em)}.fl-detail{display:block}.fl-detail__poster{width:42%;float:left;margin:0 1em 1em 0}}'
    ].join('');

    function clean(value) {
        return String(value || '').replace(/\s+/g, ' ').trim();
    }

    function absoluteUrl(value, base) {
        if (!value) return '';
        value = String(value).trim();
        if (/^https?:\/\//i.test(value)) return value;
        if (value.indexOf('//') === 0) return 'https:' + value;

        var origin = BASE;
        var match = String(base || '').match(/^(https?:\/\/[^\/]+)/i);
        if (match) origin = match[1];

        return origin + (value.charAt(0) === '/' ? '' : '/') + value;
    }

    function parseHtml(html) {
        return new DOMParser().parseFromString(String(html || ''), 'text/html');
    }

    function request(url, success, failure) {
        var network = new Lampa.Reguest();
        network.timeout(20000);
        network.native(url, function (data) {
            success(typeof data === 'string' ? data : (data && data.responseText) || '');
        }, function (error) {
            if (failure) failure(error);
        }, false, { dataType: 'text' });
        return network;
    }

    function makeUrl(params) {
        if (params.search) {
            return BASE + '/index.php?do=search&subaction=search&story=' +
                encodeURIComponent(params.search);
        }

        var path = params.path || '/';
        if (params.page && params.page > 1) {
            path = path.replace(/\/$/, '') + '/page/' + params.page + '/';
        }
        return absoluteUrl(path);
    }

    function imageUrl(img) {
        if (!img) return '';
        var value = img.getAttribute('data-src') ||
            img.getAttribute('data-original') ||
            img.getAttribute('data-lazy-src') ||
            img.getAttribute('src');

        if (!value && img.getAttribute('srcset')) {
            value = img.getAttribute('srcset').split(',')[0].trim().split(/\s+/)[0];
        }
        return absoluteUrl(value);
    }

    function extractCards(doc) {
        var result = [];
        var seen = {};
        var links = doc.querySelectorAll('a[href]');

        for (var i = 0; i < links.length; i++) {
            var anchor = links[i];
            var href = absoluteUrl(anchor.getAttribute('href'));

            if (!/^https?:\/\/([a-z0-9-]+\.)?filmlord\.tv\//i.test(href)) continue;
            if (!/\.html(?:$|[?#])/i.test(href) || seen[href]) continue;

            var title = clean(anchor.getAttribute('title') || anchor.textContent);
            if (!title || title.length > 180) continue;

            var img = anchor.querySelector('img');

            // FilmLord often puts the poster link and title link in separate anchors.
            if (!img) {
                for (var j = 0; j < links.length; j++) {
                    if (absoluteUrl(links[j].getAttribute('href')) === href) {
                        img = links[j].querySelector('img');
                        if (img) break;
                    }
                }
            }

            // If anchors are different, find their nearest shared card container.
            var node = anchor;
            var depth = 0;
            while (!img && node && node !== doc.body && depth < 8) {
                node = node.parentElement;
                depth++;
                if (node && node.querySelector) img = node.querySelector('img');
            }

            var poster = imageUrl(img);
            if (!poster || /\/(?:favicon|logo)(?:\.|\/)/i.test(poster)) continue;

            var context = clean((node && node.textContent) || anchor.parentElement && anchor.parentElement.textContent);
            var year = (context.match(/\b(?:19|20)\d{2}\b/) || [])[0] || '';
            seen[href] = true;
            result.push({ title: title, url: href, poster: poster, year: year });
        }

        return result;
    }

    function extractNextPage(doc, currentUrl, currentPage) {
        var links = doc.querySelectorAll('a[href]');
        var nextPage = (currentPage || 1) + 1;
        var numeric = null;

        for (var i = 0; i < links.length; i++) {
            var a = links[i];
            var text = clean(a.textContent).toLowerCase().replace(/ё/g, 'е');
            var href = absoluteUrl(a.getAttribute('href'), currentUrl);

            if (!href || href === currentUrl || href.indexOf(BASE) !== 0) continue;

            if (/загрузить еще|следующая|далее|next/i.test(text)) return href;

            if (text === String(nextPage)) numeric = href;
        }

        return numeric || '';
    }

    function findLabel(doc, label) {
        var nodes = doc.querySelectorAll('li, p, .short-info, .film-info');
        for (var i = 0; i < nodes.length; i++) {
            var value = clean(nodes[i].textContent);
            if (value.toLowerCase().indexOf(label.toLowerCase()) === 0) return value;
        }
        return '';
    }

    function directSources(html, doc, baseUrl) {
        var source = String(html || '')
            .replace(/\\\//g, '/')
            .replace(/\\u0026/gi, '&')
            .replace(/&amp;/gi, '&')
            .replace(/\\x26/gi, '&');
        var found = [];

        function add(value) {
            if (!value) return;
            var url = absoluteUrl(String(value).replace(/[\\'"<>\s]+$/g, ''), baseUrl);
            // Correctly match the literal dot before mp4/m3u8.
            if (/\.(?:mp4|m3u8)(?:[?#]|$)/i.test(url) && found.indexOf(url) < 0) {
                found.push(url);
            }
        }

        var regex = /(?:https?:)?\/\/[^\s"'<>\\]+?\.(?:mp4|m3u8)(?:\?[^\s"'<>\\]*)?/ig;
        var match;
        while ((match = regex.exec(source)) !== null) add(match[0]);

        var keyed = /(?:file|src|source|url|hls|playlist)\s*[:=]\s*["']([^"']+\.(?:mp4|m3u8)(?:\?[^"']*)?)["']/ig;
        while ((match = keyed.exec(source)) !== null) add(match[1]);

        if (doc) {
            var media = doc.querySelectorAll('video[src], video source[src], source[src], a[href]');
            for (var i = 0; i < media.length; i++) {
                add(media[i].getAttribute('src') || media[i].getAttribute('href'));
            }
        }

        return found;
    }

    function playerFrames(html, doc, baseUrl) {
        var found = [];

        function add(value) {
            if (!value) return;
            var url = absoluteUrl(value, baseUrl);
            if (!/^https?:\/\//i.test(url)) return;
            if (/^(?:javascript:|about:|data:)/i.test(url)) return;
            if (/\.(?:mp4|m3u8)(?:[?#]|$)/i.test(url)) return;
            if (found.indexOf(url) < 0) found.push(url);
        }

        if (doc) {
            var frames = doc.querySelectorAll(
                'iframe[src], iframe[data-src], iframe[data-lazy-src], ' +
                '[data-iframe], [data-player-url], [data-embed]'
            );

            for (var i = 0; i < frames.length; i++) {
                add(
                    frames[i].getAttribute('src') ||
                    frames[i].getAttribute('data-src') ||
                    frames[i].getAttribute('data-lazy-src') ||
                    frames[i].getAttribute('data-iframe') ||
                    frames[i].getAttribute('data-player-url') ||
                    frames[i].getAttribute('data-embed')
                );
            }
        }

        // Некоторые страницы хранят iframe только в исходном HTML/JSON.
        var tags = String(html || '').match(/<iframe\b[^>]*>/ig) || [];
        for (var t = 0; t < tags.length; t++) {
            var attr = tags[t].match(/\b(?:src|data-src|data-lazy-src)\s*=\s*(["'])(.*?)\1/i);
            if (attr) add(attr[2]);
        }

        // Дополнительные атрибуты на контейнерах плеера.
        if (doc) {
            var holders = doc.querySelectorAll('[class*="player"], [id*="player"], [class*="video"], [id*="video"]');
            for (var h = 0; h < holders.length; h++) {
                var node = holders[h];
                ['data-src', 'data-url', 'data-iframe', 'data-player-url', 'data-embed'].forEach(function (name) {
                    add(node.getAttribute(name));
                });
            }
        }

        return found;
    }

    function resolvePlayerSources(html, doc, pageUrl, network, complete) {
        var visited = {};
        var allFrames = [];

        function scan(pageHtml, pageDoc, pageUrlNow, depth, done) {
            var direct = directSources(pageHtml, pageDoc, pageUrlNow);
            if (direct.length) return done(direct);

            if (depth >= 3) return done([]);

            var frames = playerFrames(pageHtml, pageDoc, pageUrlNow);
            frames = frames.filter(function (url) {
                if (visited[url]) return false;
                visited[url] = true;
                allFrames.push(url);
                return true;
            });

            function next(index) {
                if (index >= frames.length) return done([]);

                var frameUrl = frames[index];
                network.native(frameUrl, function (frameHtml) {
                    var frameDoc = parseHtml(frameHtml);
                    scan(frameHtml, frameDoc, frameUrl, depth + 1, function (sources) {
                        if (sources.length) done(sources);
                        else next(index + 1);
                    });
                }, function () {
                    next(index + 1);
                }, false, {
                    dataType: 'text',
                    headers: { Referer: pageUrlNow || pageUrl }
                });
            }

            next(0);
        }

        scan(html, doc, pageUrl, 0, function (sources) {
            complete(sources, allFrames);
        });
    }

    function pushList(title, path, search) {
        Lampa.Activity.push({
            url: absoluteUrl(path || '/'),
            title: title,
            component: LIST,
            path: path || '/',
            search: search || '',
            page: 1
        });
    }

    function ListComponent(params) {
        var self = this;
        var network = new Lampa.Reguest();
        var page = Math.max(1, parseInt(params.page, 10) || 1);
        var loading = false;
        var seenItems = {};
        var root = $(
            '<div class="fl-screen">' +
                '<div class="fl-toolbar">' +
                    '<input class="fl-search" type="text" placeholder="Поиск по FilmLord">' +
                    '<div class="selector fl-do-search">Найти</div>' +
                    '<div class="selector fl-movies">Фильмы</div>' +
                    '<div class="selector fl-series">Сериалы</div>' +
                    '<div class="selector fl-cartoons">Мультфильмы</div>' +
                    '<div class="selector fl-anime">Аниме</div>' +
                    '<div class="selector fl-home">Главная</div>' +
                    '<div class="selector fl-more">Загрузить ещё</div>' +
                '</div>' +
                '<div class="fl-page-status"></div>' +
                '<div class="fl-version">FilmLord v0.3.1</div>' +
                '<div class="fl-grid"></div>' +
            '</div>'
        );
        var grid = root.find('.fl-grid');
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var alive = false;
        var categoryPath = (params.path || '/movie/').replace(/\/page\/\d+\/?$/, '').replace(/\/+$/, '');
        if (!categoryPath) categoryPath = '/movie';

        scroll.append(root);

        function openItem(item) {
            Lampa.Activity.push({
                url: item.url,
                title: item.title,
                component: DETAIL,
                item: item,
                page: 1
            });
        }

        function pageUrl(number) {
            return absoluteUrl(categoryPath + '/page/' + number + '/');
        }

        function searchUrl(number) {
            var url = BASE + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(params.search);
            if (number > 1) url += '&search_start=' + ((number - 1) * 20);
            return url;
        }

        function draw(items, append) {
            if (!append) {
                grid.empty();
                seenItems = {};
            }

            var added = 0;
            items.forEach(function (item) {
                if (!item.url || seenItems[item.url]) return;
                seenItems[item.url] = true;
                added++;

                var card = $(
                    '<div class="fl-card selector">' +
                        '<img class="fl-card__img" loading="lazy">' +
                        '<div class="fl-card__title"></div>' +
                        '<div class="fl-card__meta"></div>' +
                    '</div>'
                );

                card.find('img').attr('src', item.poster).attr('alt', item.title);
                card.find('.fl-card__title').text(item.title);
                card.find('.fl-card__meta').text(item.year || 'FilmLord');
                card.on('hover:enter', function () { openItem(item); });
                grid.append(card);
            });

            return added;
        }

        function updateStatus() {
            root.find('.fl-page-status').text(
                (params.search ? 'Поиск: ' + params.search + ' · ' : '') +
                'Страница ' + page
            );
            root.find('.fl-more').text('Загрузить ещё · ' + (page + 1));
        }

        function load(append) {
            if (loading || !alive) return;

            var target;
            if (params.search) {
                target = searchUrl(append ? page + 1 : page);
            } else {
                target = append ? pageUrl(page + 1) : (page === 1 ? absoluteUrl(categoryPath + '/') : pageUrl(page));
            }

            loading = true;
            self.activity.loader(true);
            root.find('.fl-more').text('Загрузка…');
            network.timeout(25000);
            network.native(target, function (html) {
                if (!alive) return;
                loading = false;
                self.activity.loader(false);

                var doc = parseHtml(html);
                var items = extractCards(doc);
                var added = draw(items, append);

                if (append && added > 0) page++;
                else if (append && added === 0) {
                    Lampa.Noty.show('FilmLord: страница ' + (page + 1) + ' не вернула новых карточек.');
                }

                updateStatus();

                if (!items.length && !append) {
                    grid.html('<div class="fl-message">FilmLord v0.3.1: страница получена, но карточки не распознаны.</div>');
                } else if (append && added === 0) {
                    grid.append($('<div class="fl-message"></div>').text('Новых карточек на странице ' + (page + 1) + ' нет.'));
                }
            }, function (error, exception) {
                if (!alive) return;
                loading = false;
                self.activity.loader(false);
                console.log('[FilmLord] catalog request failed', target, error, exception);

                var detail = error && (error.decode_error || error.message || error.status || error.decode_code);
                var message = 'Не удалось получить каталог FilmLord.';
                if (detail) message += ' Ошибка: ' + String(detail);
                if (exception) message += ' (' + String(exception) + ')';

                if (!append) grid.empty();
                grid.append($('<div class="fl-message"></div>').text(message + ' URL: ' + target));
                updateStatus();
            }, false, { dataType: 'text' });
        }

        this.create = function () {
            alive = true;

            root.find('.fl-do-search').on('hover:enter', function () {
                var query = clean(root.find('.fl-search').val());
                if (query) pushList('FilmLord — ' + query, '/movie/', query);
            });

            root.find('.fl-search').on('keydown', function (event) {
                if (event.key === 'Enter') root.find('.fl-do-search').trigger('hover:enter');
            });

            root.find('.fl-movies').on('hover:enter', function () {
                pushList('FilmLord — Фильмы', '/movie/');
            });
            root.find('.fl-series').on('hover:enter', function () {
                pushList('FilmLord — Сериалы', '/tv-series/');
            });
            root.find('.fl-cartoons').on('hover:enter', function () {
                pushList('FilmLord — Мультфильмы', '/cartoon/');
            });
            root.find('.fl-anime').on('hover:enter', function () {
                pushList('FilmLord — Аниме', '/anime/');
            });
            root.find('.fl-home').on('hover:enter', function () {
                pushList('FilmLord — Фильмы', '/movie/');
            });
            root.find('.fl-more').on('hover:enter', function () {
                load(true);
            });

            updateStatus();
            load(false);
            return scroll.render();
        };

        this.start = function () {};
        this.stop = function () {};
        this.render = function () { return scroll.render(); };
        this.destroy = function () {
            alive = false;
            network.clear();
            scroll.destroy();
            root.remove();
        };
    }
    function DetailComponent(params) {
        var self = this;
        var network = new Lampa.Reguest();
        var item = params.item || {};
        var root = $('<div class="fl-detail-screen"></div>');
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var alive = false;
        var sources = [];
        var sourceStatus = 'checking';
        var title = item.title || 'FilmLord';
        var box = null;

        scroll.append(root);

        function updatePlayerMessage(message) {
            if (box) box.find('.fl-player-message').text(message);
        }

        function launchPlayer() {
            if (sourceStatus === 'checking') {
                Lampa.Noty.show('FilmLord: ищу прямой видеопоток во встроенных плеерах…');
                return;
            }
            if (!sources.length) {
                Lampa.Noty.show('FilmLord: прямой MP4/M3U8-поток не найден. Проверьте адреса встроенных плееров на странице.');
                return;
            }

            var first = {
                url: sources[0],
                title: title,
                quality: 'auto',
                source: 'FilmLord',
                headers: { Referer: item.url || BASE + '/' }
            };

            if (sources.length > 1) {
                first.playlist = sources.map(function (url, index) {
                    return {
                        url: url,
                        title: title + ' (' + (index + 1) + ')',
                        quality: 'auto',
                        source: 'FilmLord'
                    };
                });
            }

            if (Lampa.Player && typeof Lampa.Player.play === 'function') {
                Lampa.Player.play(first);
            } else {
                Lampa.Noty.show('В этой версии Lampa не найден нативный видеоплеер.');
            }
        }

        function render(html) {
            var doc = parseHtml(html);
            var titleNode = doc.querySelector('h1');
            title = clean(titleNode && titleNode.textContent) || item.title || 'FilmLord';

            var posterNode = doc.querySelector('meta[property="og:image"]');
            var poster = posterNode ? absoluteUrl(posterNode.getAttribute('content'), item.url) : item.poster;

            if (!poster || poster === BASE + '/') {
                var image = doc.querySelector('.full-poster img, .poster img, .film-poster img');
                if (image) poster = imageUrl(image);
            }

            var descriptionNode = doc.querySelector('.full-text, .film-description, .description, .shortstory');
            var description = clean(descriptionNode && descriptionNode.textContent);
            var info = [
                findLabel(doc, 'Год:'),
                findLabel(doc, 'Жанр:'),
                findLabel(doc, 'Страна:'),
                findLabel(doc, 'Качество:'),
                findLabel(doc, 'Перевод:'),
                findLabel(doc, 'Режиссер:'),
                findLabel(doc, 'Актёры:')
            ].filter(Boolean).join('\n');

            sources = directSources(html, doc, item.url);
            sourceStatus = sources.length ? 'ready' : 'checking';
            box = $(
                '<div class="fl-detail">' +
                    '<img class="fl-detail__poster">' +
                    '<div class="fl-detail__body">' +
                        '<h2 class="fl-detail__title"></h2>' +
                        '<div class="fl-version">FilmLord v0.3.1</div>' +
                        '<div class="fl-detail__meta"></div>' +
                        '<p class="fl-detail__desc"></p>' +
                        '<div class="fl-detail__actions">' +
                            '<div class="selector fl-play">Смотреть в Lampa</div>' +
                            '<div class="selector fl-open">Открыть страницу FilmLord</div>' +
                        '</div>' +
                        '<div class="fl-message fl-player-message"></div>' +
                    '</div>' +
                '</div>'
            );

            box.find('.fl-detail__poster').attr('src', poster || '');
            box.find('.fl-detail__title').text(title);
            box.find('.fl-detail__meta').text(info);
            box.find('.fl-detail__desc').text(description);
            box.find('.fl-play').on('hover:enter', launchPlayer);
            box.find('.fl-open').on('hover:enter', function () {
                Lampa.Noty.show('Страница FilmLord: ' + item.url);
            });

            root.empty().append(box);

            if (sources.length) {
                updatePlayerMessage('Найдено прямых потоков: ' + sources.length);
            } else {
                updatePlayerMessage('Проверяю встроенные плееры на прямую ссылку MP4/M3U8…');
                resolvePlayerSources(html, doc, item.url, network, function (found, frames) {
                    if (!alive) return;
                    sources = found || [];
                    sourceStatus = 'done';

                    if (sources.length) {
                        updatePlayerMessage('Найдено прямых потоков: ' + sources.length + '. Можно запускать в Lampa.');
                    } else if (frames && frames.length) {
                        var hosts = [];
                        frames.forEach(function (url) {
                            var match = String(url).match(/^https?:\/\/([^\/]+)/i);
                            if (match && hosts.indexOf(match[1]) < 0) hosts.push(match[1]);
                        });
                        updatePlayerMessage('FilmLord v0.3.1: проверено iframe: ' + frames.length +
                            '. Прямой MP4/M3U8 не найден. Домены плееров: ' + hosts.join(', ') +
                            '. Нужна проверка формата потока этого видеосервера.');
                    } else {
                        updatePlayerMessage('FilmLord v0.3.1: в HTML не найден прямой поток или iframe. Вероятно, сайт создаёт плеер после нажатия кнопки через отдельный JavaScript-запрос.');
                    }
                });
            }
        }

        this.create = function () {
            alive = true;
            self.activity.loader(true);
            network.timeout(25000);
            network.native(item.url, function (html) {
                if (!alive) return;
                self.activity.loader(false);
                render(html);
            }, function (error, exception) {
                if (!alive) return;
                self.activity.loader(false);
                console.log('[FilmLord] detail request failed', error, exception);
                var detail = error && (error.decode_error || error.message || error.status || error.decode_code);
                var message = 'Не удалось загрузить страницу фильма.';
                if (detail) message += ' Ошибка: ' + String(detail);
                if (exception) message += ' (' + String(exception) + ')';
                root.html('<div class="fl-message"></div>');
                root.find('.fl-message').text(message);
            }, false, { dataType: 'text' });
            return scroll.render();
        };

        this.start = function () {};
        this.stop = function () {};
        this.render = function () { return scroll.render(); };
        this.destroy = function () {
            alive = false;
            network.clear();
            scroll.destroy();
            root.remove();
        };
    }
    var flMenuButtonAdded = false;
    var flMenuListenerAdded = false;

    function openFilmLord() {
        pushList('FilmLord — Фильмы', '/movie/');
    }

    function addMenuItemTo(root) {
        if (flMenuButtonAdded) return true;

        var container = root && root.jquery ? root : $(root || document);
        var list = container.find('.menu__list').eq(0);

        if (!list.length) return false;

        if (list.find('.fl-menu-item').length) {
            flMenuButtonAdded = true;
            return true;
        }

        var item = $(
            '<li class="menu__item selector fl-menu-item">' +
                '<div class="menu__ico"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8 14.5c1.1-2.8 6.9-2.8 8 0M9 9.5h.01M15 9.5h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div>' +
                '<div class="menu__text">FilmLord</div>' +
            '</li>'
        );

        item.on('hover:enter', openFilmLord);
        list.append(item);
        flMenuButtonAdded = true;
        return true;
    }

    function addMenuItem() {
        if (flMenuButtonAdded) return true;

        // Штатный API Lampa: добавляет пункт в системное меню и правильно
        // подключает обработчики навигации с пульта.
        if (window.Lampa && Lampa.Menu && typeof Lampa.Menu.addButton === 'function') {
            try {
                var button = Lampa.Menu.addButton(
                    '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8 14.5c1.1-2.8 6.9-2.8 8 0M9 9.5h.01M15 9.5h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
                    'FilmLord',
                    openFilmLord
                );

                if (button && button.addClass) button.addClass('fl-menu-item');
                flMenuButtonAdded = Boolean(button);
                if (flMenuButtonAdded) return true;
            } catch (error) {
                console.log('[FilmLord] Menu.addButton unavailable, using DOM fallback', error);
            }
        }

        // Совместимость со старыми версиями Lampa.
        if (addMenuItemTo($('.menu'))) return true;

        return false;
    }

    function watchMenu() {
        if (!flMenuListenerAdded && window.Lampa && Lampa.Listener && Lampa.Listener.follow) {
            flMenuListenerAdded = true;
            Lampa.Listener.follow('menu', function (event) {
                if (event && event.type === 'start' && event.body) {
                    addMenuItemTo(event.body);
                }
            });
        }

        // В некоторых сборках боковое меню создаётся после app-ready.
        var attempts = 0;
        var timer = setInterval(function () {
            attempts++;
            addMenuItem();
            if (flMenuButtonAdded || attempts >= 20) clearInterval(timer);
        }, 500);
    }

    function init() {
        if (!window.Lampa || !Lampa.Component || !Lampa.Activity) return;

        // Сначала регистрируем экраны. Манифест ссылается на компонент каталога.
        if (!Lampa.Component.get || !Lampa.Component.get(LIST)) {
            Lampa.Component.add(LIST, ListComponent);
        }
        if (!Lampa.Component.get || !Lampa.Component.get(DETAIL)) {
            Lampa.Component.add(DETAIL, DetailComponent);
        }

        // Манифест устанавливаем только после регистрации компонента.
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'video',
                version: '0.3.1',
                name: 'FilmLord',
                description: 'Каталог фильмов, сериалов, мультфильмов и аниме с FilmLord',
                component: LIST,
                onContextMenu: function () {
                    return { title: 'Открыть FilmLord' };
                },
                onContextLauch: function (card) {
                    var query = clean(card && (card.original_title || card.original_name || card.title || card.name));
                    pushList('FilmLord' + (query ? ' — ' + query : ''), '/', query);
                }
            };
        }

        if (!document.getElementById('filmlord_lampa_style')) {
            var style = document.createElement('style');
            style.id = 'filmlord_lampa_style';
            style.textContent = CSS;
            document.head.appendChild(style);
        }

        watchMenu();
        addMenuItem();
        console.log('[FilmLord] loaded 0.2.4');
    }

    function safeInit() {
        try {
            init();
        } catch (error) {
            console.log('[FilmLord] initialization error', error);
            try {
                if (window.Lampa && Lampa.Noty) {
                    Lampa.Noty.show('FilmLord: ' + (error && error.message ? error.message : 'ошибка запуска'));
                }
            } catch (ignore) {}
        }
    }

    if (window.appready) {
        safeInit();
    } else if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') safeInit();
        });
    }
}());