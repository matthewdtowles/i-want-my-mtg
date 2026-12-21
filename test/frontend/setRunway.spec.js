/**
 * @jest-environment jsdom
 */

beforeEach(function () {
    delete window.SetRunway;
    delete window.SetListUtils;
    jest.resetModules();
    document.body.innerHTML = '';
    // Run animation-frame work synchronously so layout is observable.
    window.requestAnimationFrame = function (cb) {
        cb();
        return 1;
    };
});

function loadRunway() {
    require('../../src/http/public/js/setRunway.js');
    return window.SetRunway;
}

function apiSet(code, overrides) {
    return Object.assign(
        {
            code: code,
            name: 'Set ' + code.toUpperCase(),
            releaseDate: '2025-01-01',
            baseSize: 250,
            totalSize: 300,
            isMain: true,
            coverImgSrc: 'a/b/' + code + '.jpg',
            prices: { basePrice: 100, basePriceChangeWeekly: 2.5 },
        },
        overrides || {}
    );
}

function mountHero() {
    document.body.innerHTML =
        '<section class="home-hero">' +
        '<div data-runway-controls hidden>' +
        '<span data-runway-total></span><span data-runway-from></span><span data-runway-to></span>' +
        '<button data-runway-newer></button><button data-runway-older></button>' +
        '</div>' +
        '<nav class="runway" data-runway><div class="runway-stage"><div class="runway-plane">' +
        '<div class="runway-lines"></div></div></div></nav>' +
        '</section>';
    return document.querySelector('[data-runway]');
}

function runwaySets(n) {
    var SetRunway = window.SetRunway;
    var out = [];
    for (var i = 0; i < n; i++) out.push(SetRunway.toRunwaySet(apiSet('s' + i)));
    return out;
}

describe('SetRunway helpers', function () {
    it('uses three columns on phones and five elsewhere', function () {
        var R = loadRunway();
        expect(R.columnsFor(390)).toBe(3);
        expect(R.columnsFor(1280)).toBe(5);
    });

    it('stops scrolling when the last row reaches the nearest slot', function () {
        var R = loadRunway();
        expect(R.maxScroll(15, 5)).toBe(0);
        expect(R.maxScroll(137, 5)).toBe((28 - 3) * R.ROW);
    });

    it('places the first row nearest and later rows toward the horizon', function () {
        var R = loadRunway();
        var first = R.cellLayout(0, 5, 0);
        var secondRow = R.cellLayout(5, 5, 0);
        expect(first.top).toBeGreaterThan(secondRow.top);
        expect(first.visible).toBe(true);
        expect(R.cellLayout(15, 5, 0).visible).toBe(false);
        // Scrolling a whole row brings row 4 onto the floor.
        expect(R.cellLayout(15, 5, R.ROW).visible).toBe(true);
    });

    it('centres the columns on the plane', function () {
        var R = loadRunway();
        var left = R.cellLayout(0, 5, 0).left;
        var right = R.cellLayout(4, 5, 0).left + 120;
        expect((left + right) / 2).toBe(1600);
    });

    it('reports the visible range', function () {
        var R = loadRunway();
        expect(R.visibleRange(137, 5, 0)).toEqual({ from: 1, to: 15 });
        expect(R.visibleRange(137, 5, 3 * R.ROW)).toEqual({ from: 16, to: 30 });
        expect(R.visibleRange(0, 5, 0)).toEqual({ from: 0, to: 0 });
    });

    it('keeps the grid-line offset within one row', function () {
        var R = loadRunway();
        expect(R.lineOffset(0)).toBe(0);
        expect(R.lineOffset(R.ROW * 3 + 10)).toBe(10);
    });

    it('falls back through the same price tiers as the set list', function () {
        var R = loadRunway();
        expect(R.setValue({ basePrice: 0, basePriceAll: 12 })).toBe(12);
        expect(R.setValue({ totalPriceAll: 7 })).toBe(7);
        expect(R.setValue(null)).toBeNull();
        expect(R.weeklyChange({ basePriceChangeWeekly: 0, totalPriceChangeWeekly: -3 })).toBe(-3);
        expect(R.weeklyChange({ basePriceChangeWeekly: 0 })).toBeNull();
    });

    it('formats tile and card prices', function () {
        var R = loadRunway();
        expect(R.formatDollar(1316.28)).toBe('$1,316.28');
        expect(R.formatDollar(-12.5)).toBe('$12.50');
        expect(R.shortDollar(477.57)).toBe('$477');
        expect(R.shortDollar(1316.28)).toBe('$1,316');
        expect(R.shortDollar(17112.12)).toBe('$17.1K');
        expect(R.shortDollar(453538.53)).toBe('$454K');
        expect(R.shortDollar(null)).toBe('-');
    });

    it('maps an API set to what the runway shows', function () {
        var R = loadRunway();
        var s = R.toRunwaySet(
            apiSet('TRK', { releaseDate: '2026-02-01', isMain: true, baseSize: 326 })
        );
        expect(s).toMatchObject({
            code: 'TRK',
            year: '2026',
            cards: 326,
            value: 100,
            change: 2.5,
            url: '/sets/trk',
        });
    });

    it('orders each page the way the set list groups it', function () {
        window.SetListUtils = {
            groupByBlock: jest.fn(function () {
                return [{ sets: [{ code: 'b' }] }, { sets: [{ code: 'a' }, { code: 'c' }] }];
            }),
        };
        var R = loadRunway();
        var ordered = R.orderPage([{ code: 'a' }, { code: 'b' }, { code: 'c' }], {
            multiSetBlockKeys: ['a'],
        });
        expect(ordered.map((s) => s.code)).toEqual(['b', 'a', 'c']);
        expect(window.SetListUtils.groupByBlock).toHaveBeenCalledWith(expect.any(Array), {
            a: true,
        });
    });

    it('fetches every page of sets', async function () {
        var R = loadRunway();
        var pages = {
            1: { data: [apiSet('a'), apiSet('b')], meta: { totalPages: 2 } },
            2: { data: [apiSet('c')], meta: { totalPages: 2 } },
        };
        var fetchImpl = jest.fn(function (url) {
            var page = Number(/page=(\d+)/.exec(url)[1]);
            return Promise.resolve({ ok: true, json: () => Promise.resolve(pages[page]) });
        });
        var sets = await R.fetchAllSets(fetchImpl);
        expect(sets.map((s) => s.code)).toEqual(['a', 'b', 'c']);
        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(fetchImpl.mock.calls[0][0]).toContain('group=block');
    });
});

