/**
 * Home hero "runway": the perspective floor under the logo becomes a browser of
 * every set.
 *
 * - Each set is a tile lying flat on the neon grid, newest row nearest, in the
 *   same order as the set list below (block-grouped, newest first).
 * - Click a tile and its card stands up out of the floor. Click the card to open
 *   the set; click x, press Escape or click anywhere else to lay it back down.
 * - Drag the floor toward you to pull older rows in from the horizon (or push it
 *   away for newer ones). The Newer / Older buttons do the same three rows at a
 *   time for keyboard and switch users.
 *
 * Geometry is in plane px, before the CSS rotateX that lays the plane down:
 * cells are COL x ROW, the plane is 3200px wide and centred, and the nearest row
 * sits at NEAR. The grid lines in tailwind.css (.runway-lines) use the same pitch,
 * so tiles and lines stay registered while scrolling.
 *
 * Without JS (or if the API call fails) the floor stays a decorative grid.
 */
var SetRunway = (function () {
    'use strict';

    var ROW = 90;
    var COL = 120;
    var NEAR = 180;
    var PLANE_CENTER = 1600;
    var VISIBLE_ROWS = 3;
    var STEP_ROWS = 3;
    var DRAG_THRESHOLD = 6;
    var DRAG_GAIN = 1.4;
    var FADE_IN_FROM = -20;
    var FADE_OUT_AFTER = 330;
    var API_PATH = '/api/v1/sets';
    var PAGE_LIMIT = 100;
    var MAX_PAGES = 10;
    var ART_CROP_BASE = 'https://cards.scryfall.io/art_crop/front/';
    // Must match .runway-stage perspective and the plane's rotateX in tailwind.css.
    var PERSPECTIVE = 380;
    var TILT_SIN = Math.sin((64 * Math.PI) / 180);
    // How big an open card should look, relative to its 150px design size.
    var CARD_TARGET_SCALE = 1.45;
    var COLUMN_COLORS = {
        5: ['rw-w', 'rw-u', 'rw-b', 'rw-r', 'rw-g'],
        3: ['rw-u', 'rw-b', 'rw-r'],
    };

    /* ===== Pure helpers (unit tested) ===== */

    function columnsFor(viewportWidth) {
        return viewportWidth < 640 ? 3 : 5;
    }

    function clamp(value, lo, hi) {
        return Math.min(hi, Math.max(lo, value));
    }

    /** Furthest the floor can scroll: the last row stops at the nearest slot's back. */
    function maxScroll(count, cols) {
        var rows = Math.ceil(count / cols);
        return Math.max(0, (rows - VISIBLE_ROWS) * ROW);
    }

    /** Where cell `index` sits on the plane for a given scroll, and how visible it is. */
    function cellLayout(index, cols, scroll) {
        var row = Math.floor(index / cols);
        var col = index % cols;
        var top = NEAR - row * ROW + scroll;
        var opacity =
            top < FADE_IN_FROM || top > FADE_OUT_AFTER ? 0 : Math.min(1, (top - FADE_IN_FROM) / 70);
        return {
            left: PLANE_CENTER - (cols * COL) / 2 + col * COL,
            top: top,
            opacity: opacity,
            visible: opacity > 0,
            column: col,
        };
    }

    /** 1-based range of sets on the floor right now, for the "showing x-y" readout. */
    function visibleRange(count, cols, scroll) {
        if (!count) return { from: 0, to: 0 };
        var rows = Math.ceil(count / cols);
        var first = Math.max(0, Math.ceil((scroll - 45) / ROW));
        var last = Math.min(rows - 1, Math.floor((scroll + 225) / ROW));
        return { from: first * cols + 1, to: Math.min(count, (last + 1) * cols) };
    }

    /**
     * Perspective magnifies rows near the viewer. Returns the factor that keeps an
     * open card about the same on-screen size whichever row its tile is in.
     */
    function popScale(top) {
        var depth = (top + ROW / 2) * TILT_SIN;
        var magnification = PERSPECTIVE / Math.max(1, PERSPECTIVE - depth);
        return Math.min(1, CARD_TARGET_SCALE / magnification);
    }

    /** Grid-line offset so the lines move with the tiles. */
    function lineOffset(scroll) {
        return ((scroll % ROW) + ROW) % ROW;
    }

    /** Same fallback chain as the set list tiles (setListAjax.formatPrice). */
    function setValue(prices) {
        if (!prices) return null;
        var candidates = [
            prices.basePrice,
            prices.basePriceAll,
            prices.totalPrice,
            prices.totalPriceAll,
        ];
        for (var i = 0; i < candidates.length; i++) {
            if (candidates[i] != null && candidates[i] > 0) return candidates[i];
        }
        return null;
    }

    /** Same weekly change the set list tiles show. */
    function weeklyChange(prices) {
        if (!prices) return null;
        var change = prices.basePriceChangeWeekly;
        if (change == null || change === 0) change = prices.totalPriceChangeWeekly;
        return change == null || change === 0 ? null : change;
    }

    function formatDollar(amount) {
        if (amount == null) return '-';
        var rounded = (Math.round(Math.abs(amount) * 100) / 100).toFixed(2);
        return '$' + rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    /** Tile-sized price: whole dollars, thousands as K so Alpha still fits a tile. */
    function shortDollar(amount) {
        if (amount == null) return '-';
        if (amount >= 100000) return '$' + Math.round(amount / 1000) + 'K';
        if (amount >= 10000) return '$' + (amount / 1000).toFixed(1) + 'K';
        return '$' + String(Math.floor(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    function toRunwaySet(set) {
        var code = String(set.code || '');
        return {
            code: code,
            name: set.name || code.toUpperCase(),
            year: (set.releaseDate || '').slice(0, 4),
            cards: (set.isMain ? set.baseSize : set.totalSize) || 0,
            value: setValue(set.prices),
            change: weeklyChange(set.prices),
            cover: set.coverImgSrc || null,
            url: '/sets/' + encodeURIComponent(code.toLowerCase()),
        };
    }

    /** Reorders one API page the way the set list displays it (block groups, newest first). */
    function orderPage(sets, meta) {
        var utils = typeof window !== 'undefined' ? window.SetListUtils : null;
        if (!utils || !meta || !meta.multiSetBlockKeys) return sets;
        var multiSetKeys = {};
        for (var i = 0; i < meta.multiSetBlockKeys.length; i++) {
            multiSetKeys[meta.multiSetBlockKeys[i]] = true;
        }
        var groups = utils.groupByBlock(sets, multiSetKeys);
        var ordered = [];
        for (var g = 0; g < groups.length; g++) {
            ordered = ordered.concat(groups[g].sets);
        }
        return ordered;
    }

    /** Every set, page by page, in list order. */
    function fetchAllSets(fetchImpl) {
        var doFetch = fetchImpl || window.fetch.bind(window);
        var all = [];
        function load(page) {
            var url = API_PATH + '?group=block&limit=' + PAGE_LIMIT + '&page=' + page;
            return doFetch(url, { headers: { Accept: 'application/json' } })
                .then(function (res) {
                    if (!res.ok) throw new Error('Set list request failed: ' + res.status);
                    return res.json();
                })
                .then(function (body) {
                    var data = (body && body.data) || [];
                    all = all.concat(orderPage(data, body && body.meta));
                    var totalPages = (body && body.meta && body.meta.totalPages) || 1;
                    if (page < totalPages && page < MAX_PAGES && data.length) {
                        return load(page + 1);
                    }
                    return all.map(toRunwaySet);
                });
        }
        return load(1);
    }

    /* ===== DOM ===== */

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function init(root, options) {
        if (!root) return null;
        var opts = options || {};
        var plane = root.querySelector('.runway-plane');
        var lines = root.querySelector('.runway-lines');
        var hero = root.closest('.home-hero') || document;
        var controls = hero.querySelector('[data-runway-controls]');
        var totalEl = hero.querySelector('[data-runway-total]');
        var fromEl = hero.querySelector('[data-runway-from]');
        var toEl = hero.querySelector('[data-runway-to]');
        var newerBtn = hero.querySelector('[data-runway-newer]');
        var olderBtn = hero.querySelector('[data-runway-older]');
        if (!plane) return null;

        var sets = [];
        var cells = [];
        var cols = columnsFor(window.innerWidth);
        var scroll = 0;
        var openIndex = -1;
        var drag = null;
        var suppressClick = false;
        var layoutQueued = false;
        var pop = buildPop();

        function buildPop() {
            var card = el('div', 'runway-pop');
            var link = el('a', 'runway-pop-link');
            var art = el('img', 'runway-pop-art');
            art.alt = '';
            art.setAttribute('aria-hidden', 'true');
            art.decoding = 'async';
            var body = el('span', 'runway-pop-body');
            var name = el('span', 'runway-pop-name');
            var meta = el('span', 'runway-pop-meta');
            var priceRow = el('span', 'runway-pop-price');
            var price = el('span');
            var change = el('span', 'runway-pop-change');
            priceRow.appendChild(price);
            priceRow.appendChild(change);
            var go = el('span', 'runway-pop-go', 'View set \u2192');
            body.appendChild(name);
            body.appendChild(meta);
            body.appendChild(priceRow);
            body.appendChild(go);
            link.appendChild(art);
            link.appendChild(body);
            var close = el('button', 'runway-pop-close', '\u00d7');
            close.type = 'button';
            card.appendChild(link);
            card.appendChild(close);
            close.addEventListener('click', function (e) {
                e.stopPropagation();
                closeCard(true);
            });
            link.addEventListener('click', function (e) {
                e.stopPropagation();
            });
            return {
                card: card,
                link: link,
                art: art,
                name: name,
                meta: meta,
                price: price,
                change: change,
                close: close,
            };
        }

        function fillPop(set) {
            pop.link.href = set.url;
            pop.link.setAttribute('aria-label', 'View ' + set.name);
            if (set.cover) {
                pop.art.src = ART_CROP_BASE + set.cover;
                pop.art.hidden = false;
            } else {
                pop.art.removeAttribute('src');
                pop.art.hidden = false;
            }
            pop.name.textContent = set.name;
            pop.meta.textContent = set.year + ' \u00b7 ' + set.cards + ' cards';
            pop.price.textContent = formatDollar(set.value);
            if (set.change == null) {
                pop.change.textContent = '';
                pop.change.className = 'runway-pop-change';
            } else {
                var gain = set.change > 0;
                pop.change.textContent = (gain ? '\u25b2 ' : '\u25bc ') + formatDollar(set.change);
                pop.change.title = 'Change over the last 7 days';
                pop.change.className = 'runway-pop-change ' + (gain ? 'is-gain' : 'is-loss');
            }
            pop.close.setAttribute('aria-label', 'Close ' + set.name + ' card');
        }

        function buildCells() {
            var frag = document.createDocumentFragment();
            cells = sets.map(function (set, i) {
                var cell = el('div', 'runway-cell');
                var chip = el('button', 'runway-chip');
                chip.type = 'button';
                chip.setAttribute(
                    'aria-label',
                    set.name +
                        ', ' +
                        formatDollar(set.value) +
                        (set.change == null
                            ? ''
                            : ', ' +
                              (set.change > 0 ? 'up ' : 'down ') +
                              formatDollar(set.change) +
                              ' this week') +
                        '. Show card'
                );
                chip.setAttribute('aria-expanded', 'false');
                var inner = el('span', 'runway-chip-inner');
                inner.appendChild(el('span', 'runway-chip-code', set.code.toUpperCase()));
                inner.appendChild(el('span', 'runway-chip-price', shortDollar(set.value)));
                chip.appendChild(inner);
                chip.addEventListener('click', function (e) {
                    e.stopPropagation();
                    if (suppressClick) return;
                    toggle(i);
                });
                cell.appendChild(chip);
                frag.appendChild(cell);
                return { cell: cell, chip: chip };
            });
            plane.appendChild(frag);
        }

        function layout() {
            var colors = COLUMN_COLORS[cols];
            for (var i = 0; i < cells.length; i++) {
                var pos = cellLayout(i, cols, scroll);
                var cell = cells[i].cell;
                cell.style.left = pos.left + 'px';
                cell.style.top = pos.top + 'px';
                cell.style.opacity = String(pos.opacity);
                cell.style.visibility = pos.visible ? 'visible' : 'hidden';
                var color = colors[pos.column];
                if (cell.dataset.color !== color) {
                    if (cell.dataset.color) cell.classList.remove(cell.dataset.color);
                    cell.classList.add(color);
                    cell.dataset.color = color;
                }
            }
            if (lines) lines.style.setProperty('--rw-gy', lineOffset(scroll) + 'px');
            var range = visibleRange(sets.length, cols, scroll);
            if (fromEl) fromEl.textContent = String(range.from);
            if (toEl) toEl.textContent = String(range.to);
            if (newerBtn) newerBtn.disabled = scroll <= 0;
            if (olderBtn) olderBtn.disabled = scroll >= maxScroll(sets.length, cols);
            // A card whose tile slid off the floor goes down with it.
            if (openIndex >= 0 && !cellLayout(openIndex, cols, scroll).visible) closeCard(false);
        }

        function scheduleLayout() {
            if (layoutQueued) return;
            layoutQueued = true;
            window.requestAnimationFrame(function () {
                layoutQueued = false;
                layout();
            });
        }

        function scrollTo(value) {
            scroll = clamp(value, 0, maxScroll(sets.length, cols));
            scheduleLayout();
        }

        function step(direction) {
            // Snap to whole rows so the grid lines don't animate across a wrap.
            var base = Math.round(scroll / ROW) * ROW;
            scrollTo(base + direction * STEP_ROWS * ROW);
        }

        function toggle(index) {
            if (openIndex === index) {
                closeCard(true);
            } else {
                openCard(index);
            }
        }

        function openCard(index) {
            if (openIndex >= 0) closeCard(false);
            var target = cells[index];
            if (!target) return;
            fillPop(sets[index]);
            pop.card.style.setProperty(
                '--rw-pop-scale',
                String(popScale(cellLayout(index, cols, scroll).top))
            );
            target.cell.appendChild(pop.card);
            target.chip.setAttribute('aria-expanded', 'true');
            openIndex = index;
            // Next frame, so the stand-up transition runs from flat.
            window.requestAnimationFrame(function () {
                if (openIndex === index) target.cell.classList.add('is-open');
            });
        }

        function closeCard(returnFocus) {
            if (openIndex < 0) return;
            var target = cells[openIndex];
            openIndex = -1;
            if (!target) return;
            target.cell.classList.remove('is-open');
            target.chip.setAttribute('aria-expanded', 'false');
            if (returnFocus) target.chip.focus({ preventScroll: true });
        }

        /* ----- Dragging ----- */

        function onPointerDown(e) {
            if (e.button !== undefined && e.button !== 0) return;
            suppressClick = false;
            drag = { y: e.clientY, start: scroll, moved: false, id: e.pointerId };
        }

        function onPointerMove(e) {
            if (!drag) return;
            var dy = e.clientY - drag.y;
            if (!drag.moved) {
                if (Math.abs(dy) < DRAG_THRESHOLD) return;
                drag.moved = true;
                root.classList.add('is-dragging');
                try {
                    root.setPointerCapture(drag.id);
                } catch (err) {
                    /* capture is best-effort */
                }
            }
            var scale = parseFloat(getComputedStyle(root).getPropertyValue('--rw-scale')) || 1;
            scrollTo(drag.start + (dy / scale) * DRAG_GAIN);
        }

        function onPointerUp() {
            if (!drag) return;
            if (drag.moved) {
                suppressClick = true;
                root.classList.remove('is-dragging');
                // The click that ends a drag lands on whatever is under the
                // pointer; swallow just that one.
                window.setTimeout(function () {
                    suppressClick = false;
                }, 0);
            }
            drag = null;
        }

        /* ----- Wiring ----- */

        function onDocumentClick(e) {
            if (openIndex < 0 || suppressClick) return;
            if (pop.card.contains(e.target)) return;
            closeCard(false);
        }

        function onKeyDown(e) {
            if (e.key === 'Escape' && openIndex >= 0) {
                closeCard(true);
            }
        }

        function onResize() {
            var next = columnsFor(window.innerWidth);
            if (next === cols) return;
            cols = next;
            closeCard(false);
            scrollTo(scroll);
        }

        root.addEventListener('pointerdown', onPointerDown);
        root.addEventListener('pointermove', onPointerMove);
        root.addEventListener('pointerup', onPointerUp);
        root.addEventListener('pointercancel', onPointerUp);
        root.addEventListener('keydown', onKeyDown);
        document.addEventListener('click', onDocumentClick);
        window.addEventListener('resize', onResize);
        if (newerBtn) {
            newerBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                step(-1);
            });
        }
        if (olderBtn) {
            olderBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                step(1);
            });
        }

        var ready = (opts.fetchSets || fetchAllSets)()
            .then(function (loaded) {
                sets = loaded || [];
                if (!sets.length) return;
                buildCells();
                layout();
                root.classList.add('is-ready');
                if (totalEl) totalEl.textContent = String(sets.length);
                if (controls) controls.hidden = false;
            })
            .catch(function () {
                /* The floor stays a decorative grid; the set list below is unaffected. */
            });

        return {
            ready: ready,
            open: openCard,
            close: function () {
                closeCard(false);
            },
            step: step,
            scrollTo: scrollTo,
            state: function () {
                return { scroll: scroll, cols: cols, openIndex: openIndex, count: sets.length };
            },
        };
    }

    return {
        ROW: ROW,
        columnsFor: columnsFor,
        maxScroll: maxScroll,
        cellLayout: cellLayout,
        visibleRange: visibleRange,
        lineOffset: lineOffset,
        popScale: popScale,
        setValue: setValue,
        weeklyChange: weeklyChange,
        formatDollar: formatDollar,
        shortDollar: shortDollar,
        toRunwaySet: toRunwaySet,
        orderPage: orderPage,
        fetchAllSets: fetchAllSets,
        init: init,
    };
})();

if (typeof window !== 'undefined') {
    window.SetRunway = SetRunway;
    document.addEventListener('DOMContentLoaded', function () {
        var root = document.querySelector('[data-runway]');
        if (root) SetRunway.init(root);
    });
}
