import { test, expect } from '@playwright/test';

test.describe('Home page', () => {
    test('renders heading and mana color bar', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('h1')).toContainText('Your Magic collection');
        await expect(page.locator('.mana-color-bar')).toBeVisible();
    });

    test('hero grid loads sets and opens a card on click', async ({ page }) => {
        await page.goto('/');
        const chip = page.locator('[data-runway] .runway-chip').first();
        await expect(chip).toBeVisible();
        await chip.click();
        const card = page.locator('.runway-cell.is-open .runway-pop-link');
        await expect(card).toHaveAttribute('href', /^\/sets\/[A-Za-z0-9]+$/);
        await page.locator('.runway-cell.is-open .runway-pop-close').click();
        await expect(page.locator('.runway-cell.is-open')).toHaveCount(0);
    });

    test('shows set list on home page', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.set-grid')).toBeVisible();
        await expect(page.locator('a.set-tile').first()).toBeVisible();
    });
});

test.describe('Sets page', () => {
    test('lists sets with filter input', async ({ page }) => {
        await page.goto('/sets');
        await expect(page.locator('input#filter')).toBeVisible();
        await expect(page.locator('.set-grid')).toBeVisible();
    });

    test('set tiles link to set detail', async ({ page }) => {
        await page.goto('/sets');
        const firstSetLink = page.locator('a.set-tile').first();
        await expect(firstSetLink).toBeVisible();
        const href = await firstSetLink.getAttribute('href');
        expect(href).toMatch(/^\/sets\/[A-Za-z0-9]+$/);
    });

    // The toggle is a real link, so the layout survives a reload and works
    // without JS.
    test('table view renders the sortable table', async ({ page }) => {
        await page.goto('/sets?view=table');
        await expect(page.locator('.table-container')).toBeVisible();
        await expect(page.locator('.table-row').first()).toBeVisible();
        await expect(page.locator('.set-grid')).toHaveCount(0);
    });

    test('grid view sorts through the chip row', async ({ page }) => {
        await page.goto('/sets');
        const valueChip = page.locator('.sort-chip', { hasText: 'Set Value' });
        await valueChip.click();
        await expect(page.locator('.sort-chip-active')).toContainText('Set Value');
        await expect(page).toHaveURL(/sort=setPrice\.basePrice/);
        await expect(page.locator('a.set-tile').first()).toBeVisible();
    });
});

test.describe('Set detail page', () => {
    test('renders set name and stat cards', async ({ page }) => {
        await page.goto('/sets');
        const href = (await page.locator('a.set-tile').first().getAttribute('href'))!;
        await page.goto(href);
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.locator('.stat-card').first()).toBeVisible();
    });

    test('shows price info popover on button click', async ({ page }) => {
        await page.goto('/sets');
        const href = (await page.locator('a.set-tile').first().getAttribute('href'))!;
        await page.goto(href);
        await expect(page.locator('#price-info-toggle')).toBeVisible();
        await page.locator('#price-info-toggle').click();
        await expect(page.locator('#price-info-popover')).toBeVisible();
    });

    test('renders card list', async ({ page }) => {
        await page.goto('/sets');
        const href = (await page.locator('a.set-tile').first().getAttribute('href'))!;
        await page.goto(href);
        await expect(page.locator('#set-card-list-ajax')).toBeVisible();
    });

    test('mobile price column stays sortable after the first sort', async ({ page }) => {
        // Regression: the AJAX re-render used to replace the sortable mobile
        // "Price" header with a static one, so price could only be sorted once
        // until a hard refresh.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/sets');
        const href = (await page.locator('a.set-tile').first().getAttribute('href'))!;
        await page.goto(href);

        const cardCalls: string[] = [];
        page.on('request', (req) => {
            const u = req.url();
            if (u.includes('/api/v1/sets/') && u.includes('/cards')) cardCalls.push(u);
        });

        const priceSort = page.locator('thead a.sort-btn:visible', { hasText: 'Price' }).first();
        await expect(priceSort).toBeVisible();

        await priceSort.click();
        await expect.poll(() => cardCalls.length).toBeGreaterThanOrEqual(1);

        // The re-rendered header must still be a sortable price link.
        const priceSortAgain = page
            .locator('thead a.sort-btn:visible', { hasText: 'Price' })
            .first();
        await expect(priceSortAgain).toBeVisible();
        await priceSortAgain.click();
        await expect.poll(() => cardCalls.length).toBeGreaterThanOrEqual(2);
    });
});

test.describe('Card detail page', () => {
    test('renders card name and price', async ({ page }) => {
        await page.goto('/sets');
        const setHref = (await page.locator('a.set-tile').first().getAttribute('href'))!;
        await page.goto(setHref);
        // Card list is AJAX-loaded - wait for first card link to appear
        const cardLink = page.locator('#set-card-list-ajax a[href^="/card/"]').first();
        await cardLink.waitFor();
        const cardHref = (await cardLink.getAttribute('href'))!;
        await page.goto(cardHref);
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.locator('.price-tile-value').first()).toContainText('$');
    });
});

test.describe('Search page', () => {
    test('shows search form', async ({ page }) => {
        await page.goto('/search');
        await expect(page.locator('main input[name="q"]')).toBeVisible();
    });

    test('returns results for a known card', async ({ page }) => {
        await page.goto('/search?q=Angel');
        await expect(
            page.locator('#search-cards-section, #search-sets-section').first()
        ).toBeVisible();
    });
});
