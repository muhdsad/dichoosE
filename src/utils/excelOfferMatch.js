/**
 * Utilities for parsing an Excel/CSV sheet (Product Name + Price + optional MRP)
 * and matching rows against existing catalog products.
 */

const NAME_HEADER_ALIASES = [
    'productname',
    'itemname',
    'producttitle',
    'name',
    'product',
    'item',
    'title',
    'particulars',
    'description',
];

const PRICE_HEADER_ALIASES = [
    'newprice',
    'offerprice',
    'sellingprice',
    'saleprice',
    'price',
    'rate',
    'unitprice',
    'amount',
    'cost',
];

const MRP_HEADER_ALIASES = [
    'mrp',
    'maximumretailprice',
    'maxretailprice',
    'oldprice',
    'actualprice',
    'regularprice',
    'listprice',
];

/**
 * Normalizes a header or cell label for alias matching.
 * @param {unknown} value
 * @returns {string}
 */
const normalizeHeader = (value) =>
    String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

/**
 * Produces tiered normalized keys for product name matching.
 * @param {unknown} name
 * @returns {{ exact: string, clean: string, compact: string }}
 */
export const normalizeProductName = (name) => {
    const raw = String(name ?? '');
    return {
        exact: raw.trim().toLowerCase().replace(/\s+/g, ' '),
        clean: raw
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        compact: raw.toLowerCase().replace(/[^a-z0-9]/g, ''),
    };
};

/**
 * Parses a price cell from Excel (supports numbers, currency prefixes, commas).
 * Returns null if the value is empty, non-numeric, or <= 0.
 * @param {unknown} raw
 * @returns {number | null}
 */
export const parseExcelPrice = (raw) => {
    if (raw === null || raw === undefined || raw === '') return null;
    if (typeof raw === 'number') {
        return Number.isFinite(raw) && raw > 0 ? Number(raw.toFixed(2)) : null;
    }

    const cleaned = String(raw)
        .replace(/(?:₹|inr|rs\.?)/gi, '')
        .replace(/,/g, '')
        .trim();

    if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
        return null;
    }

    const num = parseFloat(cleaned);
    return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null;
};

/**
 * Finds the best matching column index from a header row given prioritized aliases.
 * @param {string[]} normalizedHeaders
 * @param {string[]} aliases
 * @param {number | number[]} excludeIdx
 * @returns {number}
 */
const findBestHeaderIndex = (normalizedHeaders, aliases, excludeIdx = -1) => {
    const excluded = new Set(
        (Array.isArray(excludeIdx) ? excludeIdx : [excludeIdx]).filter((i) => i !== -1)
    );
    for (const alias of aliases) {
        const idx = normalizedHeaders.findIndex(
            (cell, i) => !excluded.has(i) && cell === alias
        );
        if (idx !== -1) return idx;
    }
    return -1;
};

/**
 * Extracts Product Name, Price, and optional MRP rows from a 2D sheet array (sheet_to_json with header: 1).
 * Handles standard headers, custom headers, reversed columns, and headerless 2-column sheets.
 * @param {Array<Array<unknown>>} sheetRows
 * @returns {{ rows: Array<{ rowNumber: number, rawName: string, rawPrice: unknown, parsedPrice: number | null, rawMrp: unknown, parsedMrp: number | null }>, hasHeader: boolean }}
 */