describe('SetRunway on the page', function () {
    it('builds a tile per set and shows the controls', async function () {
        loadRunway();
        var root = mountHero();
        var runway = window.SetRunway.init(root, {
            fetchSets: () => Promise.resolve(runwaySets(20)),
        });
        await runway.ready;
        expect(root.querySelectorAll('.runway-chip')).toHaveLength(20);
        expect(root.classList.contains('is-ready')).toBe(true);
        expect(document.querySelector('[data-runway-controls]').hidden).toBe(false);
        expect(document.querySelector('[data-runway-total]').textContent).toBe('20');
        expect(document.querySelector('[data-runway-from]').textContent).toBe('1');
    });

    it('opens a card on click, then closes it on a second click', async function () {
        loadRunway();
        var root = mountHero();
        var runway = window.SetRunway.init(root, {
            fetchSets: () => Promise.resolve(runwaySets(10)),
        });
        await runway.ready;
        var chip = root.querySelectorAll('.runway-chip')[2];
        chip.click();
        var cell = chip.parentElement;
        expect(cell.classList.contains('is-open')).toBe(true);
        expect(chip.getAttribute('aria-expanded')).toBe('true');
        expect(cell.querySelector('.runway-pop-link').getAttribute('href')).toBe('/sets/s2');
        chip.click();
        expect(cell.classList.contains('is-open')).toBe(false);
    });

    it('closes the open card when clicking elsewhere or pressing Escape', async function () {
        loadRunway();
        var root = mountHero();
        var runway = window.SetRunway.init(root, {
            fetchSets: () => Promise.resolve(runwaySets(10)),
        });
        await runway.ready;
        var chips = root.querySelectorAll('.runway-chip');
        chips[0].click();
        document.body.click();
        expect(chips[0].parentElement.classList.contains('is-open')).toBe(false);

        chips[1].click();
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(chips[1].parentElement.classList.contains('is-open')).toBe(false);
    });

    it('closes from the card close button', async function () {
        loadRunway();
        var root = mountHero();
        var runway = window.SetRunway.init(root, {
            fetchSets: () => Promise.resolve(runwaySets(10)),
        });
        await runway.ready;
        var chip = root.querySelectorAll('.runway-chip')[0];
        chip.click();
        chip.parentElement.querySelector('.runway-pop-close').click();
        expect(chip.parentElement.classList.contains('is-open')).toBe(false);
    });

    it('steps older and newer three rows at a time and disables at the ends', async function () {
        loadRunway();
        var root = mountHero();
        var runway = window.SetRunway.init(root, {
            fetchSets: () => Promise.resolve(runwaySets(40)),
        });
        await runway.ready;
        var newer = document.querySelector('[data-runway-newer]');
        var older = document.querySelector('[data-runway-older]');
        expect(newer.disabled).toBe(true);
        older.click();
        expect(runway.state().scroll).toBe(3 * window.SetRunway.ROW);
        expect(document.querySelector('[data-runway-from]').textContent).toBe('16');
        older.click();
        older.click();
        expect(older.disabled).toBe(true);
        newer.click();
        expect(newer.disabled).toBe(false);
    });

    it('leaves the floor decorative when the set list cannot load', async function () {
        loadRunway();
        var root = mountHero();
        var runway = window.SetRunway.init(root, {
            fetchSets: () => Promise.reject(new Error('down')),
        });
        await runway.ready;
        expect(root.querySelectorAll('.runway-chip')).toHaveLength(0);
        expect(document.querySelector('[data-runway-controls]').hidden).toBe(true);
    });
});

describe('SetRunway open-card sizing', function () {
    it('shrinks cards from near rows and leaves far rows alone', function () {
        var R = loadRunway();
        var near = R.popScale(180);
        var far = R.popScale(0);
        expect(near).toBeLessThan(far);
        expect(far).toBe(1);
        expect(near).toBeGreaterThan(0.5);
    });
});