export const extractNamePriceRowsFromSheet = (sheetRows) => {
    if (!Array.isArray(sheetRows) || sheetRows.length === 0) {
        return { rows: [], hasHeader: false };
    }

    const firstNonEmptyIdx = sheetRows.findIndex(
        (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
    );
    if (firstNonEmptyIdx === -1) {
        return { rows: [], hasHeader: false };
    }

    const firstRow = sheetRows[firstNonEmptyIdx];
    const nonEmptyCols = [];
    for (let c = 0; c < firstRow.length; c++) {
        if (String(firstRow[c] ?? '').trim() !== '') {
            nonEmptyCols.push(c);
        }
    }

    if (nonEmptyCols.length < 2) {
        return { rows: [], hasHeader: false };
    }

    const normalizedHeaders = firstRow.map(normalizeHeader);
    let nameColIdx = findBestHeaderIndex(normalizedHeaders, NAME_HEADER_ALIASES);
    let priceColIdx = findBestHeaderIndex(normalizedHeaders, PRICE_HEADER_ALIASES, nameColIdx);
    let mrpColIdx = findBestHeaderIndex(normalizedHeaders, MRP_HEADER_ALIASES, [nameColIdx, priceColIdx]);
    let hasHeader = false;
    let startRowIdx = firstNonEmptyIdx;

    if (nameColIdx !== -1 && priceColIdx !== -1) {
        hasHeader = true;
        startRowIdx = firstNonEmptyIdx + 1;
    } else if (nameColIdx !== -1) {
        const otherCol = nonEmptyCols.find((c) => c !== nameColIdx && c !== mrpColIdx);
        if (otherCol !== undefined) {
            priceColIdx = otherCol;
        } else if (mrpColIdx !== -1) {
            // 2-column sheet with only Product Name and MRP: treat second column as price for compatibility
            priceColIdx = mrpColIdx;
            mrpColIdx = -1;
        } else {
            priceColIdx = nonEmptyCols.find((c) => c !== nameColIdx) ?? 1;
        }
        hasHeader = true;
        startRowIdx = firstNonEmptyIdx + 1;
    } else if (priceColIdx !== -1) {
        nameColIdx =
            nonEmptyCols.find((c) => c !== priceColIdx && c !== mrpColIdx) ??
            nonEmptyCols.find((c) => c !== priceColIdx) ??
            0;
        hasHeader = true;
        startRowIdx = firstNonEmptyIdx + 1;
    } else if (mrpColIdx !== -1 && nonEmptyCols.length >= 3) {
        const remainingCols = nonEmptyCols.filter((c) => c !== mrpColIdx);
        nameColIdx = remainingCols[0];
        priceColIdx = remainingCols[1];
        hasHeader = true;
        startRowIdx = firstNonEmptyIdx + 1;
    } else {
        // No known header aliases: check whether first row is data (has a parseable price)
        const colA = nonEmptyCols[0];
        const colB = nonEmptyCols[1];
        const priceA = parseExcelPrice(firstRow[colA]);
        const priceB = parseExcelPrice(firstRow[colB]);

        if (priceB !== null && priceA === null) {
            nameColIdx = colA;
            priceColIdx = colB;
            hasHeader = false;
            startRowIdx = firstNonEmptyIdx;
        } else if (priceA !== null && priceB === null) {
            nameColIdx = colB;
            priceColIdx = colA;
            hasHeader = false;
            startRowIdx = firstNonEmptyIdx;
        } else {
            // Both cells are text -> treat first row as custom header
            nameColIdx = colA;
            priceColIdx = colB;
            hasHeader = true;
            startRowIdx = firstNonEmptyIdx + 1;
        }
    }

    const rows = [];
    for (let i = startRowIdx; i < sheetRows.length; i++) {
        const row = sheetRows[i];
        if (!Array.isArray(row)) continue;

        const rawName = String(row[nameColIdx] ?? '').trim();
        const rawPrice = row[priceColIdx];
        const rawPriceStr = String(rawPrice ?? '').trim();
        const rawMrp = mrpColIdx !== -1 ? row[mrpColIdx] : '';
        const rawMrpStr = String(rawMrp ?? '').trim();

        if (!rawName && !rawPriceStr && !rawMrpStr) continue;

        rows.push({
            rowNumber: i + 1,
            rawName,
            rawPrice,
            parsedPrice: parseExcelPrice(rawPrice),
            rawMrp,
            parsedMrp: mrpColIdx !== -1 ? parseExcelPrice(rawMrp) : null,
        });
    }

    return { rows, hasHeader };
};

/**
 * Matches parsed Excel rows against catalog products by name (case-insensitive,
 * whitespace/punctuation-normalized, and optional name+unit fallback).
 *
 * @param {Array<{ rowNumber: number, rawName: string, rawPrice: unknown, parsedPrice: number | null, rawMrp?: unknown, parsedMrp?: number | null }>} parsedRows
 * @param {Array<Object>} catalog
 * @returns {{
 *   matched: Array<{ productId: string, excelName: string, productName: string, unit: string, oldPrice: number, oldOfferPrice: number | null, oldMrp: number | null, newPrice: number, newMrp: number | null, rowNumber: number }>,
 *   unmatched: Array<{ rowNumber: number, excelName: string, rawPrice: unknown, price: number | null, rawMrp: unknown, mrp: number | null, reason: string }>,
 *   totalRows: number
 * }}
 */
export const matchExcelRowsToProducts = (parsedRows, catalog) => {
    const byExact = new Map();
    const byClean = new Map();
    const byCompact = new Map();
    const byNameUnitCompact = new Map();

    for (const product of catalog || []) {
        if (!product?.name || !String(product.name).trim()) continue;
        const { exact, clean, compact } = normalizeProductName(product.name);
        if (exact && !byExact.has(exact)) byExact.set(exact, product);
        if (clean && !byClean.has(clean)) byClean.set(clean, product);
        if (compact && !byCompact.has(compact)) byCompact.set(compact, product);

        if (product.unit) {
            const withUnit = normalizeProductName(`${product.name} ${product.unit}`).compact;
            if (withUnit && !byNameUnitCompact.has(withUnit)) {
                byNameUnitCompact.set(withUnit, product);
            }
        }
    }

    const matchedById = new Map();
    const unmatched = [];

    for (const row of parsedRows) {
        if (!row.rawName) {
            unmatched.push({
                rowNumber: row.rowNumber,
                excelName: '(Blank)',
                rawPrice: row.rawPrice,
                price: row.parsedPrice,
                rawMrp: row.rawMrp ?? '',
                mrp: row.parsedMrp ?? null,
                reason: 'Missing product name',
            });
            continue;
        }

        if (row.parsedPrice === null) {
            unmatched.push({
                rowNumber: row.rowNumber,
                excelName: row.rawName,
                rawPrice: row.rawPrice,
                price: null,
                rawMrp: row.rawMrp ?? '',
                mrp: row.parsedMrp ?? null,
                reason: 'Invalid or missing price',
            });
            continue;
        }

        const { exact, clean, compact } = normalizeProductName(row.rawName);
        const product =
            byExact.get(exact) ||
            byClean.get(clean) ||
            byCompact.get(compact) ||
            byNameUnitCompact.get(compact);

        if (!product) {
            unmatched.push({
                rowNumber: row.rowNumber,
                excelName: row.rawName,
                rawPrice: row.rawPrice,
                price: row.parsedPrice,
                rawMrp: row.rawMrp ?? '',
                mrp: row.parsedMrp ?? null,
                reason: 'Product not found in catalog',
            });
            continue;
        }

        const parsedProductMrp = Number(product.mrp);
        matchedById.set(product.id, {
            productId: product.id,
            excelName: row.rawName,
            productName: product.name,
            unit: product.unit || '',
            oldPrice: Number(product.price) || 0,
            oldOfferPrice: product.offerPrice ? Number(product.offerPrice) : null,
            oldMrp: Number.isFinite(parsedProductMrp) && parsedProductMrp > 0 ? parsedProductMrp : null,
            newPrice: row.parsedPrice,
            newMrp: row.parsedMrp ?? null,
            rowNumber: row.rowNumber,
        });
    }

    return {
        matched: Array.from(matchedById.values()),
        unmatched,
        totalRows: parsedRows.length,
    };
};
